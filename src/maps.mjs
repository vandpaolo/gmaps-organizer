// Everything that depends on how the Google Maps website looks lives in this file.
import { chromium } from 'playwright';

const TITLE = 'h1.DUwDvf';
const ADDRESS = 'button[data-item-id="address"]';

export class BlockedError extends Error {}

// A logged-out browser. Images and map tiles are skipped to save time and traffic.
export async function openBrowser() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1300, height: 900 } });
  await ctx.route('**/*', (r) => (['image', 'media', 'font'].includes(r.request().resourceType())
    || r.request().url().includes('/maps/vt') ? r.abort() : r.continue()));
  return { browser, ctx };
}

export async function passConsent(ctx) {
  const page = await ctx.newPage();
  await page.goto('https://www.google.com/maps?hl=en');
  if (page.url().includes('consent.')) {
    await page.locator('button:has-text("Reject all")').first().click();
    await page.waitForURL(/google\.com\/maps/);
  }
  await page.close();
}

// Returns { gone: true } when Google no longer has this place ID.
export async function readPlace(page, { id, url }, { emptyWait = 8000 } = {}) {
  await page.goto(`${url}?hl=en`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  if (page.url().includes('/sorry/')) throw new BlockedError('blocked by Google');
  await page.locator(TITLE).first().waitFor({ state: 'attached', timeout: 15000 });
  const named = await page.locator(TITLE, { hasText: /\S/ }).first().waitFor({ timeout: emptyWait }).then(() => true, () => false);
  if (!named) return { gone: true };
  await page.locator(ADDRESS).first().waitFor({ timeout: 2500 }).catch(() => {});
  return page.evaluate(([placeId, title, address]) => {
    const text = (s) => document.querySelector(s)?.innerText.replace(/[\ue000-\uf8ff]/g, '').replace(/\s+/g, ' ').trim() || '';
    const state = JSON.stringify(window.APP_INITIALIZATION_STATE ?? '');
    // Only trust coordinates if the page data is about this exact place.
    const ll = state.includes(placeId) && /\[null,null,(-?\d+\.?\d*),(-?\d+\.?\d*)\]/.exec(state);
    const panel = document.querySelector('div[role="main"]')?.innerText ?? '';
    return {
      name: text(title),
      // Hotels show "4-star hotel" instead of a normal category.
      category: text('button[jsaction*="category"]')
        || /\d-star hotel/.exec(panel)?.[0] || (/Check availability|Compare prices/.test(panel) ? 'Hotel' : ''),
      address: text(address),
      area: text('button[data-item-id="oloc"]').replace(/^\S+\+\S*\s*/, ''),
      closed: /Permanently closed|Temporarily closed/.exec(panel)?.[0] ?? '',
      lat: ll ? +ll[1] : null,
      lng: ll ? +ll[2] : null,
    };
  }, [id, TITLE, ADDRESS]);
}

// First search result for a name, near a point if given.
export async function searchPlace(page, query, near) {
  const at = near ? `/@${near.lat},${near.lng},12z` : '';
  await page.goto(`https://www.google.com/maps/search/${encodeURIComponent(query)}${at}?hl=en`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  if (page.url().includes('/sorry/')) throw new BlockedError('blocked by Google');
  // Either a list of results, or straight to the only match.
  await page.waitForFunction(() => document.querySelector('a.hfpxzc') || /\/maps\/place\/[^/]/.test(location.href), null, { timeout: 12000 });
  const first = page.locator('a.hfpxzc').first();
  const url = (await first.count()) ? await first.getAttribute('href') : page.url();
  const id = /!1s(0x[0-9a-f]+:0x[0-9a-f]+)/.exec(url)?.[1];
  if (!id) throw new Error('no result');
  return { ...await readPlace(page, { id, url: `https://www.google.com/maps/place/x/data=!4m2!3m1!1s${id}` }), id };
}

const SAVE = 'div[role="main"] button[data-value^="Save"]';
const MENU = '[role="menu"][aria-label="Save in your lists"]';

export async function openPlace(page, url) {
  await page.goto(`${url}?hl=en`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  if (page.url().includes('/sorry/')) throw new BlockedError('blocked by Google');
  await page.locator(SAVE).first().waitFor({ timeout: 15000 });
}

// The lists in the Save menu, in order: { name, shared, count, checked }.
export async function openSaveMenu(page) {
  if (!await page.locator(MENU).isVisible()) await page.locator(SAVE).first().click();
  await page.locator(`${MENU} [role="menuitemradio"]`).first().waitFor({ timeout: 10000 });
  return page.locator(`${MENU} [role="menuitemradio"]`).evaluateAll((all) => all.map((e) => {
    const lines = e.innerText.split('\n').map((s) => s.replace(/[\ue000-\uf8ff]/g, '').trim()).filter(Boolean);
    const info = lines.at(-1);
    return { name: lines.at(-2), shared: info.startsWith('Shared'), count: +(/([\d,.]+) place/.exec(info)?.[1].replace(/\D/g, '') ?? 0), checked: e.getAttribute('aria-checked') === 'true' };
  }));
}

export async function closeSaveMenu(page) {
  if (await page.locator(MENU).isVisible()) await page.keyboard.press('Escape');
  await page.locator(MENU).waitFor({ state: 'hidden', timeout: 5000 });
}

// Takeout replaces some characters in list names by "_". Of two lists with the same name, use the biggest.
export function findList(menu, name) {
  const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/_/g, '.')}$`);
  let best = -1;
  menu.forEach((m, i) => { if (re.test(m.name) && (best < 0 || m.count > menu[best].count)) best = i; });
  return best;
}

// Puts the open place in a list. Clicking a ticked list would remove the place from it,
// so this only ever clicks a list that is not ticked, and checks the result.
export async function addToList(page, name) {
  const menu = await openSaveMenu(page);
  const i = findList(menu, name);
  if (i < 0) return 'no such list';
  if (menu[i].checked) return 'already there';
  const item = page.locator(`${MENU} [role="menuitemradio"]`).nth(i);
  if (await item.getAttribute('aria-checked') !== 'false' || !(await item.innerText()).includes(menu[i].name)) throw new Error('the menu changed while reading it');
  await item.click();
  await page.waitForTimeout(1500);
  if (await page.locator(MENU).isVisible()) await closeSaveMenu(page);
  const after = await openSaveMenu(page);
  // Same name and ticked now: lists that contain the place move to the top.
  const ok = after.filter((m) => m.name === menu[i].name && m.checked).length > menu.filter((m) => m.name === menu[i].name && m.checked).length;
  if (!ok) throw new Error(`not saved in ${name} (full list, or Google refused)`);
  return 'added';
}
