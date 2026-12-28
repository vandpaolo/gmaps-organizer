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
