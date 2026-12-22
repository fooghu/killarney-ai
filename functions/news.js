import { page, loadLive, loadWarnings, loadForecast, loadSeasonal, warningsHtml, forecastHtml, newsHtml, parkHtml, nextEventsHtml, seasonalHtml } from './_lib/live.js';

export const onRequestGet = context => page(context, async () => {
  const { env, request } = context;
  const [live, warnings, forecast, seasonal] = await Promise.all([loadLive(env, request), loadWarnings(), loadForecast(), loadSeasonal(env, request)]);
  return {
    warnings: warningsHtml(warnings), forecast: forecastHtml(forecast), news: newsHtml(live),
    park: parkHtml(live), events: nextEventsHtml(live), seasonal: seasonalHtml(seasonal),
  };
});
