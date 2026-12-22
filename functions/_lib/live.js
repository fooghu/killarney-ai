// Shared by /news, /whats-on and /api/live: loads the live data and turns it into HTML.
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
  live ||= await asset(env, request, '/data/live.json').catch(() => null) || {};
  const festivals = await asset(env, request, '/data/festivals.json').catch(() => null) || [];
  return { updated: live.updated || '', eventsUpdated: live.eventsUpdated || '', news: live.news || [], events: [...festivals, ...(live.events || [])] };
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

export function eventsHtml(live, today = dublinDay()) {
  const g = weekEvents(live.events, today);
  return group(`Today, ${fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}`, g.today, 'Nothing listed for today.')
    + group('In the next 7 days', g.week, 'Nothing else listed for the coming week yet.')
    + group('Coming up', g.later) + group('Running now for longer', g.ongoing)
    + `<p class="live-src">Listings: <a href="https://data.gov.ie/dataset/events" rel="noopener">Fáilte Ireland open data</a> (<a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a>, descriptions shortened), plus festivals from our own guides.${live.eventsUpdated ? ` Last updated ${stamp(live.eventsUpdated)}.` : ''} Times can change, so check with the venue before you travel.</p>`;
}

export function newsHtml(live) {
  const list = live.news.filter(n => safeUrl(n.url));
  return (list.length ? `<ul class="live-list">${list.map(n => `<li><a class="live-item" href="${esc(n.url)}" rel="noopener"><span class="live-body"><strong>${esc(n.title)}</strong><small>${esc(n.source)} · <time datetime="${esc(n.date)}">${dayName(n.date)}</time></small></span></a></li>`).join('')}</ul>`
    : '<p class="live-note">No recent headlines just now. Please check back later.</p>')
    + `<p class="live-src">Headlines link to the original publisher, who owns the story.${live.updated ? ` Last updated ${stamp(live.updated)}.` : ''}</p>`;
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
