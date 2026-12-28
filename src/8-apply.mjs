// Adds places to their lists in Google Maps. Only adds, never removes.
//   npm run apply -- --sample          one place per category and tier
//   npm run apply -- --city BRUGES     one city
//   npm run apply -- --from BRUGES     places that are in this list now, wherever they belong
//   npm run apply -- --all             everything
// --create makes missing lists. --shared also adds to lists you share with other people.
// Without --yes it only shows what it would do. Every change is logged in data/apply-log.jsonl.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { parse } from 'csv-parse/sync';
import { connectionLost, isLoggedIn, keepAwake, openChrome } from './chrome.mjs';
import { readJson } from './lib.mjs';
import { addToList, BlockedError, closeSaveMenu, createList, findList, openPlace, openSaveMenu } from './maps.mjs';
import { COORDS } from './sort.mjs';
import { problems, sample, targets } from './targets.mjs';

const { values: o } = parseArgs({ options: { sample: { type: 'boolean' }, all: { type: 'boolean' }, yes: { type: 'boolean' }, city: { type: 'string' }, from: { type: 'string' }, create: { type: 'boolean' }, shared: { type: 'boolean' }, limit: { type: 'string' } } });
if (!o.sample && !o.all && !o.city && !o.from) {
  console.error('Choose what to do: --sample, --city NAME, --from NAME or --all');
  process.exit(1);
}
const LOG = 'data/apply-log.jsonl';
const MAX_ERRORS_IN_A_ROW = 3;
const conf = readJson('data/lists.json');
const { folders } = readJson('config/categories.json');
const rows = parse(fs.readFileSync('data/review.csv'), { bom: true, columns: true });
const bad = problems(rows, conf, [...folders, COORDS]);
if (bad.length) {
  console.error(`Fix data/review.csv first:\n  ${bad.join('\n  ')}`);
  process.exit(1);
}
const logged = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
const done = new Set(logged.filter((l) => !['error', 'no such list'].includes(l.result)).map((l) => `${l.id} ${l.list}`));
let todo = targets(rows, conf, readJson('data/settings.json', {}).split);
if (o.sample) todo = sample(todo, folders);
if (o.from) todo = todo.filter((t) => t.from.includes(o.from));
if (o.city) todo = todo.filter((t) => t.lists.includes(o.city));
todo = todo.map((t) => ({ ...t, add: t.add.filter((l) => !done.has(`${t.id} ${l}`)) })).filter((t) => t.add.length).slice(0, o.limit ? +o.limit : undefined);
if (!todo.length) { console.log('Nothing to do.'); process.exit(0); }

const { ctx } = await openChrome();
if (!await isLoggedIn(ctx)) { console.error('Not logged in. Run "npm run login" first.'); process.exit(1); }
let page = await ctx.newPage();
const finish = async (code) => { await page.close().catch(() => {}); process.exit(code); };

await openPlace(page, todo[0].url);
const menu = await openSaveMenu(page);
await closeSaveMenu(page);
const missing = new Set(), shared = new Set();
for (const l of new Set(todo.flatMap((t) => t.add))) {
  const i = findList(menu, l);
  if (i < 0) missing.add(l);
  else if (menu[i].shared) shared.add(l);
}
if (missing.size) console.log(`These lists do not exist yet, ${o.create ? 'and will be created' : 'so they are skipped (add --create to make them)'}: ${[...missing].join(', ')}`);
if (shared.size) console.log(`Shared with other people, ${o.shared ? 'who will see the additions' : 'so they are skipped (add --shared to include them)'}: ${[...shared].join(', ')}`);
todo = todo.map((t) => ({ ...t, add: t.add.filter((l) => (o.create || !missing.has(l)) && (o.shared || !shared.has(l))) })).filter((t) => t.add.length);
if (!o.yes) {
  for (const t of todo.slice(0, 20)) console.log(`${t.title}: ${t.add.join(', ')}`);
  console.log(`${todo.length} places. Nothing was changed. Add --yes to do it.`);
  await finish(0);
}
const start = Date.now();
keepAwake();
let streak = 0, errors = 0, added = 0, reconnects = 0;
for (const [i, t] of todo.entries()) {
  try {
    await openPlace(page, t.url);
    for (const list of t.add) {
      if (missing.has(list)) {
        console.log(`List ${list}: ${await createList(page, list)}`);
        missing.delete(list);
      }
      let result = await addToList(page, list);
      // A brand-new list can take a moment to show up.
      for (let n = 0; result === 'no such list' && n < 3; n++) {
        await page.waitForTimeout(3000);
        await openPlace(page, t.url);
        result = await addToList(page, list);
      }
      if (result === 'no such list') throw new Error(`list ${list} not found`);
      if (result === 'added') added++;
      fs.appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), id: t.id, title: t.title, url: t.url, list, result })}\n`);
      console.log(`${i + 1}/${todo.length} ${t.title}: ${list}, ${result}`);
    }
    await closeSaveMenu(page);
    streak = 0;
  } catch (e) {
    // Sleep or a closed tab breaks the connection: connect again and do this place at the end.
    if (connectionLost(page, e) && reconnects++ < 10) {
      console.log(`Connection to Chrome lost at ${t.title}, trying again`);
      await new Promise((r) => setTimeout(r, 15000));
      page = await (await openChrome()).ctx.newPage();
      todo.push(t);
      continue;
    }
    errors++;
    const message = e.message.split('\n')[0];
    fs.appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), id: t.id, title: t.title, url: t.url, list: '', result: 'error', message })}\n`);
    console.log(`${i + 1}/${todo.length} ${t.title}: ERROR ${message}`);
    if (e instanceof BlockedError || ++streak >= MAX_ERRORS_IN_A_ROW) { console.log('STOPPED. Look at the Chrome window before running again.'); await finish(1); }
  }
  await page.waitForTimeout(500 + Math.random() * 1000);
}
console.log(`Done: ${added} added, ${errors} errors, ${((Date.now() - start) / 1000 / todo.length).toFixed(1)}s per place.`);
await finish(0);
