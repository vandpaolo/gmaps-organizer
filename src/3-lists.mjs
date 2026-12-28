// Draft data/lists.json: what each of your lists is. Check and correct it by hand.
import fs from 'node:fs';
import { readJson, readScraped } from './lib.mjs';
import { draftLists } from './sort.mjs';

const OUT = 'data/lists.json';
if (fs.existsSync(OUT)) {
  console.error(`${OUT} already exists. Edit it, or delete it to start over.`);
  process.exit(1);
}
const { lists, places } = readJson('data/places.json');
const draft = draftLists(lists, places, readScraped('data/scraped.jsonl'), readJson('config/categories.json').folders);
fs.writeFileSync(OUT, JSON.stringify(draft, null, 1));
for (const type of ['city', 'tier', 'category', 'other']) {
  console.log(`${type}: ${Object.keys(draft).filter((n) => draft[n].type === type).join(', ') || '-'}`);
}
console.log(`\nNow check ${OUT}, see README.md. City lists with fewer than 3 places are under "other".`);
