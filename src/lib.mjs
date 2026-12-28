import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';

// Merge every Takeout list in a folder into one row per unique place.
export function mergeExport(dir) {
  const places = new Map();
  const lists = {};
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.csv')).sort()) {
    const list = file.slice(0, -4);
    const rows = parse(fs.readFileSync(path.join(dir, file)), { bom: true, relax_column_count: true });
    // Lists with a description have extra rows above the header.
    const h = rows.findIndex((r) => r[0] === 'Title');
    if (h < 0) throw new Error(`${file}: no header row found (is your Takeout export in English?)`);
    lists[list] = 0;
    for (const r of rows.slice(h + 1)) {
      const d = Object.fromEntries(rows[h].map((k, i) => [k, r[i] ?? '']));
      if (!d.URL) continue;
      lists[list]++;
      const id = /!1s(0x[0-9a-f]+:0x[0-9a-f]+)/.exec(d.URL)?.[1];
      const pin = /\/maps\/search\/(-?[\d.]+),(-?[\d.]+)/.exec(d.URL);
      const key = id ?? d.URL;
      const p = places.get(key) ?? {
        id: key, kind: id ? 'place' : pin ? 'pin' : 'link',
        title: d.Title.replace(/\s+/g, ' ').trim(), url: d.URL, lists: [], notes: [],
        ...(pin && { lat: +pin[1], lng: +pin[2] }),
      };
      if (!p.lists.includes(list)) p.lists.push(list);
      if (d.Note) p.notes.push(d.Note);
      places.set(key, p);
    }
  }
  return { lists, places: [...places.values()] };
}

// Read scraped results: id -> latest result. A success is never replaced by a later error.
// Half-written lines (killed while writing) are skipped, so that place is simply read again.
export function readScraped(file) {
  const out = new Map();
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    if (!r.error || !out.has(r.id)) out.set(r.id, r);
  }
  return out;
}

// Make sure the next result starts on its own line.
export function closeLastLine(file) {
  if (fs.existsSync(file) && !/(^|\n)$/.test(fs.readFileSync(file, 'utf8'))) fs.appendFileSync(file, '\n');
}

export function readJson(file, fallback) {
  if (!fs.existsSync(file)) {
    if (fallback !== undefined) return fallback;
    console.error(`${file} is missing. Do the earlier steps first, see README.md.`);
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
