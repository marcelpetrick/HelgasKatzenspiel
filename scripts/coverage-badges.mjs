// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { mkdir, readFile, writeFile } from 'node:fs/promises';

const reportPath = 'coverage/whole-game/coverage-summary.json';
const outputPath = 'dist/coverage';
const { total } = JSON.parse(await readFile(reportPath, 'utf8'));

await mkdir(outputPath, { recursive: true });
for (const metric of ['lines', 'branches']) {
  const { covered, total: count } = total[metric];
  if (!Number.isInteger(covered) || !Number.isInteger(count) || count <= 0 || covered < 0 || covered > count) {
    throw new Error(`Invalid coverage counts for ${metric}`);
  }
  const measured = Math.floor((covered * 10_000) / count) / 100;
  const badge = {
    schemaVersion: 1,
    label: `${metric === 'lines' ? 'line' : 'branch'} coverage`,
    message: `${measured.toFixed(2)}%`,
    color: covered * 100 >= count * 99 ? 'brightgreen' : 'red',
  };
  await writeFile(`${outputPath}/${metric}.json`, JSON.stringify(badge) + '\n');
}
await writeFile(`${outputPath}/summary.json`, JSON.stringify({ total }) + '\n');
