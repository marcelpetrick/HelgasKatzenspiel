// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * Writes the data of the README badges (line coverage, branch coverage, mutation score) into dist/coverage.
 * Needs the report of `npm run coverage:all`. The mutation summary comes from the newest completed Mutation
 * run; if that run has none, the badge says "unknown" instead of showing an older number.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const reportPath = 'coverage/whole-game/coverage-summary.json';
const mutationPath = 'reports/mutation-summary.json';
const outputPath = 'dist/coverage';
const { total } = JSON.parse(await readFile(reportPath, 'utf8'));
const mutation = existsSync(mutationPath) ? JSON.parse(await readFile(mutationPath, 'utf8')) : null;

/** The share as a percentage, rounded down so a badge never shows more than was measured. */
function share(name, count, all) {
  if (!Number.isInteger(count) || !Number.isInteger(all) || all <= 0 || count < 0 || count > all) {
    throw new Error(`Invalid counts for ${name}`);
  }
  return `${(Math.floor((count * 10_000) / all) / 100).toFixed(2)}%`;
}

async function writeBadge(file, label, message, color) {
  await writeFile(`${outputPath}/${file}.json`, JSON.stringify({ schemaVersion: 1, label, message, color }) + '\n');
}

await mkdir(outputPath, { recursive: true });
for (const metric of ['lines', 'branches']) {
  const { covered, total: count } = total[metric];
  const label = `${metric === 'lines' ? 'line' : 'branch'} coverage`;
  await writeBadge(metric, label, share(label, covered, count), covered * 100 >= count * 99 ? 'brightgreen' : 'red');
}
if (mutation) {
  const { killed, mutants, minimum } = mutation;
  const message = share('mutation score', killed, mutants);
  await writeBadge('mutation', 'mutation score', message, killed * 100 >= mutants * minimum ? 'brightgreen' : 'red');
} else {
  await writeBadge('mutation', 'mutation score', 'unknown', 'lightgrey');
}
await writeFile(`${outputPath}/summary.json`, JSON.stringify({ total, mutation }) + '\n');
