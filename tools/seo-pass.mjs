// SEO pass over every guide/hub page. Re-runnable (idempotent).
//   node tools/seo-pass.mjs
// - title, meta description, og:/twitter: title+description, og:url (from tools/seo-meta.json)
// - canonical = clean URL
// - JSON-LD (data-auto="page"): WebPage with author, plus a
//   TouristAttraction (with coordinates) or Event where we know enough
// - byline "By Bart · Checked on <date>, by visit" under the breadcrumb on guide pages
// - an id on every heading, so search results can open a guide at the right section
// - sitemap.xml <lastmod>
// - data/search.json, the site search index (tools/search-index.mjs)
// Dates come from tools/checked-dates.json, and only when a person really checked the
// whole page: "/eat-drink/restaurants": { "date": "2027-01-15", "how": "visit" }
// ("how" is "visit" or "phone"). A page that is not listed shows no date anywhere.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SITE = 'https://www.killarney.ai';
const META = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/seo-meta.json'), 'utf8'));
const CHECKED = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/checked-dates.json'), 'utf8'));
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pages = Object.keys(META).filter(k => k.startsWith('/'));

// Coordinates: the 3D map pins in index.html are the source of truth.
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const GEO = {};
for (const m of index.matchAll(/<a class="map-pin[^"]*" href="([^"]+)" data-lon="([-\d.]+)" data-lat="([-\d.]+)"/g)) GEO[m[1]] ||= [+m[3], +m[2]];
GEO['/heritage/kenmare-stone-circle'] = [51.8796, -9.5873];

// Pages that describe one place → TouristAttraction
const PLACES = ['/discover/national-park', '/discover/gap-of-dunloe', '/discover/torc-waterfall', '/discover/three-lakes',
  '/discover/ladies-view', '/discover/macgillycuddys-reeks', '/discover/black-valley', '/discover/reenadinna-yew-wood',
  '/discover/killarneywood', '/discover/muckross-gardens', '/discover/purple-mountain', '/heritage/innisfallen-island',
  '/heritage/muckross-abbey', '/heritage/aghadoe', '/heritage/ross-island', '/heritage/kenmare-stone-circle'];
// Events with fixed, known dates → Event (Google needs a real startDate)
// `organizer` and `price` (lowest ticket, EUR) go in only when the organisers' own pages or the press confirm them.
// Google also suggests `performer`; it is left out because these festivals have no single named act.
const EVENTS = {
  '/events/wander-wild': { name: 'Wander Wild Festival 2027', startDate: '2027-04-09', endDate: '2027-04-11', place: 'Killarney National Park and town centre', locality: 'Killarney', free: false, price: 10, tickets: 'https://wanderwildfestival.com/full-schedule/' },
  '/events/puck-fair': { name: 'Puck Fair 2027', startDate: '2027-08-10', endDate: '2027-08-12', place: 'Killorglin town centre', locality: 'Killorglin', free: true, price: 0, tickets: 'https://puckfair.ie/information/', organizer: ['Puck Fair Committee', 'https://puckfair.ie'] },
  '/events/st-patricks-day': { name: "St Patrick's Day in Killarney 2027", startDate: '2027-03-17', endDate: '2027-03-17', place: 'Killarney town centre', locality: 'Killarney', free: true, price: 0, organizer: ['Killarney Chamber of Tourism & Commerce', 'https://killarneychamber.ie'] },
};

let changed = 0;
for (const p of pages) {
  const file = path.join(ROOT, p.slice(1) + '.html');
  let h = fs.readFileSync(file, 'utf8');
  const before = h;
  const [title, desc] = META[p];
  if (title.length > 60) console.warn(`! title ${title.length} chars: ${p}`);
  if (desc.length > 155) console.warn(`! description ${desc.length} chars: ${p}`);
  const url = SITE + p;

  h = h.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  h = h.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`);
  h = h.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`);

  // Social tags: drop old copies, then insert one clean set before og:image
  h = h.replace(/\n\s*<meta (property="og:(title|description|url|type)"|name="twitter:(title|description)") content="[^"]*">/g, '');
  const social = [`<meta property="og:type" content="article">`, `<meta property="og:url" content="${url}">`,
    `<meta property="og:title" content="${esc(title)}">`, `<meta property="og:description" content="${esc(desc)}">`,
    `<meta name="twitter:title" content="${esc(title)}">`, `<meta name="twitter:description" content="${esc(desc)}">`];
  h = h.replace(/(\n\s*)<meta property="og:image"/, (m, ws) => social.map(s => ws + s).join('') + m);

  // Structured data
  const checked = CHECKED[p];
  const name = ((h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || title).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim();
  const graph = [{
    '@type': 'WebPage', '@id': url, url, name: title, description: desc, inLanguage: 'en-IE', ...(checked && { dateModified: checked.date }),
    isPartOf: { '@type': 'WebSite', name: 'killarney.ai', url: SITE + '/' },
    author: { '@type': 'Person', name: 'Bart', url: SITE + '/about' },
  }];
  const hasOwnAttraction = /"@type":\s*"TouristAttraction"/.test(h.replace(/<script type="application\/ld\+json" data-auto="page">[\s\S]*?<\/script>/, ''));
  if (PLACES.includes(p) && !hasOwnAttraction) {
    const g = GEO[p];
    graph[0].mainEntity = { '@id': url + '#place' };
    graph.push({ '@type': 'TouristAttraction', '@id': url + '#place', name, description: desc, url,
      ...(g && { geo: { '@type': 'GeoCoordinates', latitude: g[0], longitude: g[1] } }),
      containedInPlace: { '@type': 'Place', name: 'Killarney, County Kerry, Ireland' } });
  }
  if (EVENTS[p]) {
    const e = EVENTS[p];
    graph[0].mainEntity = { '@id': url + '#event' };
    graph.push({ '@type': 'Event', '@id': url + '#event', name: e.name, description: desc, url,
      startDate: e.startDate, endDate: e.endDate, eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', isAccessibleForFree: e.free,
      location: { '@type': 'Place', name: e.place, address: { '@type': 'PostalAddress', addressLocality: e.locality, addressRegion: 'County Kerry', addressCountry: 'IE' } },
      ...(e.organizer && { organizer: { '@type': 'Organization', name: e.organizer[0], url: e.organizer[1] } }),
      offers: { '@type': 'Offer', price: e.price, priceCurrency: 'EUR', url: e.tickets || url },
      image: [(h.match(/property="og:image" content="([^"]+)"/) || [])[1]].filter(Boolean) });
  }
  const ld = `<script type="application/ld+json" data-auto="page">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>`;
  if (/<script type="application\/ld\+json" data-auto="page">[\s\S]*?<\/script>/.test(h)) h = h.replace(/<script type="application\/ld\+json" data-auto="page">[\s\S]*?<\/script>/, ld);
  else h = h.replace(/(\s*)<script type="application\/ld\+json" data-auto="breadcrumb">/, (m, ws) => ws + ld + m);

  // Byline on guide pages (they have an article body)
  if (h.includes('class="article-body"') && p !== '/privacy') {
    const [y, mo, d] = checked ? checked.date.split('-') : [];
    const stamp = checked ? ` · Checked on <time datetime="${checked.date}">${+d} ${MONTHS[+mo - 1]} ${y}</time>, by ${checked.how}` : '';
    const byline = `<div class="container"><p class="byline">By <a href="/about">Bart</a>, Killarney local${stamp}</p></div>`;
    if (h.includes('<p class="byline">')) h = h.replace(/<div class="container"><p class="byline">[\s\S]*?<\/p><\/div>/, byline);
    else h = h.replace(/(<div class="container">\s*<div class="breadcrumb">[\s\S]*?<\/div>\s*<\/div>)/, `$1\n  ${byline}`);
  }

  // Heading ids (existing ones are kept)
  h = h.replace(/<main id="main">[\s\S]*?<\/main>/, main => {
    const used = new Set([...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
    return main.replace(/<a\b[^>]*>[\s\S]*?<\/a>|<(h[2-4])((?:\s[^>]*)?)>([\s\S]*?)<\/\1>/g, (m, tag, attrs, text) => {
      if (!tag || /\sid="/.test(attrs)) return m;
      const base = text.replace(/<[^>]+>|&[#\w]+;/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      return `<${tag} id="${id}"${attrs}>${text}</${tag}>`;
    });
  });

  if (h !== before) { fs.writeFileSync(file, h); changed++; }
}

// Sitemap lastmod
const smFile = path.join(ROOT, 'sitemap.xml');
let sm = fs.readFileSync(smFile, 'utf8').replace(/\s*<lastmod>[^<]*<\/lastmod>/g, '');
sm = sm.replace(/(<loc>([^<]+)<\/loc>)/g, (m, loc, u) => {
  const p = u.replace(SITE, '').replace(/\/$/, '') || '/';
  return CHECKED[p] ? `${loc}<lastmod>${CHECKED[p].date}</lastmod>` : loc;
});
fs.writeFileSync(smFile, sm);
console.log(`SEO pass: ${changed} pages updated, sitemap lastmod set.`);

// CSS/JS links get a version, so visitors never keep old files after a release
const { versionAssets } = await import('./version-assets.mjs');
versionAssets();

// Search index: always built from the finished pages
const { writeIndex } = await import('./search-index.mjs');
writeIndex();
