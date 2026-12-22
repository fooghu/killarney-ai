// Applies the v2 design to every guide page, using the homepage as the source
// of the shared header, menus, search and footer. Safe to re-run: pages that
// are already converted are refreshed in place.
//   node tools/redesign.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SITE = 'https://www.killarney.ai';
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ── Shared chrome, cut from the homepage ──
const home = read('index.html');
const cut = (re, what) => { const m = home.match(re); if (!m) throw new Error('homepage is missing ' + what); return m[0]; };
const SPRITE = cut(/<svg width="0" height="0"[\s\S]*?<\/svg>/, 'icon sprite');
const HEADER = cut(/<header class="nav">[\s\S]*?<\/header>/, 'header');
const SHEET = cut(/<!-- Mobile menu -->[\s\S]*?(?=\n<main id="main">)/, 'mobile menu + search');
const FOOTER = cut(/<!-- ═══ FOOTER ═══ -->\s*<footer class="foot">[\s\S]*?<\/footer>/, 'footer');
const HEAD_LINKS = `  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <meta name="theme-color" content="#13201a">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..600&family=Inter:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="/css/site.css">
  <link rel="stylesheet" href="/css/pages.css">`;

// Which part of the 3D map each guide belongs to (homepage deep links #map-*)
const MAP_AREA = {
  'discover/gap-of-dunloe': 'gap', 'discover/black-valley': 'gap', 'discover/purple-mountain': 'gap', 'discover/macgillycuddys-reeks': 'gap',
  'discover/three-lakes': 'lakes', 'heritage/ross-island': 'lakes', 'heritage/innisfallen-island': 'lakes', 'heritage/aghadoe': 'lakes',
  'activities/watersports': 'lakes', 'activities/fishing': 'lakes', 'activities/golf': 'lakes',
  'discover/torc-waterfall': 'muckross', 'discover/muckross-gardens': 'muckross', 'discover/reenadinna-yew-wood': 'muckross',
  'heritage/muckross-abbey': 'muckross', 'discover/national-park': 'muckross',
  'eat-drink': 'town', 'eat-drink/restaurants': 'town', 'eat-drink/top-10-bars': 'town', 'eat-drink/top-5-coffee': 'town',
  'eat-drink/live-music-pubs': 'town', 'eat-drink/town-laneways': 'town', 'activities/jaunting-car': 'town',
  'events/christmas-killarney': 'town', 'events/st-patricks-day': 'town',
};

const pages = [];
(function walk(dir) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) { if (!/^(\.git|css|js|tools|seo|functions|data|node_modules)$/.test(e.name)) walk(rel); }
    else if (e.name.endsWith('.html') && !['index.html', 'homepage.html', '404.html'].includes(rel)) pages.push(rel);
  }
})('');

const exists = new Set(pages.map(p => '/' + p.replace(/\.html$/, '')).concat(['/']));
const report = { converted: [], missing: new Map(), warn: [] };

