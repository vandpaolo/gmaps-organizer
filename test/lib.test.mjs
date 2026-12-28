import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { closeLastLine, mergeExport, readScraped } from '../src/lib.mjs';

const { lists, places } = mergeExport(path.join(import.meta.dirname, 'fixtures/Saved'));
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gmaps-')), 'scraped.jsonl');

test('counts every list, also empty ones and ones with a description', () => {
  assert.deepEqual(lists, { Empty: 0, Favourites: 2, ROME: 3 });
});

test('a place in two lists becomes one row that keeps its note', () => {
  const p = places.filter((x) => x.id === '0xa1:0xb1');
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].lists, ['Favourites', 'ROME']);
  assert.deepEqual(p[0].notes, ['Book ahead']);
});

test('recognises places, pins and links', () => {
  assert.deepEqual(places.map((p) => p.kind).sort(), ['link', 'pin', 'place', 'place']);
  const pin = places.find((p) => p.kind === 'pin');
  assert.deepEqual([pin.lat, pin.lng], [41.9, -12.5]);
  assert.ok(places.some((p) => p.title === 'Trevi Fountain'));
});

test('a file without a header gives a clear error', () => {
  const f = tmp();
  fs.writeFileSync(path.join(path.dirname(f), 'Bad.csv'), 'a,b\n');
  assert.throws(() => mergeExport(path.dirname(f)), /Bad\.csv: no header row/);
});

test('an error never replaces a success, a success replaces an error', () => {
  const f = tmp();
  fs.writeFileSync(f, '{"id":"1","name":"ok"}\n{"id":"1","error":"x"}\n{"id":"2","error":"x"}\n{"id":"2","name":"ok"}\n');
  assert.deepEqual([...readScraped(f).values()].map((r) => r.name), ['ok', 'ok']);
});

test('a half-written line loses nothing else', () => {
  const f = tmp();
  fs.writeFileSync(f, '{"id":"1","name":"ok"}\n{"id":"2","na');
  closeLastLine(f);
  fs.appendFileSync(f, '{"id":"3","name":"ok"}\n');
  assert.deepEqual([...readScraped(f).keys()], ['1', '3']);
});
