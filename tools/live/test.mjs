// node --test tools/live/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseRss, pickNews, parseCsv, pickEvents } from './parse.mjs';
import { weekEvents, kerryWarnings, newsHtml, eventsHtml, warningsHtml, dublinDay } from '../../functions/_lib/live.js';

const config = JSON.parse(fs.readFileSync(new URL('../../data/live-config.json', import.meta.url)));
const now = new Date('2026-12-22T12:00:00Z');
const item = (t, d = 'Mon, 21 Dec 2026 10:00:00 +0000', desc = '') => `<item><title><![CDATA[${t}]]></title><link>https://x.ie/${encodeURIComponent(t)}</link><pubDate>${d}</pubDate><description>${desc}</description></item>`;
const news = (...items) => pickNews(parseRss(`<rss>${items.join('')}</rss>`), { name: 'S', mustMention: true }, config, now).map(n => n.title);

test('news keeps local stories, drops sensitive, old, future and off-topic ones', () => {
  assert.deepEqual(news(item('Killarney lights &#8216;best yet&#8217;'), item('Killarney man jailed'), item('Killarney match', undefined, 'He died later'),
    item('Killarney old', 'Mon, 01 Jun 2026 10:00:00 +0000'), item('Killarney future', 'Mon, 28 Dec 2026 10:00:00 +0000'), item('Tralee fair'), item('Killarney latest updates')),
  ['Killarney lights ‘best yet’', 'Killarney latest updates']);
});
test('a web page instead of a feed is an error, not an empty list', () => assert.throws(() => parseRss('<html>blocked</html>')));

const HEAD = 'Name,Event Type,Description,Contact URL,Booking URL,Venue Name,Address,County,Latitude,Longitude,Is Free To Visit,Start Date,End Date,Start Time,Recurring Dates\r\n';
test('events: quotes, distance, past events and unsafe links', () => {
  const e = pickEvents(parseCsv('\uFEFF' + HEAD
    + '"Gig, ""Live""",x,"Line 1\nLine 2",javascript:alert(1),https://b.ie/,Arena,Muckross Road,Kerry,52.04,-9.50,true,27/12/2026,27/12/2026,20:00:00,\r\n'
    + 'Far,x,,,,Dublin,Dublin,Dublin,53.3,-6.2,false,27/12/2026,27/12/2026,,\r\nPast,x,,,,A,Killarney,Kerry,52.05,-9.5,false,01/12/2026,02/12/2026,,\r\nTralee,x,,,,T,Tralee,Kerry,52.27,-9.70,false,28/12/2026,,,\r\n'), '2026-12-22');
  assert.deepEqual(e.map(x => [x.name, x.nearby, x.url, x.time, x.free]), [['Gig, "Live"', false, 'https://b.ie/', '20:00', true], ['Tralee', true, '', '', false]]);
});
test('repeating events: back-to-back days join, other dates are listed once', () => {
  const row = d => `Panto,x,,,,Hall,Killarney,Kerry,52.05,-9.5,No,${d},${d},,Yes\r\n`;
  const e = pickEvents(parseCsv(HEAD + ['29/12/2026', '27/12/2026', '28/12/2026', '02/01/2027'].map(row).join('')), '2026-12-22');
  assert.deepEqual(e.map(x => [x.start, x.end]), [['2026-12-27', '2026-12-29'], ['2027-01-02', '2027-01-02']]);
  const g = weekEvents(e, '2026-12-22');
  assert.deepEqual([g.week[0].also, g.later], [['2027-01-02'], []]);
});
test('changed columns or date format are errors', () => {
  assert.throws(() => pickEvents(parseCsv('a,b\n1,2\n'), '2026-12-22'));
  assert.throws(() => pickEvents(parseCsv('Name,Start Date\nA,27 Dec\n'), '2026-12-22'));
});

const ev = (name, start, end = start) => ({ name, start, end });
test('events are grouped by day and past ones drop off', () => {
  const g = weekEvents([ev('past', '2026-12-21'), ev('now', '2026-12-20', '2026-12-22'), ev('wk', '2026-12-28'), ev('later', '2026-12-29'), ev('long', '2026-11-01', '2027-02-01'), ev('far', '2027-08-10')], '2026-12-22');
  assert.deepEqual(Object.values(g).map(l => l.map(e => e.name)), [['now'], ['wk'], ['later'], ['long']]);
});
test('days follow Irish time', () => assert.equal(dublinDay(new Date('2026-07-01T23:30:00Z')), '2026-07-02'));

test('warnings: Kerry only, expired removed, failure is never "no warnings"', () => {
  const w = { level: 'Orange', headline: 'Wind', description: 'x', expiry: '2026-12-23T00:00:00+00:00', regions: ['EI11'] };
  assert.equal(kerryWarnings([w, { ...w, regions: ['EI04'] }, { ...w, expiry: '2026-12-22T01:00:00+00:00' }], now).length, 1);
  assert.match(warningsHtml(null), /couldn't check/);
  assert.match(warningsHtml([]), /No weather warnings/);
});
test('text from outside is escaped', () => {
  const bad = '<img src=x onerror=1>';
  const html = newsHtml({ news: [{ title: bad, url: 'https://x.ie/"><b>', source: bad, date: now.toISOString() }, { title: 'js', url: 'javascript:1', source: '', date: now.toISOString() }] })
    + eventsHtml({ events: [{ ...ev(bad, '2026-12-22'), venue: bad, text: bad, time: bad, url: 'javascript:1' }] }, '2026-12-22') + warningsHtml([{ level: bad, headline: bad, description: bad }]);
  assert.ok(!html.includes('<img') && !html.includes('x.ie/"') && !html.includes('javascript:'));
});
