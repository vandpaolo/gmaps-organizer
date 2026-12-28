// Combine everything into data/review.csv (doubtful rows first) and data/summary.md.
import fs from 'node:fs';
import { stringify } from 'csv-stringify/sync';
import { readJson, readScraped } from './lib.mjs';
import { sortPlaces } from './sort.mjs';

const OUT = 'data/review.csv';
if (fs.existsSync(OUT) && !process.argv.includes('--force')) {
  console.error(`${OUT} exists and may hold your edits.\nTo replace it: npm run sort -- --force (the old one is kept as review.old.csv).`);
  process.exit(1);
}
const { lists, places } = readJson('data/places.json');
const rows = sortPlaces({
  places,
  info: readScraped('data/scraped.jsonl'),
  conf: readJson('data/lists.json'),
  cfg: readJson('config/categories.json'),
  moved: readJson('data/moved.json', {}),
  overrides: readJson('data/overrides.json', {}),
});
if (fs.existsSync(OUT)) fs.renameSync(OUT, 'data/review.old.csv');
fs.writeFileSync(OUT, stringify(rows, { header: true, bom: true }));

function table(title, pick) {
  const n = {};
  for (const k of rows.flatMap(pick)) n[k] = (n[k] ?? 0) + 1;
  const body = Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k || '(none)'} | ${v} |`).join('\n');
  return `## ${title}\n\n| ${title} | Places |\n|---|---|\n${body}\n`;
}
const actions = table('Action', (r) => r.action);
fs.writeFileSync('data/summary.md', [`# Saved places\n\n${rows.length} unique items in ${Object.keys(lists).length} lists.\n`, actions,
  table('To check', (r) => r.check.split(', ')), table('Category', (r) => r.category), table('City', (r) => r.city)].join('\n'));
console.log(`${rows.length} rows, ${rows.filter((r) => r.check).length} with something to check.\n${actions}\nSee ${OUT} and data/summary.md`);
