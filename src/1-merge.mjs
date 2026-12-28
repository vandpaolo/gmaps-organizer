// Merge every Takeout list into data/places.json: one row per unique place.
import fs from 'node:fs';
import { mergeExport } from './lib.mjs';

const dir = process.argv[2] ?? 'Takeout/Saved';
if (!fs.existsSync(dir)) {
  console.error(`No folder "${dir}". Unzip your Takeout export here first, see README.md.`);
  process.exit(1);
}
const { lists, places } = mergeExport(dir);
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/places.json', JSON.stringify({ lists, places }, null, 1));
const n = (k) => places.filter((p) => p.kind === k).length;
const entries = Object.values(lists).reduce((a, b) => a + b, 0);
console.log(`${Object.keys(lists).length} lists, ${entries} entries, ${places.length} unique: ${n('place')} places, ${n('pin')} pins, ${n('link')} links`);
