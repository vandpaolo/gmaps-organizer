import assert from 'node:assert/strict';
import test from 'node:test';
import { problems, targets } from '../src/targets.mjs';

const conf = { ROME: { type: 'city' }, PARIS: { type: 'city' }, 'Paris(1)': { type: 'city', is: 'PARIS' }, 'Top places': { type: 'tier', tier: 'S' } };
const folders = ['Coffee', 'Restaurants', 'Saved coordinates'];
const row = (o) => ({ action: 'keep', title: 'T', category: 'Coffee', city: 'ROME', tier: '', current_lists: 'ROME', id: 'x', url: 'u', ...o });
const add = (o, split) => targets([row(o)], conf, split)[0]?.add;

test('adds only the missing lists', () => {
  assert.deepEqual(add({}), ['Coffee']);
  assert.deepEqual(add({ current_lists: 'ROME; Coffee' }), []);
  assert.deepEqual(add({ city: 'PARIS', tier: 'S' }), ['PARIS', 'Coffee', 'Top places']);
});
test('a replaced listing goes in all lists, a removed place in none', () => {
  assert.deepEqual(add({ action: 'replace' }), ['ROME', 'Coffee']);
  assert.equal(add({ action: 'remove' }), undefined);
  assert.equal(add({ action: 'leave' }), undefined);
});
test('a big category can be split in home and abroad', () => {
  const split = { Restaurants: { home: ['ROME'], abroad: 'Restaurants abroad' } };
  assert.deepEqual(add({ category: 'Restaurants' }, split), ['Restaurants']);
  assert.deepEqual(add({ category: 'Restaurants', city: 'PARIS', current_lists: 'PARIS' }, split), ['Restaurants abroad']);
});
test('typing mistakes in the review file are found', () => {
  const n = (o) => problems([row(o)], conf, folders).length;
  assert.equal(n({}), 0);
  assert.equal(n({ category: 'Saved coordinates', city: '' }), 0);
  for (const o of [{ action: 'kep' }, { category: 'Cofee' }, { city: 'Rom' }, { city: '' }, { city: 'Paris(1)' }, { tier: 'B' }]) assert.equal(n(o), 1, JSON.stringify(o));
});
