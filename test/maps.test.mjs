// Reads made-up pages in a real browser. Nothing is sent to Google.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { BlockedError, openBrowser, readPlace } from '../src/maps.mjs';

const id = '0xa1:0xb1';
const url = 'https://www.google.com/maps/place/x';
let browser, page, html = '';
before(async () => {
  let ctx;
  ({ browser, ctx } = await openBrowser());
  await ctx.route('**/*', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  page = await ctx.newPage();
});
after(() => browser.close());
const read = (main, stateId = id) => {
  html = `<script>APP_INITIALIZATION_STATE=["${stateId}",[null,null,41.89,-12.49]]</script><div role="main">${main}</div>`;
  return readPlace(page, { id, url }, { emptyWait: 500 });
};
const address = '<button data-item-id="address">\ue0c8 Piazza 1, Rome</button>';

test('reads a normal place', async () => {
  const r = await read(`<h1 class="DUwDvf">Colosseum</h1><button jsaction="x.category">Monument</button>${address}
    <button data-item-id="oloc">VFRR+3M Rome, Italy</button>`);
  assert.deepEqual(r, { name: 'Colosseum', category: 'Monument', address: 'Piazza 1, Rome', area: 'Rome, Italy', closed: '', lat: 41.89, lng: -12.49 });
});

test('reads a hotel and a closed place', async () => {
  assert.equal((await read(`<h1 class="DUwDvf">Inn</h1><p>4-star hotel</p>${address}`)).category, '4-star hotel');
  assert.equal((await read(`<h1 class="DUwDvf">Bar</h1><p>Permanently closed</p>${address}`)).closed, 'Permanently closed');
});

test('an empty title means the listing is gone', async () => {
  assert.deepEqual(await read('<h1 class="DUwDvf"></h1>'), { gone: true });
});

test('ignores coordinates that belong to another place', async () => {
  assert.equal((await read(`<h1 class="DUwDvf">Bar</h1>${address}`, '0xa9:0xb9')).lat, null);
});

test('notices when Google blocks us', async () => {
  const fake = { goto: async () => {}, url: () => 'https://www.google.com/sorry/index' };
  await assert.rejects(readPlace(fake, { id, url }), BlockedError);
});
