// Takes places out of lists in Google Maps: closed places everywhere, others from wrong city lists.
//   npm run cleanup -- --list BRUGES   everything that touches one city list
//   npm run cleanup -- --all           everything
//   npm run cleanup -- --undo          puts back everything this step ever removed
// Without --yes it only shows what it would do. Every change is logged in data/cleanup-log.jsonl.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { parse } from 'csv-parse/sync';
import { connectionLost, isLoggedIn, keepAwake, openChrome } from './chrome.mjs';
import { readJson } from './lib.mjs';
import { addToList, BlockedError, closeSaveMenu, deleteVanished, findList, hasName, isClosed, openList, openPlace, openSaveMenu, removeFromList } from './maps.mjs';
import { removals } from './targets.mjs';

const { values: o } = parseArgs({ options: { all: { type: 'boolean' }, list: { type: 'string' }, undo: { type: 'boolean' }, shared: { type: 'boolean' }, yes: { type: 'boolean' }, limit: { type: 'string' } } });
if (!o.all && !o.list && !o.undo) { console.error('Choose what to do: --list NAME, --all or --undo'); process.exit(1); }
const LOG = 'data/cleanup-log.jsonl';
const logged = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
const log = (t, list, result, message) => fs.appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), id: t.id, title: t.title, url: t.url, list, result, message })}\n`);

let todo;
if (o.undo) {
  const last = new Map();
  for (const l of logged) if (l.result === 'removed' || l.result === 'put back') last.set(`${l.id} ${l.list}`, l);
  const by = new Map();
  for (const l of last.values()) if (l.result === 'removed') by.set(l.id, { ...l, back: [...by.get(l.id)?.back ?? [], l.list] });
  todo = [...by.values()];
} else {
  const rows = parse(fs.readFileSync('data/review.csv'), { bom: true, columns: true });
  const finished = new Set(logged.filter((l) => l.result === 'finished').map((l) => l.id));
  todo = removals(rows, readJson('data/lists.json')).filter((t) => !finished.has(t.id));
  // Also places that belong in this list but are in another one as well.
  if (o.list) todo = todo.filter((t) => t.from.includes(o.list) || t.need.includes(o.list));
}
if (o.limit) todo = todo.slice(0, +o.limit);
if (!todo.length) { console.log('Nothing to do.'); process.exit(0); }
if (!o.yes) {
  for (const t of todo) console.log(`${t.title}: ${o.undo ? `put back in ${t.back.join(', ')}` : t.everywhere ? 'remove from every list' : `remove from ${t.remove.join(', ')} (stays in ${t.need.join(', ')})`}`);
  console.log(`${todo.length} places. Nothing was changed. Add --yes to do it.`);
  process.exit(0);
}

const { ctx } = await openChrome();
if (!await isLoggedIn(ctx)) { console.error('Not logged in. Run "npm run login" first.'); process.exit(1); }
let page = await ctx.newPage();
const finish = async (code) => { await page.close().catch(() => {}); process.exit(code); };

const VANISHED = 'no longer on Google Maps, will be deleted from the list itself';
const vanished = [];
// Returns why a place was skipped, or '' when it is finished.
async function clean(t) {
  if (t.everywhere && !await hasName(page)) { vanished.push(t); return VANISHED; }
  if (t.everywhere && !await isClosed(page)) return 'not marked as permanently closed now';
  const menu = await openSaveMenu(page);
  const absent = t.need.filter((l) => !menu[findList(menu, l)]?.checked);
  if (absent.length) return `not in ${absent.join(', ')} yet, so it stays where it is`;
  const from = t.everywhere ? menu.filter((m) => m.checked).map((m) => m.name) : t.remove;
  const shared = o.shared ? [] : from.filter((l) => menu.some((m) => m.checked && m.shared && m.name === l));
  for (const list of from.filter((l) => !shared.includes(l))) {
    const result = await removeFromList(page, list);
    log(t, list, result);
    console.log(`  ${t.title}: ${list}, ${result}`);
  }
  return shared.length ? `${shared.join(', ')} is shared with others (add --shared)` : '';
}

keepAwake();
let streak = 0, errors = 0, skipped = 0, reconnects = 0;
for (const [i, t] of todo.entries()) {
  try {
    await openPlace(page, t.url);
    if (o.undo) for (const list of t.back) {
      const result = await addToList(page, list);
      if (result === 'no such list') throw new Error(`no list ${list}`);
      log(t, list, 'put back');
      console.log(`  ${t.title}: ${list}, ${result}`);
    } else {
      const why = await clean(t);
      if (why) { skipped++; log(t, '', 'skipped', why); } else log(t, '', 'finished');
      console.log(`${i + 1}/${todo.length} ${t.title}: ${why ? `SKIPPED, ${why}` : 'done'}`);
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
    log(t, '', 'error', message);
    console.log(`${i + 1}/${todo.length} ${t.title}: ERROR ${message}`);
    if (e instanceof BlockedError || ++streak >= 3) { console.log('STOPPED. Look at the Chrome window before running again.'); await finish(1); }
  }
  await page.waitForTimeout(500 + Math.random() * 1000);
}
// Vanished places have no Save menu, so they are deleted on the page of the list. Undo cannot put these back.
for (const list of new Set(vanished.flatMap((t) => t.remove))) {
  try { await openList(page, list); } catch (e) {
    errors++;
    console.log(`List ${list}: ERROR ${e.message.split('\n')[0]}`);
    continue;
  }
  for (const t of vanished.filter((v) => v.remove.includes(list))) {
    try {
      const result = await deleteVanished(page, t.title);
      log(t, list, 'deleted', result);
      t.remove = t.remove.filter((l) => l !== list);
      if (!t.remove.length) { log(t, '', 'finished'); skipped--; }
      console.log(`  ${t.title}: ${list}, ${result}`);
    } catch (e) {
      const message = e.message.split('\n')[0];
      log(t, list, 'error', message);
      console.log(`  ${t.title}: ${list}, NOT DELETED, ${message}`);
    }
  }
}
console.log(`Done: ${todo.length - skipped - errors} places, ${skipped} skipped, ${errors} errors.`);
await finish(0);
