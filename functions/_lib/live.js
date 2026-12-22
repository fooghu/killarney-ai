// Shared by /news, /events and /api/live: loads the live data and turns it into HTML.
const DATA_URL = 'https://raw.githubusercontent.com/fooghu/killarney-ai/live-data/live.json';
const WARNINGS_URL = 'https://www.met.ie/Open_Data/json/warning_IRELAND.json';
const KERRY = 'EI11';
const LONG_RUN_DAYS = 21;

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const safeUrl = u => /^(https?:\/\/|\/(?!\/))/.test(u || '') ? u : '';
const addDays = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const span = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const dublinDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin' }).format(d);
const fmt = (d, o) => new Intl.DateTimeFormat('en-IE', { timeZone: 'Europe/Dublin', ...o }).format(typeof d === 'string' && d.length === 10 ? new Date(d + 'T12:00:00Z') : new Date(d));
const dayName = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' });
const stamp = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

async function asset(env, request, path) {
  const r = await env.ASSETS.fetch(new URL(path, request.url));
  return r.ok ? r.json() : null;
}

export async function loadLive(env, request) {
  let live = null;
  try {
    const r = await fetch(DATA_URL, { cf: { cacheTtl: 600, cacheEverything: true }, signal: AbortSignal.timeout(5000) });
    if (r.ok) live = await r.json();
  } catch { /* fall back to the copy shipped with the site */ }
  if (live && !live.park) live = null; // written by an older version of the collector
  live ||= await asset(env, request, '/data/live.json').catch(() => null) || {};
  const festivals = await asset(env, request, '/data/festivals.json').catch(() => null) || [];
  return { updated: live.updated || '', eventsUpdated: live.eventsUpdated || '', news: live.news || [], park: live.park || [], events: [...festivals, ...(live.events || [])] };
}

