// SEO audit of the live site: crawls every sitemap URL and checks on-page,
// technical and internal-linking basics. Writes seo/audit-<date>.json + .tsv.
//   node seo/audit.mjs [baseUrl]
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.argv[2] || 'https://www.killarney.ai').replace(/\/$/, '');
const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const today = new Date().toISOString().slice(0, 10);
const strip = s => s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const attr = (tag, a) => (tag.match(new RegExp(`\\s${a}="([^"]*)"`, 'i')) || [])[1];
const decode = s => (s || '').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"');

async function get(url, opts = {}) {
  const t = performance.now();
  const r = await fetch(url, { redirect: 'manual', ...opts });
  const body = opts.method === 'HEAD' ? '' : await r.text();
  return { status: r.status, location: r.headers.get('location'), type: r.headers.get('content-type'), body, ms: Math.round(performance.now() - t), headers: r.headers };
}

const sitemap = (await get(BASE + '/sitemap.xml')).body;
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
const hasLastmod = /<lastmod>/.test(sitemap);

const pages = [];
for (const url of urls) {
  const r = await get(url.replace('https://www.killarney.ai', BASE));
  const h = r.body;
  const main = (h.match(/<main[\s\S]*?<\/main>/i) || [h])[0];
  const article = main.replace(/<header[\s\S]*?<\/header>/gi, '').replace(/<div class="sheet"[\s\S]*?<\/form>\s*<\/div>/i, '');
  const imgs = [...main.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]);
  const links = [...main.matchAll(/<a\b[^>]*href="([^"]+)"/gi)].map(m => m[1]).filter(u => u.startsWith('/') && !u.startsWith('//')).map(u => u.split('#')[0] || '/');
  const ld = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m => {
    try { const j = JSON.parse(m[1]); const g = j['@graph'] || [j]; return g.map(x => x['@type']); } catch { return ['INVALID-JSON']; }
  });
  pages.push({
    url, path: new URL(url).pathname.replace(/\/$/, '') || '/',
    status: r.status, ms: r.ms, kb: Math.round(h.length / 1024),
    title: decode((h.match(/<title>([^<]*)<\/title>/i) || [])[1]),
    desc: decode((h.match(/<meta name="description" content="([^"]*)"/i) || [])[1]),
    h1: [...h.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => strip(m[1])),
    h2: (h.match(/<h2\b/gi) || []).length,
    canonical: (h.match(/<link rel="canonical" href="([^"]*)"/i) || [])[1],
    ogImage: (h.match(/property="og:image" content="([^"]*)"/i) || [])[1],
    ogTitle: !!/property="og:title"/.test(h),
    robots: (h.match(/<meta name="robots" content="([^"]*)"/i) || [])[1] || '',
    ld,
    words: strip(article).split(' ').length,
    imgs: imgs.length,
    imgsNoAlt: imgs.filter(t => attr(t, 'alt') === undefined).length,
    imgsEmptyAlt: imgs.filter(t => attr(t, 'alt') === '').length,
    imgsNoLazy: imgs.slice(1).filter(t => !/loading="lazy"/.test(t)).length,
    imgSrcs: [...new Set(imgs.map(t => attr(t, 'src')))],
    outLinks: [...new Set(links)],
  });
  process.stdout.write('.');
}
console.log();

// Internal inlinks (from page bodies, not menus/footer), using the crawl itself
const inlinks = Object.fromEntries(pages.map(p => [p.path, 0]));
for (const p of pages) for (const l of p.outLinks) if (l in inlinks && l !== p.path) inlinks[l]++;
for (const p of pages) p.inlinks = inlinks[p.path];

// Duplicates
const dup = key => { const m = {}; pages.forEach(p => (m[p[key]] ||= []).push(p.path)); return Object.entries(m).filter(([k, v]) => k && v.length > 1); };

// Technical checks
const tech = {};
const chk = async (name, url, opts) => { try { const r = await get(url, opts); tech[name] = `${r.status}${r.location ? ' → ' + r.location : ''}`; return r; } catch (e) { tech[name] = 'ERR ' + e.message; } };
await chk('http://www', 'http://www.killarney.ai/');
await chk('https://apex', 'https://killarney.ai/');
await chk('http://apex', 'http://killarney.ai/');
await chk('unknown URL', BASE + '/no-such-page-xyz');
await chk('/homepage', BASE + '/homepage');
await chk('.html form', BASE + '/discover/torc-waterfall.html');
await chk('trailing slash', BASE + '/discover/');
const robots = await get(BASE + '/robots.txt'); tech['robots.txt'] = robots.body.trim().replace(/\n/g, ' | ');
const home = await get(BASE + '/');
tech['cache-control (html)'] = home.headers.get('cache-control');
tech['content-encoding'] = (await fetch(BASE + '/', { headers: { 'accept-encoding': 'br, gzip' } })).headers.get('content-encoding');

// Asset weight (home page critical path)
const assets = {};
for (const a of ['/css/site.css', '/css/pages.css', '/js/site.js', '/js/terrain.js', '/img-sunset.jpg', '/img-park.jpg', '/img-forest.jpg', '/img-ross-island.jpg', '/img-heritage.jpg', '/img-eat-drink.jpg', '/img-events.jpg', '/img-town.jpg', '/killarney-bg.jpg']) {
  const r = await fetch(BASE + a); const b = await r.arrayBuffer();
  assets[a] = { status: r.status, kb: Math.round(b.byteLength / 1024), cache: r.headers.get('cache-control') };
}

const out = { base: BASE, date: today, hasLastmod, sitemapUrls: urls.length, pages, dupTitles: dup('title'), dupDescs: dup('desc'), tech, assets };
fs.writeFileSync(path.join(HERE, `audit-${today}.json`), JSON.stringify(out, null, 2));
const cols = ['path', 'status', 'ms', 'kb', 'title', 'desc', 'h1', 'h2', 'canonical', 'ogImage', 'ld', 'words', 'imgs', 'imgsNoAlt', 'inlinks'];
fs.writeFileSync(path.join(HERE, `audit-${today}.tsv`), [cols.join('\t'), ...pages.map(p => cols.map(c => Array.isArray(p[c]) ? p[c].join(' | ') : p[c]).join('\t'))].join('\n'));
console.log(`Crawled ${pages.length} pages → seo/audit-${today}.json`);
