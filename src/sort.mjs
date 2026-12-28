// The sorting rules, without reading or writing files, so they can be tested.

export const COORDS = 'Saved coordinates'; // pins and bare addresses: no city, only this list
const DAY_TRIP = 100; // km: without a better list, a day trip stays with its city

export function km(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * r / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// First guess of what each list is, to be checked by the owner:
// category (one of our folders), tier, city (most places close together) or other.
export function draftLists(lists, places, info, folders) {
  const median = (x) => x.sort((a, b) => a - b)[x.length >> 1];
  const draft = {};
  for (const name of Object.keys(lists)) {
    const pts = places.filter((p) => p.lists.includes(name)).map((p) => ({ ...p, ...info.get(p.id) })).filter((p) => p.lat != null);
    if (folders.includes(name)) draft[name] = { type: 'category' };
    else if (/^[sa] tier$/i.test(name)) draft[name] = { type: 'tier', tier: name[0].toUpperCase() };
    else if (pts.length < 3) draft[name] = { type: 'other' };
    else {
      const c = { lat: median(pts.map((p) => p.lat)), lng: median(pts.map((p) => p.lng)) };
      const near = pts.filter((p) => km(p, c) < 30).length / pts.length;
      draft[name] = near >= 0.6 ? { type: 'city', ...c, radius: 30 } : { type: 'other' };
    }
  }
  return draft;
}

// Is this search result really the vanished place? The name must match and it must be in the same city.
export function sameListing(title, found, city) {
  if (found.error || !found.id || found.lat == null || city?.lat == null || km(found, city) > city.radius) return false;
  const plain = (s) => s.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
  const [a, b] = [plain(title), plain(found.name)];
  return Math.min(a.length, b.length) >= 5 && (a.includes(b) || b.includes(a));
}

// info: scraped data per id. conf: data/lists.json. cfg: config/categories.json.
// moved: search results for vanished places. overrides: decisions by hand, per id
// (category, city, action, or replace with a new listing).
export function sortPlaces({ places, info, conf, cfg, moved = {}, overrides = {} }) {
  const rules = cfg.rules.map(([f, r]) => [f, new RegExp(r, 'i')]);
  const cities = Object.entries(conf).filter(([, c]) => c.type === 'city' && !c.is && c.lat != null);
  const cityLists = (p) => [...new Set(p.lists.filter((l) => conf[l]?.type === 'city').map((l) => conf[l].is ?? l))];
  const all = places.map((p) => {
    const scraped = info.get(p.id);
    const found = moved[p.id];
    const replace = overrides[p.id]?.replace
      ?? (scraped?.gone && found && sameListing(p.title, found, conf[cityLists(p)[0]]) ? found : null);
    return replace
      ? { ...p, ...replace, old_id: p.id, url: `https://www.google.com/maps/place/x/data=!4m2!3m1!1s${replace.id}` }
      : { ...p, ...scraped };
  });

  const rows = all.map((p) => {
    const why = [];
    const current = cityLists(p);
    const tier = ['S', 'A'].find((t) => p.lists.some((l) => conf[l]?.tier === t)) ?? '';
    let category = '', city = current.join('; '), off = '';
    if (p.kind === 'place' && p.lat != null) {
      const near = cities.map(([n, c]) => ({ n, d: km(p, c), c })).sort((a, b) => a.d / a.c.radius - b.d / b.c.radius);
      const best = near.find((x) => x.d <= x.c.radius);
      // Wrong if outside the list's radius, or clearly in the middle of another list's city.
      const bad = current.filter((n) => {
        const x = near.find((y) => y.n === n);
        if (!x) return false; // a list without a centre cannot be checked
        return x.d > x.c.radius || (!x.c.region && x.d > 12 && best && !best.c.region && best.n !== n && best.d < 8);
      });
      if (bad.length) {
        off = Math.round(near.find((y) => y.n === bad[0]).d);
        why.push('wrong location');
        const good = current.filter((n) => !bad.includes(n));
        city = good.length ? good.join('; ') : best?.n ?? (off <= DAY_TRIP ? current[0] : `NEW: ${p.area || '?'}`);
      } else if (!current.length) {
        why.push('no city list');
        city = best?.n ?? `NEW: ${p.area || '?'}`;
      }
    } else if (p.kind === 'place' && p.lat === null) why.push('no location found');
    if (p.kind === 'place') {
      if (p.error || (p.lat === undefined && !p.gone)) why.push('page did not load');
      else if (p.gone) why.push('no longer on Google Maps');
      else if (p.closed === 'Permanently closed') why.push('permanently closed');
      else {
        category = rules.find(([, r]) => r.test(p.category ?? ''))?.[0] ?? '';
        if (!category) why.push(p.category ? 'unknown category' : p.area ? 'no category' : 'address or town');
      }
    } else why.push(p.kind === 'pin' ? 'dropped pin' : 'not a place');
    let action = 'keep';
    if (p.kind === 'link') action = 'leave';
    else if (p.kind === 'pin' || (why.includes('address or town') && /\d/.test(p.title))) category = COORDS;
    else if (why.includes('address or town')) category = 'Tourism'; // towns, neighbourhoods, squares
    if (p.closed === 'Permanently closed' || p.gone) action = 'remove';
    if (p.old_id) { action = 'replace'; why.push('listing replaced'); }
    const o = overrides[p.old_id ?? p.id] ?? {};
    action = o.action ?? action; category = o.category ?? category; city = o.city ?? city;
    if (category === COORDS) city = '';
    if (action === 'remove' || action === 'leave') category = city = '';
    return {
      action,
      check: why.join(', '), title: p.title || p.name || '', category, city, tier,
      google_category: p.category ?? '', area: p.area ?? '', km_off: off, closed: p.closed ?? '',
      current_lists: p.lists.join('; '), google_name: p.name ?? '', address: p.address ?? '',
      notes: p.notes.join(' / '), lat: p.lat ?? '', lng: p.lng ?? '', url: p.url, id: p.id, old_id: p.old_id ?? '',
    };
  });
  const order = ['wrong location', 'no city list', 'unknown category', 'no category', 'address or town', 'page did not load', 'no longer on Google Maps', 'no location', 'permanently closed', 'listing replaced', 'dropped pin', 'not a place'];
  const rank = (r) => (r.check ? order.findIndex((o) => r.check.includes(o)) : 99);
  return rows.sort((a, b) => rank(a) - rank(b) || a.city.localeCompare(b.city) || a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
}