// Returns null when Met Éireann can't be reached, so we never claim "no warnings" by mistake.
export async function loadWarnings(now = new Date()) {
  try {
    const r = await fetch(WARNINGS_URL, { cf: { cacheTtl: 300, cacheEverything: true }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    return kerryWarnings(await r.json(), now);
  } catch { return null; }
}
export function kerryWarnings(list, now) {
  if (!Array.isArray(list)) return null;
  return list.filter(w => (w.regions || []).includes(KERRY) && !(Date.parse(w.expiry) <= +now))
    .map(w => ({ level: String(w.level || ''), headline: String(w.headline || ''), description: String(w.description || ''), onset: w.onset, expiry: w.expiry }));
}

// Events that aren't over, soonest first. One with several dates is listed once, at its next date, with the others in `also`.
export function upcomingEvents(events, today = dublinDay()) {
  const live = [];
  for (const e of events.filter(e => e.end >= today).sort((a, b) => a.start.localeCompare(b.start))) {
    const first = live.find(x => x.name === e.name && x.venue === e.venue);
    if (first) first.also.push(e.start); else live.push({ ...e, also: [] });
  }
  return live;
}

export function weekEvents(events, today = dublinDay()) {
  const week = addDays(today, 6), month = addDays(today, 34);
  const live = upcomingEvents(events, today);
  const long = e => span(e.start, e.end) > LONG_RUN_DAYS;
  return {
    today: live.filter(e => !long(e) && e.start <= today),
    week: live.filter(e => !long(e) && e.start > today && e.start <= week),
    later: live.filter(e => !long(e) && e.start > week && e.start <= month),
    beyond: live.filter(e => e.start > (long(e) ? week : month)),
    ongoing: live.filter(e => long(e) && e.start <= week),
  };
}

export const warningsHtml = (w, quiet = false) => {
  const link = '<a href="https://www.met.ie/warnings" rel="noopener">Met Éireann</a>';
  if (!w) return `<p class="live-note">We couldn't check weather warnings just now. See ${link}.</p>`;
  if (!w.length) return quiet ? '' : `<p class="live-note ok">No weather warnings for Kerry right now. Source: ${link}.</p>`;
  return w.map(x => `<div class="warn warn-${/^(yellow|orange|red)$/i.test(x.level) ? x.level.toLowerCase() : 'yellow'}" role="status"><strong>${esc(x.headline)}</strong><p>${esc(x.description)}</p>${Date.parse(x.onset) && Date.parse(x.expiry) ? `<small>Valid ${stamp(x.onset)} to ${stamp(x.expiry)} · Source: ${link}</small>` : `<small>Source: ${link}</small>`}</div>`).join('');
};

const eventHtml = e => {
  const url = safeUrl(e.url), out = url.startsWith('http');
  const when = e.start === e.end ? dayName(e.start) : `${dayName(e.start)} – ${dayName(e.end)}`;
  const tags = [e.nearby && 'Nearby', e.free && 'Free'].filter(Boolean).map(t => `<span class="live-tag">${t}</span>`).join('');
  const inner = `<span class="live-date"><b>${fmt(e.start, { day: 'numeric' })}</b>${fmt(e.start, { month: 'short' })}</span><span class="live-body"><strong>${esc(e.name)}</strong><small>${when}${e.time ? ` · ${esc(e.time)}` : ''}${e.also?.length ? `, also ${e.also.slice(0, 3).map(dayName).join(', ')}${e.also.length > 3 ? ' and later' : ''}` : ''}${e.venue ? ` · ${esc(e.venue)}` : ''}${tags}</small>${e.text ? `<span class="live-text">${esc(e.text)}</span>` : ''}</span>`;
  return `<li>${url ? `<a class="live-item" href="${esc(url)}"${out ? ' rel="noopener"' : ''}>${inner}</a>` : `<div class="live-item">${inner}</div>`}</li>`;
};
const group = (title, list, empty) => list.length || empty ? `<h2 class="live-h">${title}</h2>${list.length ? `<ul class="live-list">${list.map(eventHtml).join('')}</ul>` : `<p class="live-note">${empty}</p>`}` : '';

// Everything after the next five weeks, folded away by month
const monthsHtml = list => {
  const months = list.reduce((m, e) => m.set(e.start.slice(0, 7), [...(m.get(e.start.slice(0, 7)) || []), e]), new Map());
  return [...months].map(([m, l]) => `<details class="more"><summary>${fmt(m + '-15', { month: 'long', year: 'numeric' })} (${l.length})</summary><ul class="live-list">${l.map(eventHtml).join('')}</ul></details>`).join('');
};

export function eventsHtml(live, today = dublinDay()) {
  const g = weekEvents(live.events, today);
  return group(`Today, ${fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}`, g.today, 'Nothing listed for today.')
    + group('In the next 7 days', g.week, 'Nothing else listed for the coming week yet.')
    + group('Running now for longer', g.ongoing) + group('Coming up', g.later)
    + (g.beyond.length ? `<h2 class="live-h">Later dates</h2>${monthsHtml(g.beyond)}` : '')
    + `<p class="live-src">Listings: <a href="https://data.gov.ie/dataset/events" rel="noopener">Fáilte Ireland open data</a> (<a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>, descriptions shortened), plus festivals from our own guides.${live.eventsUpdated ? ` Last updated ${stamp(live.eventsUpdated)}.` : ''} Times can change, so check with the venue before you travel.</p>`;
}

// ── Weather forecast (Met Éireann open data) ──
const FORECAST_URL = 'https://www.met.ie/Open_Data/json/Munster.json';
const COUNTY_URL = 'https://www.met.ie/Open_Data/xml/county_forecast.xml';
const get = async (url, ttl) => {
  const r = await fetch(url, { cf: { cacheTtl: ttl, cacheEverything: true }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
};

export function munsterText(json, today) {
  const f = Object.assign({}, ...(json?.forecasts?.[0]?.regions || []));
  if (!f.issued || dublinDay(new Date(f.issued)) !== today) return null;
  const parts = [['Today', f.today], ['Tonight', f.tonight], ['Tomorrow', f.tomorrow], ['Outlook', f.outlook]].filter(([, t]) => t && t.trim());
  return parts.length ? { issued: f.issued, parts } : null;
}
export function kerryDays(xml, today) {
  const county = xml.split('<county>').find(c => /<name>\s*KERRY\s*<\/name>/.test(c)) || '';
  return county.split('<day>').slice(1).map(d => {
    const v = t => ((d.match(new RegExp(`<${t}[^>]*>([^<]*)<`)) || [])[1] || '').trim();
    return { day: v('date').slice(0, 10), min: v('min_temp'), max: v('max_temp'), weather: v('weather').replace(/\.png$/, ''), wind: v('wind_speed'), dir: v('wind_dir') };
  }).filter(d => /^\d{4}-/.test(d.day) && d.day >= today && d.max !== '').slice(0, 4);
}
export async function loadForecast(today = dublinDay()) {
  const [text, days] = await Promise.all([
    get(FORECAST_URL, 1200).then(t => munsterText(JSON.parse(t), today)).catch(() => null),
    get(COUNTY_URL, 1200).then(t => kerryDays(t, today)).catch(() => []),
  ]);
  return { text, days };
}

const skyIcon = w => /rain|drizzle|shower|thunder|snow|sleet|hail/.test(w) ? 'rain' : /^(clear|sun)|scattered/.test(w) ? 'sun' : 'cloud';
const skyName = w => ({ clear_weather_sun: 'Sunny', greycloud: 'Cloudy', sun_with_light_cloud: 'Sunny spells', sun_with_grey_cloud: 'Some sun', scattered_clouds: 'Scattered cloud', medium_rain: 'Rain', medium_rain_showers: 'Showers', light_rain_showers: 'Light showers' }[w]
  || w.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()));

export function forecastHtml({ text, days }) {
  if (!text && !days.length) return '';
  return `<div class="fc">${days.length ? `<ul class="fc-days">${days.map((d, i) => `<li><b>${i || d.day !== dublinDay() ? fmt(d.day, { weekday: 'short', day: 'numeric' }) : 'Today'}</b><svg aria-hidden="true"><use href="#i-${skyIcon(d.weather)}"/></svg><span>${esc(skyName(d.weather))}</span><strong>${esc(d.max)}°</strong><small>${esc(d.wind)} km/h ${esc(d.dir)}</small></li>`).join('')}</ul>` : ''}${
    text ? `<dl class="fc-text">${text.parts.slice(0, 3).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}<p class="live-src">Forecast for ${days.length && text ? 'Kerry (days) and Munster (text)' : days.length ? 'Kerry' : 'Munster'}: <a href="https://www.met.ie" rel="noopener">Met Éireann</a>${text ? `, issued ${stamp(text.issued)}` : ''}.</p></div>`;
}

// ── News page ──
// First match wins. The icon names are in icons.svg.
const TOPICS = [
  ['Christmas', 'xmas-tree', /christmas|santa|panto|cinderella/i],
  ['Sport', 'bike', /\b(cycling|cyclist|champion|judo|boxing|gaa|football|rugby|swimm\w*|rowing|athletic\w*|golf|racing|team wins|tournament)\b/i],
  ['Nature', 'lake', /\b(national park|lakes?|water quality|river|deer|wildlife|environment\w*|trees?|biodiversity|litter)\b/i],
  ['Arts & music', 'music', /\b(festival|music|concert|exhibition|theatre|art|artist\w*|film|oireachtas|show)\b/i],
  ['Heritage', 'abbey', /\b(heritage|history|church|mass(es)?|friary|parish|lecture|museum|kenmare house)\b/i],
  ['Food & drink', 'plate', /\b(food|restaurant\w*|pub|café|cafe|chef|hotel\w*|hospitality)\b/i],
  ['Community', 'family', /\b(youth|school|charit\w*|fundrais\w*|volunteer\w*|community|students?|initiative)\b/i],
];
export const topicOf = n => (TOPICS.find(([, , re]) => re.test(n.title)) || TOPICS.find(([, , re]) => re.test(n.teaser || '')) || ['In town', 'street']).slice(0, 2);

const storyHtml = (n, lead) => {
  const [topic, icon] = topicOf(n);
  return `<a class="story${lead ? ' story-lead' : ''}" href="${esc(n.url)}" rel="noopener"><span class="story-art" data-topic="${icon}"><svg aria-hidden="true"><use href="/icons.svg#${icon}"/></svg></span><span class="story-body"><span class="story-topic">${esc(topic)}</span><strong>${esc(n.title)}</strong>${n.teaser ? `<span class="story-teaser">${esc(n.teaser)}</span>` : ''}<small>${esc(n.source)} · <time datetime="${esc(n.date)}">${dayName(n.date)}</time></small></span></a>`;
};
export function newsHtml(live) {
  const list = live.news.filter(n => safeUrl(n.url));
  if (!list.length) return '<p class="live-note">No recent stories just now. Please check back later.</p>';
  const [lead, ...rest] = list, cards = rest.slice(0, 6), older = rest.slice(6);
  return storyHtml(lead, true) + (cards.length ? `<div class="stories">${cards.map(n => storyHtml(n)).join('')}</div>` : '')
    + (older.length ? `<details class="more"><summary>Earlier stories (${older.length})</summary><ul class="live-list">${older.map(n => `<li><a class="live-item" href="${esc(n.url)}" rel="noopener"><span class="live-body"><strong>${esc(n.title)}</strong><small>${esc(n.source)} · ${dayName(n.date)}</small></span></a></li>`).join('')}</ul></details>` : '')
    + `<p class="live-src">Each story opens on the publisher's own site. The one-line summaries are the start of the publisher's text.${live.updated ? ` Last checked ${stamp(live.updated)}.` : ''}</p>`;
}

export function parkHtml(live) {
  const list = (live.park || []).filter(n => safeUrl(n.url));
  return (list.length ? `<ul class="live-list">${list.map(n => `<li><a class="live-item" href="${esc(n.url)}" rel="noopener"><span class="live-body"><strong>${esc(n.title)}</strong>${n.teaser ? `<span class="live-text">${esc(n.teaser)}</span>` : ''}<small>${dayName(n.date)}</small></span></a></li>`).join('')}</ul>` : '<p class="live-note">No current notices from the park.</p>')
    + '<p class="live-src">Source: <a href="https://www.nationalparks.ie/category/killarney/" rel="noopener">National Parks of Ireland</a>.</p>';
}

export function nextEventsHtml(live, today = dublinDay()) {
  const g = weekEvents(live.events, today), list = [...g.today, ...g.week, ...g.later].slice(0, 4);
  return list.length ? `<ul class="live-list">${list.map(e => eventHtml({ ...e, text: '', also: [] })).join('')}</ul>` : '<p class="live-note">Nothing listed for the coming weeks yet.</p>';
}

export async function loadSeasonal(env, request) { return await asset(env, request, '/data/seasonal.json').catch(() => null) || []; }
export function seasonalHtml(list, today = dublinDay()) {
  const month = +today.slice(5, 7), picks = list.filter(p => p.months.includes(month)).slice(0, 3);
  return picks.length ? `<h2 class="live-h">Good for ${fmt(today, { month: 'long' })}</h2><div class="picks">${picks.map(p => `<a class="pick" href="${esc(p.url)}"><img src="${esc(p.img)}" alt="" loading="lazy"><span><strong>${esc(p.title)}</strong><small>${esc(p.text)}</small></span></a>`).join('')}</div>` : '';
}

export async function page(context, fill) {
  const res = await context.env.ASSETS.fetch(context.request);
  if (res.status !== 200) return res;
  let html = await res.text();
  const parts = await fill();
  for (const [k, v] of Object.entries(parts)) html = html.replace(new RegExp(`<!--live:${k}-->[\\s\\S]*?<!--/live:${k}-->`), () => v);
  const headers = new Headers(res.headers);
  headers.delete('etag'); headers.delete('content-length');
  headers.set('Cache-Control', 'public, max-age=300');
  return new Response(html, { headers });
}
