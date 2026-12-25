// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * Adds up the raw mutation results of all parts and checks the score of the whole game.
 *
 * Usage: node scripts/mutation-gate.mjs   (after every part in mutation-shards.mjs has been run)
 *
 * score = killed / all mutants
 *
 * Only a failed test notices a change. A timeout can also mean that the machine was too slow, so it does
 * not count, also not when it was Vitest's own time limit that stopped the test and Stryker says "Killed".
 * Neither do mutants that crashed, did not compile or were ignored: they are listed, and a broken test
 * runner cannot raise the score. A part or a file without results fails the gate.
 * Writes reports/mutation-summary.json. Exit code 0 means the score is at least 80%.
 */
import { existsSync, globSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { reportFile, SHARDS } from './mutation-shards.mjs';

const MINIMUM = 80;
const STATUSES = ['Killed', 'Survived', 'NoCoverage', 'Timeout', 'RuntimeError', 'CompileError', 'Ignored'];
/** Not simply survived: worth a look, because something other than a weak test may be the reason. */
const LISTED = ['Timeout', 'RuntimeError', 'CompileError', 'Ignored'];
/** Vitest's message for a test or hook that ran into its limit; Stryker takes it for a failed test. */
const TIME_LIMIT = /^(Test|Hook) timed out in \d+ms/;

const sources = globSync('src/**/*.ts').map((file) => file.replaceAll('\\', '/'));
const assigned = Object.values(SHARDS).flatMap(({ files }) => files);
const problems = [
  ...sources.filter((file) => !assigned.includes(file)).map((file) => `${file} is in no part`),
  ...assigned.filter((file) => !sources.includes(file)).map((file) => `${file} does not exist`),
  ...assigned.filter((file, index) => assigned.indexOf(file) !== index).map((file) => `${file} is in two parts`),
];
if (problems.length > 0) throw new Error(`Fix scripts/mutation-shards.mjs:\n${problems.join('\n')}`);

const emptyCounts = () => Object.fromEntries(STATUSES.map((status) => [status, 0]));
const all = (counts) => STATUSES.reduce((sum, status) => sum + counts[status], 0);
/** Rounded down, so the score never looks better than it is. */
const percent = (counts) => `${(Math.floor((counts.Killed * 10_000) / all(counts)) / 100).toFixed(2)}%`;
const statusOf = ({ status, statusReason }) => (status === 'Killed' && TIME_LIMIT.test(statusReason ?? '') ? 'Timeout' : status);

const total = emptyCounts();
const shards = {};
const listed = [];
for (const [name, { files }] of Object.entries(SHARDS)) {
  if (!existsSync(reportFile(name))) throw new Error(`The part ${name} has no results: ${reportFile(name)} is missing`);
  const report = JSON.parse(await readFile(reportFile(name), 'utf8'));
  const counts = emptyCounts();
  for (const [file, { mutants }] of Object.entries(report.files)) {
    if (!files.includes(file)) throw new Error(`${reportFile(name)} contains the foreign file ${file}`);
    for (const mutant of mutants) {
      const status = statusOf(mutant);
      if (!STATUSES.includes(status)) throw new Error(`Unfinished mutant (${status}) in ${file}`);
      counts[status]++;
      total[status]++;
      if (LISTED.includes(status)) {
        const reason = (mutant.statusReason ?? 'no reason given').split('\n')[0];
        listed.push(`${status}: ${file}:${mutant.location.start.line} ${mutant.mutatorName} (${reason})`);
      }
    }
  }
  const missing = files.filter((file) => !report.files[file]?.mutants.length);
  if (missing.length > 0) throw new Error(`${reportFile(name)} has no result for ${missing.join(', ')}`);
  shards[name] = counts;
}

const passed = total.Killed * 100 >= all(total) * MINIMUM;
const summary = {
  commit: process.env.GITHUB_SHA ?? null,
  minimum: MINIMUM,
  passed,
  score: percent(total),
  killed: total.Killed,
  mutants: all(total),
  total,
  shards,
};
await writeFile('reports/mutation-summary.json', JSON.stringify(summary, null, 2) + '\n');

console.table(Object.fromEntries([...Object.entries(shards), ['total', total]].map(([name, c]) => [name, { ...c, score: percent(c) }])));
if (listed.length > 0) console.log(`Not counted as killed:\n  ${listed.join('\n  ')}`);
console.log(`Mutation score ${summary.score} (${total.Killed} of ${all(total)} killed), minimum ${MINIMUM}%`);
if (!passed) {
  console.error('The mutation score is below the minimum.');
  process.exitCode = 1;
}
