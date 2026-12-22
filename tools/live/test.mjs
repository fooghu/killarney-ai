// node --test tools/live/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseRss, pickNews, pickPark, teaser, parseCsv, pickEvents } from './parse.mjs';
import { weekEvents, kerryWarnings, newsHtml, eventsHtml, warningsHtml, dublinDay, munsterText, kerryDays, forecastHtml, topicOf, parkHtml, seasonalHtml } from '../../functions/_lib/live.js';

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
  assert.deepEqual(Object.values(g).map(l => l.map(e => e.name)), [['now'], ['wk'], ['later'], ['far'], ['long']]);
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

test('teasers are one short line, without the repeated headline, label or credit', () => {
  const t = (title, d) => teaser(parseRss(`<rss><item><title>${title}</title><category><![CDATA[News]]></category><description><![CDATA[${d}]]></description></item></rss>`)[0]);
  assert.equal(t('Big day', 'Big day A lovely day was had by all in the town. More text here.'), 'A lovely day was had by all in the town.');
  assert.equal(t('Foley’s', 'Marie Meets Foley’s Words and photo by A Person'), '');
  assert.ok(t('X', 'word '.repeat(80)).length <= 141);
});
test('park notices last for months, but alerts only a week', () => {
  const p = (title, date) => ({ title, date, url: 'https://x.ie', hay: '' });
  assert.deepEqual(pickPark([p('Opening Times', '2026-10-01'), p('ORANGE FIRE DANGER NOTICE', '2026-12-01'), p('Storm closures', '2026-12-20'), p('Old', '2026-01-01')], now).map(x => [x.title, x.alert]), [['Opening Times', false], ['Storm closures', true]]);
});
test('forecast: only today\'s text, only Kerry, only days still to come', () => {
  const j = { forecasts: [{ regions: [{ region: 'Munster' }, { issued: '2026-12-22T13:30:00Z' }, { today: 'Rain' }, { tonight: '' }, { tomorrow: 'Dry' }] }] };
  assert.deepEqual(munsterText(j, '2026-12-22').parts, [['Today', 'Rain'], ['Tomorrow', 'Dry']]);
  assert.equal(munsterText(j, '2026-12-23'), null);
  assert.equal(munsterText({}, '2026-12-22'), null);
  const day = (d, t) => `<day><date>${d}T00:00:00</date><min_temp>5</min_temp><max_temp>${t}</max_temp><weather>light_rain</weather><wind_speed units="kmh"> 20 </wind_speed><wind_dir>W</wind_dir></day>`;
  const xml = `<county><name>CORK</name>${day('2026-12-22', 1)}</county><county><name>KERRY</name>${day('2026-12-21', 7)}${day('2026-12-22', 8)}</county>`;
  assert.deepEqual(kerryDays(xml, '2026-12-22').map(d => [d.day, d.max, d.wind]), [['2026-12-22', '8', '20']]);
  assert.equal(forecastHtml({ text: null, days: [] }), '');
});
test('news page parts: topics, park fallback, season picks for every month', () => {
  assert.equal(topicOf({ title: 'Cycling club wins' })[0], 'Sport');
  assert.equal(topicOf({ title: 'Something else' })[0], 'In town');
  assert.match(parkHtml({}), /No current notices/);
  const picks = JSON.parse(fs.readFileSync(new URL('../../data/seasonal.json', import.meta.url)));
  for (let m = 1; m <= 12; m++) assert.equal(seasonalHtml(picks, `2026-${String(m).padStart(2, '0')}-10`).match(/class="pick"/g).length, 3, `month ${m}`);
});
