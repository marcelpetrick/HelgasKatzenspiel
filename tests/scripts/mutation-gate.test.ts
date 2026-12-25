// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { spawnSync } from 'node:child_process';
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const GATE = resolve('scripts/mutation-gate.mjs');
const BADGES = resolve('scripts/coverage-badges.mjs');
const { SHARDS } = (await import(resolve('scripts/mutation-shards.mjs'))) as { SHARDS: Record<string, { files: string[] }> };
const FILES = Object.values(SHARDS).flatMap(({ files }) => files);
const PARTS = Object.keys(SHARDS);

let project: string;

function write(file: string, content: string): void {
  mkdirSync(dirname(join(project, file)), { recursive: true });
  writeFileSync(join(project, file), content);
}

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'mutation-gate-'));
  for (const file of FILES) write(file, '');
  for (const part of PARTS) report(part);
});

afterEach(() => {
  rmSync(project, { recursive: true });
});

type Counts = Record<string, number>;

/** The report of one part as Stryker writes it: one killed mutant in each file, and `more` in the first one. */
function report(part: string, more: Counts = {}, statusReason?: string): void {
  const files = SHARDS[part].files.map((file, i) => {
    const counts: Counts = i === 0 ? { ...more, Killed: ('Killed' in more ? more.Killed : 0) + 1 } : { Killed: 1 };
    const mutants = Object.entries(counts).flatMap(([status, count]) =>
      Array.from({ length: count }, () => ({ status, statusReason, mutatorName: 'BooleanLiteral', location: { start: { line: 7, column: 1 } } })),
    );
    return [file, { mutants }] as const;
  });
  write(`reports/mutation/${part}.json`, JSON.stringify({ files: Object.fromEntries(files) }));
}

function gate(): { status: number | null; output: string } {
  const run = spawnSync(process.execPath, [GATE], { cwd: project, encoding: 'utf8' });
  return { status: run.status, output: run.stdout + run.stderr };
}

/** The badge that Pages publishes for the result of the gate. */
function badge(): unknown {
  write('coverage/whole-game/coverage-summary.json', JSON.stringify({ total: { lines: { covered: 99, total: 100 }, branches: { covered: 1, total: 2 } } }));
  const run = spawnSync(process.execPath, [BADGES], { cwd: project, encoding: 'utf8' });
  expect(run.stderr).toBe('');
  return JSON.parse(readFileSync(join(project, 'dist/coverage/mutation.json'), 'utf8')) as unknown;
}

const first = PARTS[0];

describe('the mutation gate', () => {
  it('adds up all parts, and passes at exactly 80%', () => {
    // One killed mutant in each file and a few more, so that exactly four are killed for each one that is missed.
    const missed = Math.ceil(FILES.length / 4);
    report(first, { Killed: 4 * missed - FILES.length, Survived: missed });
    const { status, output } = gate();
    expect(output).toContain(`Mutation score 80.00% (${4 * missed} of ${5 * missed} killed), minimum 80%`);
    expect(status).toBe(0);
    expect(badge()).toEqual({ schemaVersion: 1, label: 'mutation score', message: '80.00%', color: 'brightgreen' });
  });

  it('fails just below 80%, never rounds up, and still leaves a badge', () => {
    report(first, { Killed: 7999 - FILES.length, Survived: 2001 });
    const { status, output } = gate();
    expect(output).toContain('Mutation score 79.99% (7999 of 10000 killed)');
    expect(output).toContain('The mutation score is below the minimum.');
    expect(status).toBe(1);
    expect(badge()).toMatchObject({ message: '79.99%', color: 'red' });
  });

  it.each(['Survived', 'NoCoverage', 'Timeout', 'RuntimeError', 'CompileError', 'Ignored'])('counts %s against the score', (kind) => {
    report(first, { [kind]: FILES.length });
    const { status, output } = gate();
    expect(output).toContain(`Mutation score 50.00% (${FILES.length} of ${2 * FILES.length} killed)`);
    expect(status).toBe(1);
  });

  it.each(['Timeout', 'RuntimeError', 'CompileError', 'Ignored'])('lists every mutant that ended with %s, with its place and reason', (kind) => {
    report(first, { [kind]: 1 }, 'the reason\nmore of it');
    expect(gate().output).toContain(`Not counted as killed:\n  ${kind}: ${SHARDS[first].files[0]}:7 BooleanLiteral (the reason)\n`);
    report(first, { [kind]: 1 });
    expect(gate().output).toContain('(no reason given)');
  });

  it('does not list survivors', () => {
    report(first, { Survived: 1 });
    expect(gate().output).not.toContain('Not counted as killed');
  });

  it.each(['Test timed out in 120000ms.', 'Hook timed out in 120000ms (waiting for afterEach).'])('takes "%s" for a timeout, not for a kill', (reason) => {
    // The first part has only one file, so all its mutants stopped for this reason.
    expect(SHARDS[first].files).toHaveLength(1);
    report(first, { Killed: FILES.length }, `${reason}\nIf this is a long-running test, pass a timeout value.`);
    const { status, output } = gate();
    expect(output).toContain(`(${FILES.length - 1} of ${2 * FILES.length} killed)`);
    expect(output).toContain(`Timeout: ${SHARDS[first].files[0]}:7 BooleanLiteral (${reason})\n`);
    expect(status).toBe(1);
  });

  it('takes a failed assertion about a time limit for a kill', () => {
    report(first, {}, "expected 'Test timed out in 5ms' to be ''");
    expect(gate().output).toContain('Mutation score 100.00%');
  });
});

describe('the gate gives no score', () => {
  function refuses(reason: string): void {
    const { status, output } = gate();
    expect(output).toContain(reason);
    expect(status).toBe(1);
    expect(existsSync(join(project, 'reports/mutation-summary.json'))).toBe(false);
    expect(badge()).toEqual({ schemaVersion: 1, label: 'mutation score', message: 'unknown', color: 'lightgrey' });
  }

  it('when a part is missing', () => {
    rmSync(join(project, `reports/mutation/${first}.json`));
    refuses(`The part ${first} has no results`);
  });

  it.each([
    ['no files', {}],
    ['a file without mutants', { [SHARDS[first].files[0]]: { mutants: [] } }],
  ])('when a part has %s', (_, files) => {
    write(`reports/mutation/${first}.json`, JSON.stringify({ files }));
    refuses(`has no result for ${SHARDS[first].files[0]}`);
  });

  it('when a part is unfinished or tested a file of another part', () => {
    report(first, { Pending: 1 });
    refuses(`Unfinished mutant (Pending) in ${SHARDS[first].files[0]}`);
    write(`reports/mutation/${first}.json`, JSON.stringify({ files: { 'src/foreign.ts': { mutants: [] } } }));
    refuses('contains the foreign file src/foreign.ts');
  });

  it('when a source file is in no part, or gone', () => {
    write('src/new.ts', '');
    refuses('src/new.ts is in no part');
    rmSync(join(project, 'src/new.ts'));
    rmSync(join(project, FILES[0]));
    refuses(`${FILES[0]} does not exist`);
  });
});

describe('the parts', () => {
  it('hold every source file exactly once', () => {
    expect([...FILES].sort()).toEqual(globSync('src/**/*.ts').sort());
  });

  it('are the jobs of the Mutation workflow', () => {
    const [, list] = /\n {8}shard:\n((?: {10}- .+\n)+)/.exec(readFileSync('.github/workflows/mutation.yml', 'utf8'))!;
    expect(list.trim().split(/\s*- /).filter(Boolean)).toEqual(PARTS);
  });
});
