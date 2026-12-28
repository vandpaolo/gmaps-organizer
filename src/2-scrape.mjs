// Read the public Google Maps page of each place (no login).
// Every result is saved to data/scraped.jsonl right away, so you can stop and restart.
import fs from 'node:fs';
import { closeLastLine, readScraped } from './lib.mjs';
import { BlockedError, openBrowser, passConsent, readPlace } from './maps.mjs';

const TABS = 4;
const MAX_ERRORS_IN_A_ROW = 12; // then something changed, or we are blocked
const OUT = 'data/scraped.jsonl';

if (!fs.existsSync('data/places.json')) {
  console.error('No data/places.json yet. Run "npm run merge" first.');
  process.exit(1);
}
const { places } = JSON.parse(fs.readFileSync('data/places.json'));
closeLastLine(OUT);
const known = readScraped(OUT);
const queue = places.filter((p) => p.kind === 'place' && (known.get(p.id)?.error ?? !known.has(p.id)));
const total = queue.length;
console.log(`${places.filter((p) => p.kind === 'place').length - total} done, ${total} to go`);
if (!total) process.exit(0);

const { browser, ctx } = await openBrowser();
await passConsent(ctx);
let n = 0, errors = 0, streak = 0, stop = '';
await Promise.all(Array.from({ length: TABS }, async () => {
  const page = await ctx.newPage();
  while (queue.length && !stop) {
    const p = queue.shift();
    let r;
    try {
      r = await readPlace(page, p);
      streak = 0;
    } catch (e) {
      r = { error: e.message.split('\n')[0] };
      errors++;
      if (e instanceof BlockedError) stop = 'Google is blocking us, wait a few hours';
      else if (++streak >= MAX_ERRORS_IN_A_ROW) stop = 'too many errors in a row';
    }
    fs.appendFileSync(OUT, `${JSON.stringify({ id: p.id, ...r })}\n`);
    if (++n % 100 === 0) console.log(`${n}/${total}, ${errors} errors`);
  }
}));
await browser.close();
console.log(`${stop ? `STOPPED: ${stop}` : 'Finished'}. ${n}/${total} read, ${errors} errors.${errors ? ' Run again to retry them.' : ''}`);
process.exit(stop ? 1 : 0);