function cleanUrl(val, dir) {
  if (/^(https?:|mailto:|tel:|#|data:|javascript:)/.test(val) || val === '') return val;
  const [p, hash = ''] = val.split('#');
  let abs = p.startsWith('/') ? p : path.posix.join('/', dir, p);
  abs = abs.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  if (abs !== '/' && abs.endsWith('/')) abs = abs.slice(0, -1);
  return abs + (hash ? '#' + hash : '');
}

for (const file of pages) {
  let h = read(file);
  const dir = path.posix.dirname(file) === '.' ? '' : path.posix.dirname(file);
  const slug = file.replace(/\.html$/, '');
  const section = slug.split('/')[0];
  const warn = m => report.warn.push(`${file}: ${m}`);
  const already = h.includes('/css/pages.css');

  // ── head ──
  h = h.replace(/<html lang="en" data-theme="light">/, '<html lang="en">');
  h = h.replace(/\s*<link rel="preconnect" href="https:\/\/fonts\.(googleapis|gstatic)\.com"[^>]*>/g, '');
  h = h.replace(/\s*<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '');
  h = h.replace(/\s*<link rel="stylesheet" href="[./]*shared\.css">/g, '');
  h = h.replace(/\s*<link rel="stylesheet" href="\/css\/(site|pages)\.css(\?v=\w+)?">/g, '');
  h = h.replace(/\s*<link rel="icon" href="\/favicon\.svg"[^>]*>/g, '').replace(/\s*<meta name="theme-color"[^>]*>/g, '');
  h = h.replace(/\s*<script type="application\/ld\+json" data-auto="breadcrumb">[\s\S]*?<\/script>/g, '');
  h = h.replace(/'Playfair Display'(\s*,\s*(Georgia\s*,\s*)?serif)?/g, 'var(--display)');
  h = h.replace(/'Source Sans 3'(\s*,\s*(system-ui\s*,\s*)?sans-serif)?/g, 'var(--text)');

  const heroImg = (h.match(/<img class="hero-img" src="([^"]+)"/) || [])[1];
  const extraHead = [HEAD_LINKS];
  if (!/property="og:image"/.test(h)) {
    const img = heroImg ? SITE + cleanUrl(heroImg, dir) : SITE + '/img-sunset.jpg';
    extraHead.push(`  <meta property="og:image" content="${img}">`);
  }
  if (!/name="twitter:card"/.test(h)) extraHead.push(`  <meta name="twitter:card" content="summary_large_image">`);
  if (!/property="og:site_name"/.test(h)) extraHead.push(`  <meta property="og:site_name" content="killarney.ai">`);

  // Breadcrumb structured data from the visible breadcrumb
  const bc = h.match(/<div class="breadcrumb"[^>]*>([\s\S]*?)<\/div>/);
  if (bc) {
    const items = [...bc[1].matchAll(/<a href="([^"]+)">([^<]+)<\/a>|<span>([^<]+)<\/span>/g)]
      .map(m => m[1] ? { name: m[2], url: SITE + cleanUrl(m[1], dir) } : { name: m[3], url: SITE + '/' + slug });
    if (items.length > 1) {
      const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name.replace(/&amp;/g, '&').trim(), item: it.url.replace(/\/$/, '') || SITE })) };
      extraHead.push(`  <script type="application/ld+json" data-auto="breadcrumb">${JSON.stringify(ld)}</script>`);
    }
  } else warn('no breadcrumb');
  h = h.replace(/\n?<\/head>/, '\n' + extraHead.join('\n') + '\n</head>');

  // ── body chrome ──
  const hasHero = /<section class="hero"/.test(h);
  h = h.replace(/<body[^>]*>/, `<body class="page${hasHero ? ' has-hero' : ''}">`);
  const header = HEADER.replace(`<a href="/${section}">`, `<a href="/${section}" aria-current="page">`);
  const chrome = `<a class="skip" href="#main">Skip to content</a>\n\n${SPRITE}\n\n<!-- ═══ NAV ═══ -->\n${header}\n\n${SHEET}\n\n<main id="main">`;
  if (already) {
    h = h.replace(/<a class="skip"[\s\S]*?<main id="main">/, chrome);
  } else {
    const nav = /\s*<nav class="site-nav"[\s\S]*?<\/nav>\s*<div class="mobile-menu"[\s\S]*?<\/div>/;
    if (!nav.test(h)) { warn('old nav not found, skipped'); continue; }
    h = h.replace(nav, '\n' + chrome);
  }
  if (already) h = h.replace(/<!-- ═══ FOOTER ═══ -->\s*<footer class="foot">[\s\S]*?<\/footer>/, FOOTER);
  else {
    const foot = /\s*<footer class="site-footer"[\s\S]*?<\/footer>/;
    if (!foot.test(h)) { warn('old footer not found'); continue; }
    h = h.replace(foot, '\n\n</main>\n\n' + FOOTER);
  }
  h = h.replace(/\s*<script>\s*const html\s*=\s*document\.documentElement[\s\S]*?<\/script>/, '');
  if (/themeToggle/.test(h)) warn('old theme script still present');
  if (!h.includes('/js/site.js')) h = h.replace(/\n?<\/body>/, '\n<script src="/js/site.js" defer></script>\n</body>');

  // "View on the 3D map" button in the hero
  h = h.replace(/\s*<div class="hero-actions">[\s\S]*?<\/div>/, '');
  if (MAP_AREA[slug] && hasHero) {
    const btn = `\n      <div class="hero-actions"><a href="/#map-${MAP_AREA[slug]}"><svg viewBox="0 0 24 24"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>See it on the 3D map</a></div>`;
    if (/<p class="hero-sub">[\s\S]*?<\/p>/.test(h)) h = h.replace(/(<p class="hero-sub">[\s\S]*?<\/p>)/, `$1${btn}`);
    else warn('no hero-sub for map button');
  }

  // ── links & images: clean, absolute URLs ──
  h = h.replace(/(\s(?:href|src))="([^"]*)"/g, (m, attr, val) => {
    if (/^(https?:|mailto:|tel:|#|data:)/.test(val)) return m;
    const u = cleanUrl(val, dir);
    if (attr.trim() === 'href' && !/\.(css|svg|jpg|png|xml|txt|js)(#|$)/.test(u)) {
      const target = u.split('#')[0];
      if (target && !exists.has(target)) report.missing.set(target, (report.missing.get(target) || []).concat(file));
    }
    return `${attr}="${u}"`;
  });

  fs.writeFileSync(path.join(ROOT, file), h);
  report.converted.push(file);
}

console.log(`Converted ${report.converted.length} pages.`);
if (report.warn.length) console.log('\nWarnings:\n  ' + report.warn.join('\n  '));
if (report.missing.size) {
  console.log('\nLinks to pages that do not exist:');
  for (const [u, f] of report.missing) console.log(`  ${u}  ← ${[...new Set(f)].join(', ')}`);
}
