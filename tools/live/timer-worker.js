// Starts "Update news and events" on GitHub every 2 hours.
// This runs as the Cloudflare Worker "killarney-news-timer", NOT as part of the website:
// it is pasted into Cloudflare by hand, so change it there as well as here.
// It needs one secret, GITHUB_TOKEN, and the cron trigger 17 */2 * * *
export default {
  async scheduled(event, env) {
    const r = await fetch('https://api.github.com/repos/fooghu/killarney-ai/actions/workflows/live-data.yml/dispatches', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'killarney-news-timer',
      },
      body: JSON.stringify({ ref: 'main' }),
    });
    if (!r.ok) throw new Error(`GitHub said ${r.status}: ${await r.text()}`);
  },
};
