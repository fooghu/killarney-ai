// node --test tools/search-test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSearch, resultsHtml } from '../js/search.js';
import { buildIndex, indexText } from './search-index.mjs';
import { assetVersion, htmlFiles } from './version-assets.mjs';

const live = {
  events: [{ name: 'Songs of Leonard Cohen', start: '2026-12-29', end: '2026-12-29', venue: 'Gleneagle', text: 'A tribute night', url: 'https://x.ie/a' }],
  news: [{ title: 'Design team appointed for injury unit', source: 'Killarney Advertiser', date: '2026-11-19T16:09:57.000Z', url: 'https://x.ie/b' }],
};
const search = createSearch(buildIndex(), live);
const top = q => search(q).groups[0]?.items[0]?.item;

test('data/search.json matches the pages (if not, run node tools/seo-pass.mjs)', () =>
  assert.equal(fs.readFileSync(new URL('../data/search.json', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), indexText().replace(/\r\n/g, '\n')));
test('finds places named only inside a guide, and links to that section', () => {
  assert.equal(top('garden restaurant muckross').u, '/eat-drink/top-5-coffee');
  assert.match(resultsHtml(search('Garden Restaurant Muckross')), /href="\/eat-drink\/top-5-coffee#garden-restaurant-muckross-house"/);
  assert.equal(top('airport').u, '/#plan');
});
test('listings hidden until checked are not in the search', () =>
  assert.doesNotMatch(indexText(), /hidden until checked|mocha|stonechat|smoke house/i));
test('the obvious guide comes first', () => {
  for (const [q, u] of [['pubs', '/eat-drink/top-10-bars'], ['kids', '/activities/family'], ['torc', '/discover/torc-waterfall'], ['muckross house', '/discover/muckross-gardens'],
    ['ross castle', '/heritage/ross-island'], ['restaurants in killarney', '/eat-drink/restaurants'], ['trad music tonight', '/eat-drink/live-music-pubs']]) assert.equal(top(q)?.u, u, q);
});
test('forgives typos and says so', () => {
  for (const [q, u, fixed] of [['carrantuohill', '/discover/macgillycuddys-reeks', 'carrauntoohil'], ['inisfallen', '/heritage/innisfallen-island', 'innisfallen'],
    ['resturant', '/eat-drink/restaurants', 'restaurant'], ['gap of dunlow', '/discover/gap-of-dunloe', 'gap of dunloe']]) {
    assert.equal(top(q)?.u, u, q);
    assert.equal(search(q).fixed, fixed);
  }
});
test('finds events and headlines, in their own groups', () => {
  assert.deepEqual(search('leonard cohen').groups.map(g => g.kind), ['events']);
  assert.deepEqual(search('injury unit').groups.map(g => g.kind), ['news']);
});
test('nonsense finds nothing; a half match is labelled as one', () => {
  assert.equal(search('zzqqx').count, 0);
  assert.equal(search('  ').count, 0);
  assert.equal(search('hype coffee').partial, true);
});
test('outside text and links are made safe', () => {
  const html = resultsHtml(createSearch([], { news: [{ title: '<img src=x> fair', source: '"', date: '2026-12-01', url: 'javascript:alert(1)' }] })('fair'));
  assert.ok(!/<img|javascript:/.test(html));
});
test('every page links to the current CSS and JS (if not, run node tools/seo-pass.mjs)', () => {
  const v = assetVersion();
  for (const f of htmlFiles()) for (const [link] of fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').matchAll(/(?:href|src)="\/(?:css|js)\/[^"]*"/g)) assert.ok(link.endsWith(`?v=${v}"`), `${f}: ${link}`);
});
