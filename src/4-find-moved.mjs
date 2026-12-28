// Places whose Google listing vanished: search for the current listing by name and city.
import fs from 'node:fs';
import { readJson, readScraped } from './lib.mjs';
import { openBrowser, passConsent, searchPlace, BlockedError } from './maps.mjs';
import { sameListing } from './sort.mjs';

const OUT = 'data/moved.json';
const conf = readJson('data/lists.json');
const info = readScraped('data/scraped.jsonl');
const moved = readJson(OUT, {});
const queue = readJson('data/places.json').places.filter((p) => info.get(p.id)?.gone && (!moved[p.id] || moved[p.id].error));
if (!queue.length) {
  console.log('Nothing to look up.');
  process.exit(0);
}
const { browser, ctx } = await openBrowser();
await passConsent(ctx);
let blocked = false;
await Promise.all([1, 2, 3, 4].map(async () => {
  const page = await ctx.newPage();
  while (queue.length && !blocked) {
    const p = queue.shift();
    const list = p.lists.find((l) => conf[l]?.type === 'city');
    const name = conf[list]?.is ?? list;
    const city = conf[name];
    try {
      moved[p.id] = await searchPlace(page, [p.title, name].filter(Boolean).join(' '), city?.lat != null ? city : null);
    } catch (e) {
      moved[p.id] = { error: e.message.split('\n')[0] };
      blocked ||= e instanceof BlockedError;
    }
    const m = moved[p.id];
    console.log(`${sameListing(p.title, m, city) ? 'found    ' : 'not found'} ${p.title}${m.name ? ` -> ${m.name}` : ''}`);
    fs.writeFileSync(OUT, JSON.stringify(moved, null, 1));
  }
}));
await browser.close();
if (blocked) console.log('STOPPED: Google is blocking us, wait a few hours.');
process.exit(blocked ? 1 : 0);
