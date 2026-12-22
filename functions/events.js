import { page, loadLive, loadWarnings, eventsHtml, warningsHtml } from './_lib/live.js';

export const onRequestGet = context => page(context, async () => {
  const [live, warnings] = await Promise.all([loadLive(context.env, context.request), loadWarnings()]);
  return { warnings: warningsHtml(warnings, true), events: eventsHtml(live) };
});
