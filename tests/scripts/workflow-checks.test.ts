// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** The shell scripts behind the workflows, with stand-ins for GitHub: a bare repository and a fake `gh`. */
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

let root: string;
let clone: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'workflow-checks-'));
  clone = join(root, 'clone');
  mkdirSync(join(clone, 'scripts'), { recursive: true });
  mkdirSync(join(root, 'bin'));
});

afterEach(() => {
  rmSync(root, { recursive: true });
});

function run(script: string, args: string[], env: Record<string, string>): { status: number | null; output: string } {
  copyFileSync(`scripts/${script}`, join(clone, 'scripts', script));
  const result = spawnSync('bash', [`scripts/${script}`, ...args], {
    cwd: clone,
    encoding: 'utf8',
    env: { ...process.env, GITHUB_REPOSITORY: 'someone/game', PATH: `${join(root, 'bin')}:${process.env.PATH ?? ''}`, ...env },
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

/** A `gh` that notes what it was asked and answers with `body`, a piece of shell code. */
function fakeGh(body: string): () => string[] {
  const log = join(root, 'gh.log');
  writeFileSync(join(root, 'bin/gh'), `#!/usr/bin/env bash\necho "$*" >>'${log}'\n${body}\n`);
  chmodSync(join(root, 'bin/gh'), 0o755);
  return () => readFileSync(log, 'utf8').trim().split('\n');
}

describe('check-newest.sh', () => {
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Mimi', '-c', 'user.email=mimi@example.org', ...args], {
      cwd: clone,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  const commit = (name: string) => {
    git('commit', '--quiet', '--allow-empty', '--no-gpg-sign', '-m', name);
    return git('rev-parse', 'HEAD');
  };
  const check = (sha: string) => {
    const file = join(root, `output-${sha}`);
    const result = run('check-newest.sh', [], { GITHUB_SHA: sha, GITHUB_OUTPUT: file });
    return { ...result, written: existsSync(file) ? readFileSync(file, 'utf8') : null };
  };

  beforeEach(() => {
    git('init', '--quiet', '--initial-branch=main');
    git('init', '--quiet', '--bare', join(root, 'server'));
    git('remote', 'add', 'origin', join(root, 'server'));
  });

  it('lets only the newest commit on main publish the site', () => {
    const older = commit('older');
    const newer = commit('newer');
    git('push', '--quiet', 'origin', 'main');
    // A newer commit on another branch does not matter.
    git('checkout', '--quiet', '-b', 'other');
    commit('other');
    git('push', '--quiet', 'origin', 'other');

    expect(check(newer)).toEqual({ status: 0, output: `${newer} is the newest commit on main.\n`, written: 'newest=true\n' });
    const late = check(older);
    expect(late).toMatchObject({ status: 0, written: 'newest=false\n' });
    expect(late.output).toContain(`::notice title=Nothing published::${older} is no longer the newest commit on main. The run for ${newer}`);
  });

  it('fails when main cannot be read, instead of publishing by mistake', () => {
    const result = check(commit('only here'));
    expect(result.status).not.toBe(0);
    expect(result.written).toBeNull();
  });
});

describe('check-mutation-run.sh', () => {
  const answer = (line: string) => {
    const asked = fakeGh(`echo '${line}'`);
    return { ...run('check-mutation-run.sh', ['abc123'], {}), asked };
  };

  it('lets a commit with a green run be released', () => {
    const { status, output, asked } = answer('completed success https://example.org/run/1');
    expect(status).toBe(0);
    expect(output).toBe('The Mutation run for commit abc123 is green: https://example.org/run/1\n');
    expect(asked()).toHaveLength(1);
    expect(asked()[0]).toContain('run list --repo someone/game --workflow mutation.yml --commit abc123 --limit 1');
  });

  it.each([
    ['queued  https://example.org/run/2', 'is not finished (queued): https://example.org/run/2 Wait until it is green'],
    ['in_progress  https://example.org/run/2', 'is not finished (in_progress): https://example.org/run/2 Wait until it is green'],
    ['completed failure https://example.org/run/3', 'ended with "failure": https://example.org/run/3'],
    ['completed cancelled https://example.org/run/3', 'ended with "cancelled": https://example.org/run/3'],
  ])('stops the release for "%s"', (line, message) => {
    const { status, output } = answer(line);
    expect(status).toBe(1);
    expect(output).toMatch(/^::error title=/);
    expect(output).toContain(`The Mutation run for commit abc123 ${message}`);
  });

  it('stops the release when there is no run, or GitHub cannot be asked', () => {
    fakeGh('true');
    const none = run('check-mutation-run.sh', ['abc123'], {});
    expect(none.status).toBe(1);
    expect(none.output).toContain('There is no Mutation run for commit abc123');
    fakeGh('exit 4');
    expect(run('check-mutation-run.sh', ['abc123'], {}).status).not.toBe(0);
  });
});

describe('fetch-mutation-summary.sh', () => {
  const summary = () => join(clone, 'reports/mutation-summary.json');
  const github = (runs: string, artifact: string, download = 'mkdir -p reports && echo new >reports/mutation-summary.json') =>
    fakeGh(`case "$1 $2" in\n  'run list') ${runs} ;;\n  'api '*) ${artifact} ;;\n  'run download') ${download} ;;\nesac`);

  beforeEach(() => {
    mkdirSync(join(clone, 'reports'));
    writeFileSync(summary(), 'old');
  });

  it('gets the score of the newest completed run on main', () => {
    const asked = github('echo 42', 'echo mutation-summary');
    expect(run('fetch-mutation-summary.sh', [], {})).toEqual({ status: 0, output: 'Mutation score from run 42.\n' });
    expect(readFileSync(summary(), 'utf8')).toBe('new\n');
    expect(asked()[0]).toContain('--workflow mutation.yml --branch main --status completed --limit 1');
    expect(asked()[1]).toContain('repos/someone/game/actions/runs/42/artifacts?name=mutation-summary');
    expect(asked()[2]).toBe('run download 42 --repo someone/game --name mutation-summary --dir reports');
  });

  it.each([
    ['ended without a score', 'echo 42', '(42) has no score'],
    ['does not exist', 'true', '(there is none) has no score'],
  ])('leaves no score, not even an old one, when that run %s', (_, runs, message) => {
    github(runs, 'true');
    const { status, output } = run('fetch-mutation-summary.sh', [], {});
    expect(status).toBe(0);
    expect(output).toContain(message);
    expect(existsSync(summary())).toBe(false);
  });

  it.each([
    ['list the runs', 'exit 1', 'echo mutation-summary', 'true'],
    ['look for the score', 'echo 42', 'exit 1', 'true'],
    ['download the score', 'echo 42', 'echo mutation-summary', 'exit 1'],
  ])('fails when GitHub cannot %s', (_, runs, artifact, download) => {
    github(runs, artifact, download);
    expect(run('fetch-mutation-summary.sh', [], {}).status).not.toBe(0);
  });
});
