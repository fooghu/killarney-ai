// Builds data/search.json, the text the site search looks through.
//   node tools/search-index.mjs     (tools/seo-pass.mjs also runs it at the end)
// Covers every page in tools/seo-meta.json. The short name and extra search words
// for a page come from tools/search-names.json; both are optional.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data/search.json');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SECTIONS = { discover: 'Discover', heritage: 'Heritage', activities: 'Things to do', 'eat-drink': 'Eat & Drink', events: 'Events', 'whats-on': 'Events', news: 'News', about: 'About' };
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', eacute: 'é', euro: '€' };

const plain = html => html
  .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, ' ')
  // Tag chips: some pages have one chip per letter, so join those back into words
  .replace(/<div class="tags">([\s\S]*?)<\/div>/g, (m, t) => {
    const chips = [...t.matchAll(/<span class="tag">([^<]*)<\/span>/g)].map(x => x[1]);
    return ' ' + chips.join(chips.every(c => c.length <= 1) ? '' : ' · ') + '. ';
  })
  .replace(/<p class="cat-label">[^<]*<\/p>/g, ' ')
  .replace(/<p class="label">([^<]*)<\/p>/g, ' · $1: ')
  .replace(/<li><strong>([^<]*[^<:.!?])<\/strong>\s*(?=[^\s<—–,.])/g, ' · $1: ').replace(/<li\b[^>]*>/g, ' · ')
  .replace(/\p{Extended_Pictographic}\uFE0F?/gu, ' · ')
  .replace(/<\/?(a|strong|em|b|i|span|time|small|abbr)\b[^>]*>/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e] ?? m)
  .replace(/\s+/g, ' ').replace(/([.:!?])? ·(?: ·)* /g, (m, end) => end ? end + ' ' : ' · ').replace(/^[ ·]+|[ ·]+$/g, '');

// "Getting here" and "Entry" from the bar under the homepage hero
function homePlan() {
  const bar = read('index.html').match(/<section class="plan" id="plan"[\s\S]*?<\/section>/)[0];
  const items = [...bar.matchAll(/<small>([^<]*)<\/small><strong>([^<]*)<\/strong><p>([^<]*)<\/p>/g)].map(m => `${plain(m[2])}. ${plain(m[3])}`);
  return { u: '/#plan', t: 'Getting here & plan your visit', s: 'Plan', k: 'airport train bus flights arrive transport entry cost', p: [['', items.join(' ')]] };
}

export function buildIndex() {
  const names = JSON.parse(read('tools/search-names.json'));
  const pages = Object.keys(JSON.parse(read('tools/seo-meta.json'))).filter(k => k.startsWith('/') && k !== '/');
  return [homePlan(), ...pages.map(u => {
    let main = (read(u.slice(1) + '.html').match(/<main id="main">([\s\S]*?)<\/main>/) || [])[1];
    if (!main) throw new Error(`${u}: no <main id="main">`);
    const h1 = plain((main.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '');
    const intro = plain((main.match(/<p class="hero-sub">([\s\S]*?)<\/p>/) || [])[1] || '');
    main = main
      .replace(/<section class="hero">[\s\S]*?<\/section>/, '')
      .replace(/<div class="breadcrumb">[\s\S]*?<\/div>/, '').replace(/<p class="byline">[\s\S]*?<\/p>/, '')
      .replace(/<!--live:(\w+)-->[\s\S]*?<!--\/live:\1-->/g, '').replace(/<p class="live-more">[\s\S]*?<\/p>/g, '')
      .replace(/<div class="pull-quote">[\s\S]*?<\/div>/g, '').replace(/<span class="tip-icon">[^<]*<\/span>/g, '')
      // Cards that lead to another guide: that guide is in the index itself
      .replace(/<a\b[^>]*class="(?:pillar|event)-card"[^>]*>[\s\S]*?<\/a>/g, '');
    // One part per heading, so a result can show and open the right section
    const parts = [['', intro]];
    const bits = main.split(/<h[2-4]([^>]*)>([\s\S]*?)<\/h[2-4]>/);
    if (plain(bits[0])) parts[0][1] = [intro, plain(bits[0])].filter(Boolean).join(' ');
    for (let i = 1; i < bits.length; i += 3) {
      const text = plain(bits[i + 2]), id = (bits[i].match(/\bid="([^"]+)"/) || [])[1];
      if (text) parts.push([plain(bits[i + 1]), text, id]);
    }
    const [t = h1, k = ''] = names[u] || [];
    return { u, t, s: SECTIONS[u.split('/')[1]] || 'Guide', k: h1 === t ? k : `${h1} ${k}`.trim(), p: parts };
  })];
}

export const indexText = () => '[\n' + buildIndex().map(p => JSON.stringify(p)).join(',\n') + '\n]\n';
export function writeIndex() {
  const text = indexText();
  fs.writeFileSync(OUT, text);
  console.log(`Search index: ${text.split('\n').length - 3} pages, ${Math.round(text.length / 1024)} KB.`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) writeIndex();
