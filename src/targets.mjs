// Works out which lists every place must be added to. Only adds, never removes.

// split (optional, data/settings.json): { "Restaurants": { "home": ["PARIS"], "abroad": "Restaurants abroad" } }
export function targets(rows, conf, split = {}) {
  const tierList = (t) => Object.keys(conf).find((l) => conf[l].tier === t);
  return rows.filter((r) => r.action === 'keep' || r.action === 'replace').map((r) => {
    const s = split[r.category];
    const category = s && !s.home.includes(r.city) ? s.abroad : r.category;
    const want = [r.city, category, r.tier && tierList(r.tier)].filter(Boolean);
    // A replaced listing is new to Google, so it is in no list yet.
    const has = r.action === 'replace' ? [] : r.current_lists.split('; ');
    return { id: r.id, title: r.title, url: r.url, from: r.current_lists.split('; '), lists: want, add: want.filter((l) => !has.includes(l)) };
  });
}

// What to take out of Google Maps: closed places from every list, other places from city lists they
// do not belong in. need: lists the place must be in first, so nothing gets lost on the way.
export function removals(rows, conf) {
  const real = (l) => conf[l]?.is ?? l;
  return rows.flatMap((r) => {
    const from = r.current_lists.split('; ').filter(Boolean);
    const base = { id: r.id, title: r.title, url: r.url, from };
    if (r.action === 'remove') return [{ ...base, everywhere: true, remove: from, need: [] }];
    if (r.action !== 'keep') return [];
    const remove = from.filter((l) => conf[l]?.type === 'city' && real(l) !== r.city);
    return remove.length ? [{ ...base, everywhere: false, remove, need: [r.city, r.category].filter(Boolean) }] : [];
  });
}

// What stops us from applying the review file.
export function problems(rows, conf, folders) {
  const out = [];
  for (const [i, r] of rows.entries()) {
    const bad = (m) => out.push(`row ${i + 2}, ${r.title}: ${m}`);
    if (!['keep', 'replace', 'remove', 'leave'].includes(r.action)) bad(`unknown action "${r.action}"`);
    if (!['keep', 'replace'].includes(r.action)) continue;
    if (!folders.includes(r.category)) bad(`unknown category "${r.category}"`);
    if (r.city ? conf[r.city]?.type !== 'city' || conf[r.city].is : r.category !== folders.at(-1)) bad(`unknown city "${r.city}"`);
    if (r.tier && !['S', 'A'].includes(r.tier)) bad(`unknown tier "${r.tier}"`);
  }
  return out;
}

// A small varied test: one place per category and per tier, all in the biggest city.
export function sample(todo, folders) {
  const n = {};
  for (const t of todo) if (t.lists.length > 1) n[t.lists[0]] = (n[t.lists[0]] ?? 0) + 1;
  const city = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  const here = todo.filter((t) => t.lists[0] === city && t.add.length);
  const tiers = [...new Set(here.map((t) => t.lists[2]).filter(Boolean))];
  const picked = tiers.map((l) => here.find((t) => t.lists[2] === l));
  for (const f of folders) picked.push(here.find((t) => t.lists[1] === f && !t.lists[2] && !picked.includes(t)));
  return picked.filter(Boolean);
}
