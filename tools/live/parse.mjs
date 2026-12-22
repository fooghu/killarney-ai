// Pure helpers for tools/live/update.mjs: reading RSS and CSV, and choosing what to keep.
const KILLARNEY = [52.059, -9.507];
export const NEAR_KM = 12;     // counts as "Killarney"
export const NEARBY_KM = 35;   // shown with a "Nearby" label

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', euro: '€', eacute: 'é', aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú' };
export const decode = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});
// Entities are decoded twice because feeds often escape HTML inside XML.
export const plain = s => decode(decode(String(s ?? '')).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
export const webUrl = s => { try { const u = new URL(String(s).trim()); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };

export function parseRss(xml) {
  if (!/<(rss|rdf:RDF)\b/i.test(xml)) throw new Error('not an RSS feed');
  return [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map(([item]) => {
    const tag = t => ((item.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`, 'i')) || [])[1] || '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
    const when = new Date(tag('pubDate').trim());
    return {
      title: plain(tag('title')), url: webUrl(decode(tag('link'))), date: isNaN(when) ? '' : when.toISOString(),
      // The feed's own summary: used to judge relevance, and for the one-line teaser.
      cats: [...item.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category>/gi)].map(m => plain(m[1].replace(/<!\[CDATA\[|\]\]>/g, ''))),
      hay: [...item.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category>/gi)].map(m => m[1]).concat(tag('description')).map(s => plain(s.replace(/<!\[CDATA\[|\]\]>/g, ''))).join(' '),
    };
  });
}

// One very short line from the publisher's own feed summary, never the article itself.
export function teaser(i) {
  let s = i.hay;
  for (const c of i.cats || []) if (s.startsWith(c)) s = s.slice(c.length).trim();
  for (let at; i.title && (at = s.indexOf(i.title)) >= 0 && at < 80;) s = s.slice(at + i.title.length).trim();
  if (/^(words|photos?|pictures?|by)\b/i.test(s)) return ''; // starts with a credit line
  s = s.replace(/\s*The post .* appeared first on .*$/, '').replace(/\s*(\[…\]|…)$/, '…');
  const first = short((s.match(/^.{30,}?[a-z\d)][.!?](?=\s|$)/) || [s])[0], 140);
  return first.length < 25 ? '' : first;
}

export function pickNews(items, source, config, now = new Date()) {
  const blocked = new RegExp(`\\b(${config.blockWords.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i');
  const oldest = now - config.maxAgeDays * 864e5;
  const titles = new Set();
  return items.filter(i => {
    const all = `${i.title} ${i.hay}`, t = Date.parse(i.date);
    return i.title && i.url && t >= oldest && t <= +now + 36e5
      && !blocked.test(all) && !config.hiddenLinks.includes(i.url)
      && (!source.mustMention || /killarney/i.test(all))
      && !titles.has(i.title) && titles.add(i.title);
  }).map(i => ({ title: i.title, url: i.url, date: i.date, source: source.name, ...(source.teaser && { teaser: teaser(i) }) }));
}

// National Park notices stay useful for longer than news, except alerts (fire, storm…), which date quickly.
const ALERT = /\b(warning|danger|risk|storm|clos(ed|ure|ures|ing)|flood\w*|weather)\b/i;
export function pickPark(items, now = new Date()) {
  return items.filter(i => {
    const age = (now - Date.parse(i.date)) / 864e5;
    return i.title && i.url && age >= 0 && age <= (ALERT.test(i.title) ? 7 : 240);
  }).slice(0, 3).map(i => ({ title: i.title, url: i.url, date: i.date, alert: ALERT.test(i.title), teaser: teaser(i) }));
}

export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = (rows.shift() || []).map(h => h.trim().toLowerCase().replace(/[^a-z]/g, ''));
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}

const km = (lat, lon) => {
  const r = Math.PI / 180, [a, b] = KILLARNEY;
  const h = Math.sin((lat - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(lat * r) * Math.sin((lon - b) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
// The file uses DD/MM/YYYY. ISO dates are accepted too, in case the publisher changes it.
const isoDay = s => { const m = String(s).match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : (String(s).match(/^\d{4}-\d{2}-\d{2}/) || [''])[0]; };
const nextDay = d => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
const clock = s => (String(s).match(/\b([01]?\d|2[0-3]):[0-5]\d/) || [''])[0].padStart(5, '0').replace(/^0{5}$/, '');
const short = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '').replace(/[\s.,;:–-]+$/, '') + '…';
// First sentence only. Left out when it names another year: venues often reuse last year's text.
const blurb = (s, start) => {
  s = s.replace(/([a-z][.!?])([A-Z])/g, '$1 $2');
  const first = short((s.match(/^.{40,}?[.!?](?=\s|$)/) || [s])[0], 170);
  return (first.match(/\b20\d\d\b/g) || []).some(y => y !== start.slice(0, 4)) ? '' : first;
};

export function pickEvents(rows, today) {
  if (!rows.length || !('name' in rows[0] && 'startdate' in rows[0])) throw new Error('events file has unexpected columns: ' + Object.keys(rows[0] || {}).join(', '));
  if (!rows.some(r => isoDay(r.startdate))) throw new Error('events file has an unknown date format: ' + rows[0].startdate);
  const seen = new Set(), out = [];
  for (const r of rows) {
    const start = isoDay(r.startdate), end = isoDay(r.enddate) || start;
    if (!r.name || !start || end < today) continue;
    const lat = parseFloat(r.latitude), lon = parseFloat(r.longitude);
    const dist = lat && lon ? km(lat, lon) : /killarney/i.test(`${r.venuename} ${r.address}`) ? 0 : Infinity;
    if (dist > NEARBY_KM) continue;
    const name = plain(r.name), key = name.toLowerCase() + start;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      name, start, end, time: clock(r.starttime), venue: plain(r.venuename) || plain(r.address).split(',')[0],
      url: webUrl(r.contacturl) || webUrl(r.bookingurl), free: /^(true|yes|1)$/i.test(r.isfreetovisit),
      nearby: dist > NEAR_KM, text: blurb(plain(r.description), start),
    });
  }
  // Repeating events have one row per day: join back-to-back days into a single run.
  out.sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
  const runs = [];
  for (const e of out) {
    const run = runs.findLast(x => x.name === e.name && x.venue === e.venue);
    if (run && e.start <= nextDay(run.end)) { if (e.end > run.end) run.end = e.end; } else runs.push(e);
  }
  return runs;
}
