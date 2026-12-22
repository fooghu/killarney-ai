// Upcoming events and current headlines, for the site search.
import { loadLive, upcomingEvents, safeUrl } from '../_lib/live.js';

export async function onRequestGet({ env, request }) {
  const live = await loadLive(env, request);
  const body = {
    events: upcomingEvents(live.events).map(({ name, start, end, venue, text, url }) => ({ name, start, end, venue, text, url: safeUrl(url) || '/whats-on' })),
    news: live.news.filter(n => safeUrl(n.url)).map(({ title, source, date, url }) => ({ title, source, date, url })),
  };
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
