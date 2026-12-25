// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * Adds up the raw mutation results of all parts and checks the score of the whole game.
 *
 * Usage: node scripts/mutation-gate.mjs   (after every part in mutation-shards.mjs has been run)
 *
 * score = killed / (killed + survived + not covered + timed out)
 *
 * A timeout is not counted as killed: it can also mean that the machine was too slow. Mutants that do
 * not run at all (compile or runtime error) and ignored ones are listed, but are not part of the score.
 * Writes reports/mutation-summary.json. Exit code 0 means the score is at least 80%.
 */
import { globSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { reportFile, SHARDS } from './mutation-shards.mjs';

const MINIMUM = 80;
const STATUSES = ['Killed', 'Survived', 'NoCoverage', 'Timeout', 'CompileError', 'RuntimeError', 'Ignored'];

const sources = globSync('src/**/*.ts').map((file) => file.replaceAll('\\', '/'));
const assigned = Object.values(SHARDS).flatMap(({ files }) => files);
const problems = [
  ...sources.filter((file) => !assigned.includes(file)).map((file) => `${file} is in no part`),
  ...assigned.filter((file) => !sources.includes(file)).map((file) => `${file} does not exist`),
  ...assigned.filter((file, index) => assigned.indexOf(file) !== index).map((file) => `${file} is in two parts`),
];
if (problems.length > 0) throw new Error(`Fix scripts/mutation-shards.mjs:\n${problems.join('\n')}`);

const emptyCounts = () => Object.fromEntries(STATUSES.map((status) => [status, 0]));
const eligible = (c) => c.Killed + c.Survived + c.NoCoverage + c.Timeout;
const percent = (c) => (eligible(c) === 0 ? 'n/a' : `${(Math.floor((c.Killed * 10_000) / eligible(c)) / 100).toFixed(2)}%`);

const total = emptyCounts();
const shards = {};
for (const [name, { files }] of Object.entries(SHARDS)) {
  const report = JSON.parse(await readFile(reportFile(name), 'utf8'));
  const counts = emptyCounts();
  for (const [file, { mutants }] of Object.entries(report.files)) {
    if (!files.includes(file)) throw new Error(`${reportFile(name)} contains the foreign file ${file}`);
    for (const { status } of mutants) {
      if (!STATUSES.includes(status)) throw new Error(`Unfinished mutant (${status}) in ${file}`);
      counts[status]++;
      total[status]++;
    }
  }
  const missing = files.filter((file) => !(file in report.files));
  if (missing.length > 0) throw new Error(`${reportFile(name)} has no result for ${missing.join(', ')}`);
  shards[name] = counts;
}
if (eligible(total) === 0) throw new Error('No mutant was tested');

const passed = total.Killed * 100 >= eligible(total) * MINIMUM;
const summary = {
  commit: process.env.GITHUB_SHA ?? null,
  minimum: MINIMUM,
  passed,
  score: percent(total),
  killed: total.Killed,
  eligible: eligible(total),
  total,
  shards,
};
await writeFile('reports/mutation-summary.json', JSON.stringify(summary, null, 2) + '\n');

console.table(Object.fromEntries([...Object.entries(shards), ['total', total]].map(([name, c]) => [name, { ...c, score: percent(c) }])));
console.log(`Mutation score ${summary.score} (${total.Killed} of ${eligible(total)} killed, ${total.Timeout} timed out), minimum ${MINIMUM}%`);
if (!passed) {
  console.error('The mutation score is below the minimum.');
  process.exitCode = 1;
}
