// Small summary for the homepage strip.
import { loadLive, loadWarnings, weekEvents } from '../_lib/live.js';

export async function onRequestGet({ env, request }) {
  const [live, warnings] = await Promise.all([loadLive(env, request), loadWarnings()]);
  const g = weekEvents(live.events);
  const body = {
    warnings: (warnings || []).map(w => ({ level: w.level, headline: w.headline })),
    events: [...g.today, ...g.week, ...g.later].slice(0, 4).map(({ name, start, end, venue }) => ({ name, start, end, venue })),
    news: live.news.slice(0, 4),
  };
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
