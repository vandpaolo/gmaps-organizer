import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { COORDS, draftLists, km, sameListing, sortPlaces } from '../src/sort.mjs';

const cfg = JSON.parse(fs.readFileSync(new URL('../config/categories.json', import.meta.url)));
const ROME = { lat: 41.893, lng: 12.483 }, PARIS = { lat: 48.857, lng: 2.352 };
const conf = {
  ROME: { type: 'city', ...ROME, radius: 30 }, 'Rome(1)': { type: 'city', is: 'ROME' },
  PARIS: { type: 'city', ...PARIS, radius: 30 }, 'S TIER': { type: 'tier', tier: 'S' }, Misc: { type: 'other' },
};
const place = (o) => ({ id: 'x', kind: 'place', title: 'Test', url: 'u', lists: ['ROME'], notes: [], ...o });
const scraped = (o) => ({ name: 'Test', category: 'Restaurant', area: 'Rome, Italy', closed: '', ...ROME, ...o });
const sort1 = (p, i, extra = {}) => sortPlaces({ places: [place(p)], info: new Map([['x', i]]), conf, cfg, ...extra })[0];

test('categories that are easy to get wrong', () => {
  const want = {
    'Ramen restaurant': 'Restaurants', 'Tapas bar': 'Restaurants', 'Espresso bar': 'Coffee', 'Cocktail bar': 'Bars',
    'Discount store': 'Shopping', 'Stationery store': 'Shopping', 'Building materials store': 'Shopping', 'Tea store': 'Shopping',
    'Passport photo processor': 'Practical', 'Transportation service': 'Practical', 'Business park': 'Practical', 'Subway station': 'Practical',
    '4-star hotel': 'Practical', 'Ice cream shop': 'Coffee', 'Brunch restaurant': 'Coffee', 'Art museum': 'Tourism', 'Beach': 'Nature', 'Movie theater': 'Entertainment',
  };
  for (const [category, folder] of Object.entries(want)) assert.equal(sort1({}, scraped({ category })).category, folder, category);
});

test('every rule points to an existing folder', () => {
  for (const [folder] of cfg.rules) assert.ok(cfg.folders.includes(folder), folder);
});

test('a place in the right city needs no check', () => {
  const r = sort1({ lists: ['Rome(1)', 'S TIER'] }, scraped());
  assert.deepEqual([r.check, r.action, r.city, r.tier], ['', 'keep', 'ROME', 'S']);
});

test('a place in the wrong city moves to the right list', () => {
  const r = sort1({}, scraped(PARIS));
  assert.deepEqual([r.check, r.city, r.km_off], ['wrong location', 'PARIS', 1105]);
});

test('without a better list, a day trip stays and a far place asks for a new list', () => {
  assert.equal(sort1({}, scraped({ lat: 42.5, lng: 12.5 })).city, 'ROME');
  assert.equal(sort1({}, scraped({ lat: 35, lng: 135.7, area: 'Kyoto, Japan' })).city, 'NEW: Kyoto, Japan');
});

test('a place without a city list gets one', () => {
  assert.deepEqual([sort1({ lists: ['Misc'] }, scraped())].map((r) => [r.check, r.city])[0], ['no city list', 'ROME']);
});

test('closed and vanished places are removed', () => {
  assert.equal(sort1({}, scraped({ closed: 'Permanently closed' })).action, 'remove');
  assert.equal(sort1({}, scraped({ closed: 'Temporarily closed' })).action, 'keep');
  assert.equal(sort1({}, { gone: true }).action, 'remove');
});

test('a place that could not be read is kept and flagged', () => {
  for (const i of [{ error: 'timeout' }, undefined]) {
    const r = sort1({}, i);
    assert.deepEqual([r.action, r.check, r.city], ['keep', 'page did not load', 'ROME']);
  }
});

test('a vanished place is replaced only by a matching listing in the same city', () => {
  const found = { id: 'new', name: 'Café Test Rome', category: 'Cafe', ...ROME };
  const r = sort1({ title: 'Cafe Test' }, { gone: true }, { moved: { x: found } });
  assert.deepEqual([r.action, r.id, r.old_id, r.category], ['replace', 'new', 'x', 'Coffee']);
  assert.ok(!sameListing('Cafe Test', { ...found, ...PARIS }, conf.ROME));
  assert.ok(!sameListing('Bar Uno', found, conf.ROME));
});

test('pins and bare addresses go to one list without a city, towns stay', () => {
  const none = { category: '', area: '' };
  for (const r of [sort1({ kind: 'pin', ...ROME }), sort1({ title: 'Via Roma 12' }, scraped(none))]) assert.deepEqual([r.category, r.city], [COORDS, '']);
  assert.deepEqual([sort1({ title: 'Trastevere' }, scraped(none))].map((r) => [r.category, r.city])[0], ['Tourism', 'ROME']);
});

test('decisions by hand win', () => {
  const r = sort1({}, scraped(), { overrides: { x: { category: 'Bars', city: 'PARIS' } } });
  assert.deepEqual([r.category, r.city], ['Bars', 'PARIS']);
});

test('drafts what each list is', () => {
  const at = (id, list, c) => place({ id, lists: [list], ...c });
  const places = [...[1, 2, 3].map((i) => at(`r${i}`, 'ROME', ROME)), at('a', 'Trips', ROME), at('b', 'Trips', PARIS), at('c', 'Trips', { lat: 0, lng: 0 })];
  const d = draftLists({ ROME: 3, Trips: 3, Coffee: 0, 'A Tier': 0, Tiny: 0 }, places, new Map(), cfg.folders);
  assert.deepEqual(Object.values(d).map((x) => x.type), ['city', 'other', 'category', 'tier', 'other']);
  assert.ok(km(d.ROME, ROME) < 1);
});
