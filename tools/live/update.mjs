// Collects news headlines and event listings into one JSON file.
//   node tools/live/update.mjs <output.json> [previous.json]
// Run by .github/workflows/live-data.yml. If a source fails, its previous data is kept.
import fs from 'node:fs';
import { parseRss, pickNews, pickPark, parseCsv, pickEvents } from './parse.mjs';

const EVENTS_CSV = 'https://failteireland.azure-api.net/opendata-api/v2/events/csv';
const EVENTS_EVERY_HOURS = 20; // the publisher updates daily and limits free use
const [out, prevFile] = process.argv.slice(2);
if (!out) { console.error('Usage: node tools/live/update.mjs <output.json> [previous.json]'); process.exit(2); }
const config = JSON.parse(fs.readFileSync(new URL('../../data/live-config.json', import.meta.url)));
const prev = prevFile && fs.existsSync(prevFile) ? JSON.parse(fs.readFileSync(prevFile, 'utf8')) : {};
const now = new Date();

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'killarney.ai-updater (+https://www.killarney.ai/news)' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

let failed = 0, tried = 0;
const attempt = async (name, fn, fallback) => {
  tried++;
  try { const v = await fn(); console.log(`ok   ${name}: ${v.length} kept`); return v; }
  catch (e) { failed++; console.log(`::warning::${name} failed, keeping previous data: ${e.message}`); return fallback(); }
};

const news = [];
for (const s of config.sources) {
  for (const [n, feed] of s.feeds.entries()) {
    news.push(...await attempt(`${s.name} ${n + 1}`, async () => pickNews(parseRss(await get(feed)), s, config, now),
      () => (prev.news || []).filter(x => x.source === s.name && !config.hiddenLinks.includes(x.url) && Date.parse(x.date) >= now - config.maxAgeDays * 864e5)));
  }
}
const park = await attempt('Killarney National Park', async () => pickPark(parseRss(await get(config.parkFeed)), now), () => prev.park || []);

let { events = [], eventsUpdated = '' } = prev;
if (!(now - Date.parse(eventsUpdated) < EVENTS_EVERY_HOURS * 36e5)) {
  events = await attempt('Fáilte Ireland events', async () => {
    const list = pickEvents(parseCsv(await get(EVENTS_CSV)), now.toISOString().slice(0, 10));
    eventsUpdated = now.toISOString();
    return list;
  }, () => events);
}

const unique = [...new Map(news.map(n => [n.title, n])).values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, config.maxItems);
fs.writeFileSync(out, JSON.stringify({ updated: failed === tried ? prev.updated || '' : now.toISOString(), eventsUpdated, news: unique, park, events }, null, 1) + '\n');
if (failed === tried) { console.error('Every source failed.'); process.exit(1); }
