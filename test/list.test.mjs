// A fake list page: every place has a Delete button.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { deleteVanished, openBrowser, readList } from '../src/maps.mjs';

let browser, page;
before(async () => { let ctx; ({ browser, ctx } = await openBrowser()); page = await ctx.newPage(); });
after(() => browser.close());
const setup = (rows) => page.setContent(`<div>${rows.map(([t, info, note = '']) => `<div class="row"><div><div class="fontHeadlineSmall">${t}</div><div>${info}</div></div>
  <button aria-label="Delete" onclick="this.closest('.row').remove()">x</button><textarea>${note}</textarea></div>`).join('')}</div>`);
const titles = async () => (await readList(page)).map((r) => r.title);

test('reads the places in a list', async () => {
  await setup([['Bar One', '4.5 (10) Bar', 'nice'], ['Old Cafe', 'Place no longer exists']]);
  assert.deepEqual(await readList(page), [{ title: 'Bar One', info: '4.5 (10) Bar', note: 'nice' }, { title: 'Old Cafe', info: 'Place no longer exists', note: '' }]);
});
test('deletes only the vanished place', async () => {
  await setup([['Bar One', '4.5 Bar'], ['Old Cafe', ''], ['Old Cafe 2', '']]);
  assert.equal(await deleteVanished(page, 'Old Cafe'), 'removed');
  assert.deepEqual(await titles(), ['Bar One', 'Old Cafe 2']);
  assert.equal(await deleteVanished(page, 'Old Cafe'), 'not there');
});
test('waits for the details of a row before deciding it is vanished', async () => {
  await setup([['Slow Bar', ''], ['Old Cafe', '']]);
  await page.evaluate(() => setTimeout(() => { document.querySelector('.fontHeadlineSmall').nextElementSibling.textContent = '4.5 Bar'; }, 1500));
  await assert.rejects(deleteVanished(page, 'Slow Bar'), /still exists/);
});
test('refuses places that exist, have a note, or are in the list twice', async () => {
  await setup([['Bar One', '4.5 Bar'], ['Old Cafe', '', 'my note'], ['Twin', ''], ['Twin', '']]);
  await assert.rejects(deleteVanished(page, 'Bar One'), /still exists/);
  await assert.rejects(deleteVanished(page, 'Old Cafe'), /has a note/);
  await assert.rejects(deleteVanished(page, 'Twin'), /twice/);
  assert.equal((await titles()).length, 4);
});
