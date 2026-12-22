// Site search engine, loaded by site.js the first time someone uses search.
// createSearch(pages, live) returns search(query); resultsHtml(result) draws it.
// `pages` is data/search.json, `live` is /api/search. Tests: tools/search-test.mjs

const LIMITS = { guides: 6, events: 4, news: 3 };
const WEIGHT = { title: 12, extra: 8, heading: 6, text: 1 };
// Ignored unless nothing else was typed. "Killarney" is here because every page is about it.
const STOP = new Set('a an and at best by can do does for from how i in is it me my near of on or that the there to we what when where which with you your today tonight killarney'.split(' '));
const SAME = { kid: ['children', 'family'], children: ['kid', 'family'], pub: ['bar'], bar: ['pub'] };

const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`]/g, '');
// "pubs" → "pub", "berries" → "berry", "beaches" → "beach"
const stem = w => w.length < 4 || /ss$/.test(w) ? w : w.replace(/ies$/, 'y').replace(/(ch|sh|x|ss)es$/, '$1').replace(/s$/, '');
const tokens = s => (fold(s).match(/[a-z0-9]+/g) || []).map(stem);
// Spelling key: doubled letters and i/y don't count as mistakes
const key = w => w.replace(/y/g, 'i').replace(/(.)\1+/g, '$1');

// Edit distance (insert, delete, change, swap neighbours); stops early above `max`
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    before = prev; prev = row;
  }
  return prev[b.length];
}

export function createSearch(pages, live = {}) {
  // One document per guide, event and headline; each has fields of tokens
  const docs = [];
  const add = (kind, item, fields) => {
    const doc = { kind, item, fields: fields.map(([type, text, part]) => ({ w: WEIGHT[type], type, part, words: tokens(text), text: ` ${tokens(text).join(' ')} ` })) };
    doc.words = new Set(doc.fields.flatMap(f => f.words));
    docs.push(doc);
  };
  for (const p of pages) add('guides', p, [['title', p.t], ['extra', `${p.s} ${p.k}`], ...p.p.flatMap(([h, x], i) => [['heading', h, i], ['text', x, i]])]);
  for (const e of live.events || []) add('events', e, [['title', e.name], ['extra', e.venue || ''], ['text', e.text || '']]);
  for (const n of live.news || []) add('news', n, [['title', n.title], ['extra', n.source || '']]);

  const vocab = new Map(); // word → { n: documents that contain it, top: appears outside running text }
  for (const d of docs) for (const w of d.words) vocab.set(w, { n: (vocab.get(w)?.n || 0) + 1, top: vocab.get(w)?.top });
  for (const d of docs) for (const f of d.fields) if (f.type !== 'text') for (const w of f.words) vocab.get(w).top = true;

  // Which words of the site does a typed word stand for? → Map(word → how well it fits, 0–1)
  function expand(q) {
    const out = new Map();
    for (const [w, v] of vocab) {
      if (w === q) out.set(w, 1);
      else if (w.startsWith(q) && (q.length > 1 || v.top)) out.set(w, .7);
    }
    if (!out.size && q.length > 3) for (const [w, v] of vocab) if (v.top && w.includes(q)) out.set(w, .4); // inside a word
    for (const w of SAME[q] || []) if (vocab.has(w)) out.set(w, .5);
    if (out.size || q.length < 5 || /\d/.test(q)) return { words: out };
    const qk = key(q), max = qk.length >= 8 ? 2 : 1;
    let best = max + 1, fix = '';
    const near = [];
    for (const [w, v] of vocab) {
      if (w[0] !== q[0] || w.length < 4) continue;
      const wk = key(w);
      let d = distance(qk, wk, max);
      // Still typing a long word: compare with the start of it
      if (d > max && qk.length > 6 && wk.length > qk.length) d = distance(qk, wk.slice(0, qk.length), max);
      if (d > max) continue;
      near.push([w, d]);
      if (d < best || (d === best && v.n > vocab.get(fix).n)) { best = d; fix = w; }
    }
    for (const [w, d] of near) if (d === best) out.set(w, .6);
    return { words: out, fix };
  }

  return function search(query) {
    const raw = fold(query).match(/[a-z0-9]+/g) || [];
    const all = raw.map(stem);
    const useful = all.filter(w => !STOP.has(w));
    const typed = [...new Set(useful.length ? useful : all)];
    const terms = typed.map(w => {
      const { words, fix } = expand(w);
      return { words, fix, typed: w, rare: Math.log(1 + docs.length / (1 + Math.max(0, ...[...words.keys()].map(x => vocab.get(x).n)))) };
    });
    const phrase = terms.length > 1 ? ` ${terms.map(t => t.fix || t.typed).join(' ')} ` : '';

    const score = d => {
      let total = 0, hits = 0;
      const parts = new Map();
      for (const t of terms) {
        let best = 0, sum = 0;
        for (const f of d.fields) {
          let s = 0, n = 0;
          for (const w of f.words) { const fit = t.words.get(w); if (fit) { n++; s = Math.max(s, fit); } }
          if (!n) continue;
          s *= f.w * (1 + Math.min(n - 1, 3) * .15) * t.rare;
          best = Math.max(best, s); sum += s;
          if (f.part != null) {
            const p = parts.get(f.part) || { hits: new Set(), s: 0 };
            p.hits.add(t); p.s += s; parts.set(f.part, p);
          }
        }
        if (best) { hits++; total += best + (sum - best) * .1; }
      }
      if (phrase) for (const f of d.fields) if (f.text.includes(phrase)) {
        total += f.w * 2;
        if (f.part != null) parts.get(f.part).s += 50;
      }
      // The section that covers most of the words, then the strongest one
      const [part] = [...parts].sort((a, b) => b[1].hits.size - a[1].hits.size || b[1].s - a[1].s)[0] || [];
      const inTitle = terms.every(t => d.fields[0].words.some(w => t.words.has(w)));
      return { kind: d.kind, item: d.item, hits, score: total, part, inTitle };
    };
    const scored = terms.length ? docs.map(score).filter(r => r.hits) : [];
    const most = Math.max(0, ...scored.map(r => r.hits));
    const partial = scored.length > 0 && most < terms.length;
    const found = scored.filter(r => r.hits === most).sort((a, b) => b.score - a.score);
    const groups = Object.keys(LIMITS).map(kind => ({ kind, items: found.filter(r => r.kind === kind).slice(0, LIMITS[kind]) }))
      .filter(g => g.items.length).sort((a, b) => b.items[0].score - a.items[0].score);
    return {
      groups, partial, count: groups.reduce((n, g) => n + g.items.length, 0),
      fixed: terms.some(t => t.fix) ? raw.map(w => terms.find(t => t.typed === stem(w))?.fix || w).join(' ') : '',
      match: w => terms.some(t => t.words.has(stem(fold(w)))),
    };
  };
}

// ── Drawing the results ──
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WORD = /[\p{L}\p{N}\p{M}’']+/gu;
const mark = (s, match) => { let out = '', at = 0; for (const m of s.matchAll(WORD)) { out += esc(s.slice(at, m.index)) + (match(m[0]) ? `<mark>${esc(m[0])}</mark>` : esc(m[0])); at = m.index + m[0].length; } return out + esc(s.slice(at)); };

// About 130 characters around the place where most of the words are
function snippet(text, match, size = 130) {
  const hits = [...text.matchAll(WORD)].filter(m => match(m[0])).map(m => m.index);
  let best = 0, most = 0;
  for (const h of hits) { const n = hits.filter(x => x >= h && x < h + size - 40).length; if (n > most) { most = n; best = h; } }
  let from = best < 60 ? 0 : text.indexOf(' ', best - 40) + 1;
  let to = from + size >= text.length ? text.length : text.lastIndexOf(' ', from + size);
  if (to <= from) to = Math.min(text.length, from + size);
  return (from ? '…' : '') + mark(text.slice(from, to), match) + (to < text.length ? '…' : '');
}

const day = (s, o) => new Intl.DateTimeFormat('en-IE', { timeZone: 'Europe/Dublin', day: 'numeric', month: 'short', ...o }).format(new Date(s.length === 10 ? s + 'T12:00:00Z' : s));
const row = (href, title, side, below) => `<li><a href="${esc(href)}"${/^https?:/.test(href) ? ' rel="noopener"' : ''}><span class="top"><span>${title}</span><small>${esc(side)}</small></span>${below ? `<span class="snip">${below}</span>` : ''}</a></li>`;
const safe = u => /^(https?:\/\/|\/(?!\/))/.test(u || '') ? u : '/whats-on';

const ROWS = {
  guides({ item, part, inTitle }, match) {
    // A match inside the guide opens at that section
    const [heading, text, id] = inTitle || part == null ? item.p[0] : item.p[part];
    return row(id ? `${item.u}#${id}` : item.u, mark(item.t, match), item.s, (heading ? `${mark(heading, match)}: ` : '') + snippet(text, match));
  },
  events: ({ item: e }, match) => row(safe(e.url), mark(e.name, match), e.start === e.end ? day(e.start) : `${day(e.start)} – ${day(e.end)}`, mark(e.venue || '', match)),
  news: ({ item: n }, match) => row(safe(n.url), mark(n.title, match), day(n.date), mark(n.source || '', match)),
};
const NAMES = { guides: 'Guides', events: 'Events', news: 'News' };

export function resultsHtml(r) {
  const note = r.partial ? 'No exact match. The closest results are:' : r.fixed ? `Showing results for “${r.fixed}”` : '';
  return (note ? `<li class="note">${esc(note)}</li>` : '')
    + r.groups.map(g => `<li class="group">${NAMES[g.kind]}</li>` + g.items.map(i => ROWS[g.kind](i, r.match)).join('')).join('');
}
