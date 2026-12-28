// Shows what would be added to Google Maps. Changes nothing and needs no login.
import fs from 'node:fs';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';
import { readJson } from './lib.mjs';
import { COORDS } from './sort.mjs';
import { problems, targets } from './targets.mjs';

const conf = readJson('data/lists.json');
if (!fs.existsSync('data/review.csv')) {
  console.error('data/review.csv is missing. Run "npm run sort" first.');
  process.exit(1);
}
const rows = parse(fs.readFileSync('data/review.csv'), { bom: true, columns: true });
const bad = problems(rows, conf, [...readJson('config/categories.json').folders, COORDS]);
if (bad.length) {
  console.error(`Fix these in data/review.csv first:\n  ${bad.slice(0, 30).join('\n  ')}\n${bad.length} problems`);
  process.exit(1);
}
const todo = targets(rows, conf, readJson('data/settings.json', {}).split);
const { lists } = readJson('data/places.json');
const added = {}, size = {};
for (const t of todo) {
  for (const l of t.add) added[l] = (added[l] ?? 0) + 1;
}
for (const l of new Set([...Object.keys(lists), ...Object.keys(added)])) size[l] = (lists[l] ?? 0) + (added[l] ?? 0);
fs.writeFileSync('data/dry-run.csv', stringify(todo.map((t) => ({ title: t.title, add_to: t.add.join('; '), all_lists: t.lists.join('; '), url: t.url })), { header: true, bom: true }));
for (const [l, n] of Object.entries(added).sort((a, b) => b[1] - a[1])) console.log(`${String(n).padStart(5)} to ${l}${l in lists ? '' : ' (NEW LIST)'}${size[l] > 500 ? `  WARNING: ${size[l]} places, lists may stop at 500` : ''}`);
console.log(`\n${todo.filter((t) => t.add.length).length} places to open, ${Object.values(added).reduce((a, b) => a + b, 0)} additions. Details in data/dry-run.csv. Nothing was changed.`);
