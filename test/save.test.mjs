// A fake Save menu that behaves like Google's: clicking a ticked list removes the place.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { addToList, findList, openBrowser, openSaveMenu } from '../src/maps.mjs';

let browser, page;
before(async () => { let ctx; ({ browser, ctx } = await openBrowser()); page = await ctx.newPage(); });
after(() => browser.close());
const setup = (lists, { broken = false } = {}) => page.setContent(`<div role="main"><button data-value="Save">Save</button></div><script>{
  const lists = ${JSON.stringify(lists)}; window.lists = lists; window.clicks = 0;
  const close = () => document.querySelector('[role=menu]')?.remove();
  addEventListener('keydown', (e) => e.key === 'Escape' && close());
  document.querySelector('button').onclick = () => {
    const m = document.createElement('div'); m.role = 'menu'; m.ariaLabel = 'Save in your lists';
    for (const l of [...lists].sort((a, b) => b.on - a.on)) {
      const e = document.createElement('div'); e.role = 'menuitemradio'; e.ariaChecked = String(l.on);
      e.innerHTML = '<div>\\ue866</div><div>' + l.name + '</div><div>' + (l.shared ? 'Shared' : 'Private') + ' · ' + l.count + ' places</div>';
      e.onclick = () => { clicks++; if (!${broken}) l.on = !l.on; close(); }; m.append(e);
    }
    document.body.append(m);
  };}</script>`);
const on = () => page.evaluate(() => window.lists.filter((l) => l.on).map((l) => l.name + l.count));
const L = (name, count, isOn = false, shared = false) => ({ name, count, on: isOn, shared });

test('reads the menu', async () => {
  await setup([L('ROME', 413, true), L('PARIS', 1, false, true)]);
  assert.deepEqual(await openSaveMenu(page), [{ name: 'ROME', shared: false, count: 413, checked: true }, { name: 'PARIS', shared: true, count: 1, checked: false }]);
});
test('adds to several lists', async () => {
  await setup([L('ROME', 5, true), L('Bars', 0), L('Coffee', 0)]);
  assert.equal(await addToList(page, 'Bars'), 'added');
  assert.equal(await addToList(page, 'Coffee'), 'added');
  assert.deepEqual(await on(), ['ROME5', 'Bars0', 'Coffee0']);
});
test('never clicks a list the place is already in', async () => {
  await setup([L('ROME', 5, true)]);
  assert.equal(await addToList(page, 'ROME'), 'already there');
  assert.deepEqual([await on(), await page.evaluate(() => window.clicks)], [['ROME5'], 0]);
});
test('a missing list or a refused save is noticed', async () => {
  await setup([L('ROME', 5)], { broken: true });
  assert.equal(await addToList(page, 'Bars'), 'no such list');
  await assert.rejects(addToList(page, 'ROME'), /not saved/);
});
test('finds the right list by its export name', () => {
  const menu = [L('ROME', 1), L('ROME', 9), L("Isola d'Elba", 2), L('Rome', 99)];
  assert.equal(findList(menu, 'ROME'), 1);
  assert.equal(findList(menu, 'Isola d_Elba'), 2);
  assert.equal(findList(menu, 'ROM'), -1);
});
