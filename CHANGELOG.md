# killarney.ai — changelog & handover

**Start here.** This file lets anyone (you, or a fresh Claude session with no
memory of past work) pick up the site from GitHub alone.

---

## How the site works

| What | Where / how |
|---|---|
| Live site | https://www.killarney.ai |
| Source | this repo, `fooghu/killarney-ai` (public) |
| Hosting | **Cloudflare Pages**, project `killarney-ai` in the Cloudflare account **killarneyai@gmail.com** (test address `https://killarney-ai-d8k.pages.dev`), connected to this repo. Every push to `main` deploys in about 1 minute. A push to any other branch builds an unlisted (but public) preview at `https://<hash>.killarney-ai-d8k.pages.dev`. |
| Domain & DNS | `killarney.ai` is registered at **Wix**. Since 22 Dec 2026 its nameservers point to Cloudflare (`jasper.ns.cloudflare.com`, `olga.ns.cloudflare.com`), and DNS is managed in the killarneyai@gmail.com Cloudflare account. The DNS records are `www` (a CNAME to `killarney-ai-d8k.pages.dev`, proxied) and `killarney.ai` (an A record to 192.0.2.1, proxied, a placeholder only). The redirect rule "killarney.ai to www" (Rules › Redirect Rules) 301s `http(s)://killarney.ai/*` to `https://www.killarney.ai/…`. The old Pages project in a second Cloudflare account was deleted on 22 Dec 2026; only the killarneyai@gmail.com account hosts the site now. |
| Caching | `_headers`: photos and icons are cached for 30 days, CSS/JS for 1 hour. Cloudflare itself stretches CSS/JS to 4 hours, so pages link to them with a version (`/js/site.js?v=…`) that changes with every edit. **After editing anything in `css/` or `js/`, run `node tools/seo-pass.mjs`**, or visitors keep the old files. If you replace a photo, use a new file name. |
| Build step | None. Plain HTML/CSS/JS, served as-is. Clean URLs: `/discover/torc-waterfall` serves `discover/torc-waterfall.html`. |
| Newsletter | `functions/subscribe.js` (Cloudflare Pages Function) forwards signups to Web3Forms. The form posts to `/subscribe`. |
| Redirects | `_redirects` (Cloudflare format) |
| Not-found page | `404.html` (served with a real 404 status) |

### Files that matter

```
index.html            Homepage: 3D map hero, plan bar, themes, must-sees, calendar
css/site.css          Design system v2 (colours, type, nav, homepage sections, 3D map UI)
css/pages.css         Guide-page components in the v2 style (hero, cards, breadcrumb…)
js/site.js            Shared: theme, menus, search box, live weather/daylight
js/search.js          Search engine: ranking, typo tolerance, result list (loads when search is first used)
data/search.json      Text of every guide for the search. Generated, don't edit by hand
js/terrain.js         The 3D map (plain WebGL, no library)
js/sky.js             The living sky behind the 3D map: sun, moon, stars, clouds, rain
tools/redesign.mjs    Applies the shared header/menus/footer to every guide page
tools/seo-pass.mjs    Titles, descriptions, social tags, canonical, structured data, byline, sitemap lastmod
tools/version-assets.mjs  Puts the version on CSS/JS links (seo-pass runs it for you)
tools/search-index.mjs  Builds data/search.json (seo-pass runs it for you)
tools/search-names.json Short name and extra search words per page (optional)
tools/search-test.mjs   Search tests
tools/seo-meta.json   The title + description for every page (edit here, then run seo-pass)
tools/checked-dates.json Pages a person really checked, with date and how (drives "Checked on …" and sitemap lastmod)
seo/baseline.sh       SEO snapshot script (crawls the live sitemap)
seo/baseline-2026-12-22.tsv   "Before" SEO snapshot, taken just before the redesign
seo/audit.mjs         Full SEO audit (node seo/audit.mjs) → seo/audit-<date>.json/.tsv
seo/report-2026-12-22.md      SEO analysis + prioritised to-do list (read this for SEO work)
events.html, news.html     Live pages. The parts between <!--live:…--> markers are filled in on Cloudflare
functions/_lib/live.js     Loads the live data and builds the HTML for /events, /news and /api/live
functions/news.js, events.js, api/live.js, api/search.js   The routes (api/live feeds the homepage strip, api/search gives the search its events and headlines)
tools/live/                Collector for headlines and events (update.mjs, parse.mjs) and its tests (test.mjs)
data/live-config.json      News sources, blocked words, hidden links
data/festivals.json        Our own festivals with confirmed dates, shown on /events
data/seasonal.json         "Good for <month>" picks on /news: our own guides and photos, by month
data/live.json             Fallback copy of the live data, used only if the live-data branch can't be read
.github/workflows/live-data.yml   Runs the collector when the Cloudflare timer starts it
tools/live/timer-worker.js   Copy of the Cloudflare timer's code (Worker "killarney-news-timer")
icons.svg             Line-icon sprite used by cards (#gap, #waterfall, #abbey, …)
discover/ heritage/ activities/ eat-drink/ events/   The guides (one .html each)
discover.html heritage.html activities.html eat-drink.html events.html about.html   Section hubs
homepage.html         OLD homepage, kept only as a file; /homepage redirects to /
shared.css            OLD stylesheet, only used by homepage.html
```

### Common jobs

**Add a new guide page**
1. Copy an existing guide in the same section, e.g. `discover/torc-waterfall.html`, and edit the text and breadcrumb. Add its title (max 60 characters) and description (max 155) to `tools/seo-meta.json`, and the `<url>` to `sitemap.xml`. For a single place, add it to `PLACES` in `tools/seo-pass.mjs`; for an event with fixed dates, add it to `EVENTS`.
2. Run `node tools/redesign.mjs`, then `node tools/seo-pass.mjs`. This refreshes the header, footer, breadcrumb data and links on every page, and reports any broken links.
3. If it belongs in a menu, add it to the menus in `index.html`, then run step 2 again so every page gets the new menu. Search finds the page by itself. If people may use other words for it, add them to `tools/search-names.json` before running step 2.
4. Optional: in `tools/redesign.mjs`, add the page to `MAP_AREA` to give it a "See it on the 3D map" button.

**Edit a guide's text.** Change the page, then run `node tools/seo-pass.mjs`. This updates the search.

**Mark a guide as checked.** Only after someone has checked the whole page by visit or phone, add it to `tools/checked-dates.json`, e.g. `"/eat-drink/restaurants": { "date": "2027-01-15", "how": "visit" }`, then run `node tools/seo-pass.mjs`. Pages not listed show no date. Never fill in dates in bulk.

**Change a page's Google title or description.** Edit `tools/seo-meta.json`, then run `node tools/seo-pass.mjs`.

**Search.**
- *What it covers:* the text of every guide, "Getting here" from the homepage, all upcoming events and the current headlines. Events and headlines come from the live data, so they need no work.
- *After editing any page:* run `node tools/seo-pass.mjs`. It rebuilds `data/search.json` and gives new headings an id, so a result can open the guide at the right section.
- *Help a page get found:* add words visitors use to its line in `tools/search-names.json`, then run seo-pass.
- *Tests:* `node --test tools/search-test.mjs`. It also fails if `data/search.json` is out of date.

**Change the menu or footer.** Edit them in `index.html` only, then run `node tools/redesign.mjs`. It copies them into every page.

**News and What's on (self-updating).**
- *How it works:* every 2 hours a Cloudflare timer starts a GitHub Action that runs `tools/live/update.mjs`, which saves headlines and events to the separate `live-data` branch. It never commits to `main`, so it never publishes the site. The pages read that branch on each visit (cached 10 minutes). Weather warnings come straight from Met Éireann (cached 5 minutes). Past events and expired warnings drop off by themselves. If a source fails, its last good data stays.
- *What's on /news:* weather warnings and the Kerry forecast (Met Éireann open data, read on each visit; its licence requires the warnings to be shown with the forecast), story cards, the next events, National Park notices and season picks. The topic and icon on each story come from keywords in its headline (`TOPICS` in `functions/_lib/live.js`).
- *Park notices:* kept up to 8 months, but fire, storm and closure alerts only 7 days (`pickPark` in `tools/live/parse.mjs`).
- *Hide a headline:* add its link to `hiddenLinks` in `data/live-config.json` and publish. It goes at the next update, or at once if you run the update by hand.
- *Block a topic:* add a word to `blockWords` in the same file. Stories about deaths, crime and court cases are already blocked.
- *Add a source:* add it to `sources` with its RSS `feeds`, after checking that its terms allow it. We show the headline, source, date and link, never the article or its photos. `"teaser": true` adds one line (140 characters at most) from the feed's own summary; leave it out if the source only agreed to headlines, as in our request to Radio Kerry.
- *Season picks:* edit `data/seasonal.json`. Every month needs at least three.
- *Add a festival:* once its dates are confirmed, add it to `data/festivals.json`.
- *The timer:* Worker `killarney-news-timer` in the same Cloudflare account as the site, with cron trigger `17 */2 * * *` (UTC). Its secret `GITHUB_TOKEN` is a GitHub fine-grained token for this repo only, with Actions read and write. It lasts up to a year: when it expires, updates stop, so make a new one and replace the secret. Never put it in this repo.
- *Run an update by hand:* GitHub › Actions › "Update news and events" › Run workflow. A red run means every source failed; yellow warnings name the one that did.
- *Tests:* `node --test tools/live/test.mjs`. To preview with the functions: `npx wrangler pages dev .` from the repo folder.
- *Sources left out on purpose:* killarneytoday.com (hardly any new posts since May 2026), RTÉ (feeds are for personal, non-commercial use only) and Radio Kerry (terms don't allow copying) unless they give permission. Kerry County Council has no dated news feed, so we link to its road closures page.

**Preview locally.** Any static server works, for example `npx serve .`. Clean URLs need a server that maps `/x` to `x.html`; without one, open the `.html` paths directly.

**Undo a bad release.** Run `git revert <commit>` and `git push`, and Cloudflare redeploys. Or in the Cloudflare dashboard (killarneyai@gmail.com), go to Workers & Pages › killarney-ai › Deployments and roll back.

### The 3D map (`js/terrain.js`)
- It's a stylised relief built from real coordinates: 1 unit = 1 km, origin at 9.60°W, 52.015°N.
- Peaks are in `P`, lakes are ellipses in `lakes`, roads are lon/lat lines in `roads`, and town streets are in `streets`. The landmark models are the cathedral, Killarney House, Ross Castle, Muckross House and Abbey, and Aghadoe.
- Labels are the `.map-pin` elements in `index.html`, each with `data-lon`, `data-lat` and `data-level`. Level 1 shows in the overview, level 2 when zoomed to an area, level 3 in town. A pin with no link uses `<span class="map-pin info">`.
- The preset views are in `VIEWS`. Deep links: `/#map`, `/#map-town`, `/#map-lakes`, `/#map-muckross`, `/#map-gap`.
- Devices without WebGL see `img-sunset.jpg` instead.

### The living sky (`js/sky.js`)
- The sky behind the 3D map follows the time and weather in Killarney, not the visitor's. Sun and moon (height, moon phase and tilt) are calculated in the browser; clouds, rain, snow and fog come from the same Open-Meteo request as the weather text (`js/site.js` passes it on as the `killarney-weather` event). If the weather can't load, the sky is partly cloudy.
- Sun and moon move from left to right between the headline and the right edge. Their place across the screen is simplified so they stay visible; their height, the light and the moon's shape are real.
- To look at another moment: `/?sky=2027-06-21T21:30Z&wx=61&clouds=90` (time in UTC, `wx` = WMO weather code: 0 clear, 3 overcast, 45 fog, 61 rain, 73 snow).
- Visitors who ask their device for less motion get a still sky without falling rain.

---

## Changelog

### 2026-12-29 — Google Search Console messages
- **"Not found (404)".** The addresses used before June 2026 (`/aghadoe`, `/ross-island`, …) and the links on the old homepage (`/golf.html`, `/music.html`, …) now lead to the matching guide. They are in `_redirects`.
- **Event details.** Puck Fair and St Patrick's Day now name their organiser and are marked as free (price 0). Wander Wild has its lowest ticket price and booking page. Google may keep suggesting `performer`, and `organizer` for Wander Wild: we found no confirmed name, and both are optional.
- The Wander Wild website is now given as wanderwildfestival.com, the address killarney.ie links to.

### 2026-12-23 — Fact-check of the published guides
All 38 guides were read and their checkable claims compared with online sources (National Park, Heritage Ireland, organisers, newspapers, and Wikipedia where nothing better was found). Corrected guides end with a "Sources" list. This was an online check, not a visit, so no "Checked on" dates were added.
- **Safety.** Purple Mountain was recommended to walkers who can't navigate. It is steep and unmarked, and the guide, Hiking and the hubs now say so.
- **Lakes.** The water flows from the Upper Lake down to Lough Leane and out by the River Laune, not from Lough Leane into Muckross Lake. Muckross House is near Muckross Lake's eastern shore.
- **National Park.** Biosphere Reserve since 1982 and Ireland's second, not its first. The Reeks are outside the park. It is the oldest national park, not the largest. Fewer than 20 white-fronted geese winter here.
- **Torc Waterfall.** Five minutes from the car park, not 15.
- **History.** Moll's Gap (Moll Kissane), Innisfallen (closed 1582, Annals compiled about 1092), the Muckross Abbey yew (up to about 400 years old), Puck Fair's charter (1613), the Black Valley's electricity (winter 1977–78), Aghadoe, Kenmare Stone Circle, Ross Island and the ogham stones.
- **Visiting.** Muckross House is self-guided. Prices and seasons added for Muckross House and Ross Castle. Fishing seasons and licence rules, jaunting car fares, the Friday market and Celtic Steps corrected.
- **Killarney Races.** 2027 dates added to the guide, `/events`, the homepage calendar and `data/festivals.json`. The official site is killarneyracecourse.ie.
- **Food and pubs.** The Lake Room is at Aghadoe Heights, not the Europe. Muckross House has the Garden Restaurant, not a Courtyard Café. O'Donoghue's, the Speakeasy, Dunloe Lodge and Danny Mann corrected.
- **Hidden until checked.** The Innisfallen Bar: no pub of that name was found. The page is now called "Best Bars" instead of "Top 10 Bars"; its address is unchanged.
- **To do.** Bart to confirm: whether "Killarneywood" is a real local name (no source uses it); whether Darby O'Gill's is open to the public; the pub and restaurant descriptions; bike routes on the Kerry Way. Each spring, check the prices again (Muckross House, Ross Castle, boats, jaunting cars).

### 2026-12-22 — Cloudflare timer for news and events
- GitHub's own schedule was unreliable (its first run came about 10 hours late), so a small Cloudflare Worker now starts the update every 2 hours. The schedule was removed from the workflow.

### 2026-12-22 — Living sky on the homepage
- The empty sky behind the 3D map now shows Killarney's own sky: sunrise, daylight, sunset, stars, the moon in its real phase, clouds, rain, snow and fog. See "The living sky" above.
- The sunset photo no longer flashes up before the map. At the top of the page it is only used on devices without 3D.
- Short laptop windows: the weather pill no longer covers the search box.

### Gap of Dunloe guide rewritten (first of ten)
- Now a step-by-step guide: which way suits you, how to get back, the route, winter, and links to boat and tour companies (alphabetical, not ranked).
- Uses Bart's own advice to guests. Prices, times and seasons come from the companies' websites, read on 22 December 2026: check them again each spring.

### Honest dates and a privacy page
- "Updated <month>" is gone from every guide, the hidden page data and the sitemap. A guide shows "Checked on <date>, by visit" (or phone) only when it is listed in `tools/checked-dates.json`. The list starts empty.
- About no longer says every fact is verified by a local. It says what a "Checked on" date means and that some pages have not been checked yet.
- New `/privacy` page, linked beside the newsletter form and in the footer. Update it if the newsletter, statistics or hosting service changes.


### 2026-12-22 — Unsafe and wrong facts corrected
Steps 1 and 2 of the audit plan. Every correction has a source link on its page.
- **Safety.** The swimming texts no longer call the lakes clean and now warn about algae. The Gap of Dunloe is no longer described as closed to traffic. The Reeks and Hiking guides show 112 / 999 and link to Kerry Mountain Rescue.
- **Removed pages.** Pan Celtic (Carlow hosts it in 2026 and 2027) and Killarney Junction (no trace of it found). Both addresses redirect to `/events`, which has one line on Pan Celtic. To bring one back, restore its file from git and remove its lines from `_redirects`.
- **Removed listing.** Jam café (closed October 2022). The coffee guide no longer says "Top 5"; its address is unchanged.
- **Hidden until checked.** The Smoke House, The Stonechat and Café Mocha: it is not known whether they are open. Each card is still in its page inside a `<!-- hidden until checked: … -->` comment. To bring one back, remove the comment marks around it and run `node tools/seo-pass.mjs`.
- **Corrected.** Wander Wild (April, not September), Killarney Races (four meetings in 2026, left-handed track), King Puck's hours on the platform, parade time, the park's highest point, woodpeckers, O'Connor's street, the Irish Open course, the cinemas, kayak permits and one-way cycle routes.
- **"Updated" dates were left alone on purpose.** `tools/page-dates.json` was not changed, because the rest of each page has not been checked. Step 3 of the plan replaces these dates with real "Checked on" dates.
- **To do:** ring or visit every food and pub listing (the three hidden ones first), add the 2027 race dates and parade time when announced, and ask a ranger which way round Muckross is one-way.

### 2026-12-22 — One events page, richer news page
- What's on and Events are now one page, `/events`: this week's listings first, later dates folded away by month, then the yearly festivals. `/whats-on` redirects there. The festival guides are unchanged.
- `/news` redesigned: today's warnings and Kerry forecast, stories as cards with a topic and a one-line summary, the next events, National Park notices, and picks for the month from our own guides.
- The collector reads two pages of the Killarney Advertiser's feed (18 stories instead of 8) and keeps stories for 60 days.

### 2026-12-22 — Lake shore locations corrected
- Ross Castle is on Lough Leane's eastern shore, the town side, where Ross Island meets the mainland. The Three Lakes and Ross Island guides said western shore, and Ross Island put it at the tip. Checked against Heritage Ireland's map location and Google Maps.
- Killarney Golf & Fishing Club is on the northern shore, not the western (Discover Ireland's map location).
- Reenadinna Yew Wood is on the Muckross Peninsula, between Muckross Lake and Lough Leane (Ancient Yew Group).

### 2026-12-22 — Old Cloudflare project deleted
- Removed the `www.killarney.ai` custom domain from the old `killarney-ai` Pages project in the second Cloudflare account (Bart's personal login) and deleted that project. The live site was unaffected: www still serves the project in the killarneyai@gmail.com account, and `killarney.ai` still 301s to www.

### 2026-12-22 — Listing card labels fixed
- The labels on 25 café, restaurant and pub cards ("Central", "Reliable", …) were split into one box per letter. Each label is one box again.
- Removed the empty gap above the title inside cards and "at a glance" boxes.

### 2026-12-22 — Visitors get new CSS and JS straight away
- After the last two releases the live site kept serving older copies of `site.js` and `site.css` from Cloudflare's cache, so the new search and the homepage "What's on" strip didn't work for visitors.
- CSS and JS links now carry a version that changes with every edit, so a new release shows at once.

### 2026-12-22 — Full search
- Search now looks through the full text of every guide, the upcoming events and the current headlines. Before, it only knew page titles and a few keywords.
- Results are grouped into Guides, Events and News, with the matching sentence shown. A guide result opens at the section that matched.
- Small typos are forgiven ("carrantuohill" finds Carrauntoohil), and the results say which spelling was used.
- The homepage search box opens the same search panel as the menu; its own dropdown was cut off by the weather bar.
- Every heading inside the guides has an id, so sections can be linked to.

### 2026-12-22 — News and What's on this week
- New pages `/news` and `/whats-on` that update themselves (see "News and What's on" above), linked from the menus, footer, search and sitemap.
- Homepage strip with weather warnings, the next events and the latest headlines. It stays hidden if there's nothing to show.
- Events: Fáilte Ireland open data (CC BY 4.0), within 35 km of Killarney; anything beyond 12 km is labelled "Nearby".
- Fixed a script error in `js/site.js` that stopped the live weather, daylight times and newsletter message from working on every page.

### 2026-12-22 — SEO pass and Cloudflare move
**The six "almost top 5" pages** (from Search Console data):
- Ladies View, Jaunting Car, Muckross Abbey, Puck Fair, MacGillycuddy's Reeks and Top 5 Coffee each got:
  - a title that matches real searches;
  - more practical info (time needed, getting there without a car);
  - a "Common questions" section;
  - more links to related guides.
- Puck Fair split: `/events/puck-fair` is now the 2027 visitor guide (10–12 Aug) and `/heritage/puck-fair` the history. The history page points visitors to the guide.
- Wildlife: new section on the Killarney shad (searched for, and found only in Lough Leane).
- The coffee page's H1 is now "Best Cafés & Coffee Shops in Killarney".

**Sitewide, via `tools/seo-pass.mjs`:**
- Every title is now 60 characters or fewer, and every description 155 or fewer (from `tools/seo-meta.json`).
- og:/twitter: title and description on every page.
- `/activities` canonical fixed (it pointed to `.html`).
- Structured data: WebPage (author and dateModified) on every page, TouristAttraction with coordinates on 13 more place pages, and Event for Puck Fair 2027 and St Patrick's Day 2027.
- "By Bart, Killarney local · Updated <month>" byline on every guide.
- `<lastmod>` in the sitemap.
- `_headers` browser caching added.

**Hosting:**
- Site moved to a new Cloudflare Pages project in the killarneyai@gmail.com account.
- The domain was added there and the nameservers were switched at Wix. Live at 10:40: `www.killarney.ai` serves the new project, and `killarney.ai` (which used to be broken) redirects to www.

### 2026-12-22 — SEO analysis
- Added Google Search Console data (Jul–Dec 2026) to the report: impressions are growing, but rankings are stuck around position 11–17; 225 junk URLs were crawled because of the old relative links (fixed by the redesign).
- Full audit of the live site after the redesign: `seo/report-2026-12-22.md` (findings and order of work), with raw data in `seo/audit-2026-12-22.*` and the re-runnable script `seo/audit.mjs`. No changes to the site itself.
- Key findings:
  - the bare domain `killarney.ai` is broken;
  - the site barely shows in search yet;
  - 27 titles and 40 descriptions are too long;
  - the hub pages are thin;
  - `/activities` canonical bug;
  - no Event or TouristAttraction structured data on most pages;
  - heavy images and no caching.

### 2026-12-22 — v2 redesign (live)
**Homepage**
- New design system: Fraunces and Inter type, forest, lake and gold palette, light and dark modes.
- 3D hero: a low-poly WebGL model of the Killarney valley (the Reeks, Carrauntoohil, Purple Mountain, the three lakes, a carved Gap of Dunloe), with clickable place labels.
- Explorable map mode ("Explore the 3D map"):
  - drag, zoom and rotate, plus jumps to Overview, Town, Lakes & Ross Castle, Muckross & Torc and Gap of Dunloe;
  - the town modelled street by street, with landmarks and main roads;
  - more labels appear as you zoom in.
- Mega-menu with every guide listed, a full-screen mobile menu, and instant search across all guides (also on the `/` key).
- Plan-your-visit bar (live weather, sunrise and sunset, getting here, free entry), theme tiles, must-sees, trip ideas by mood, a 12-month events calendar, the newsletter signup and a new footer.

**All 46 guide pages**
- Converted to the new design by `tools/redesign.mjs`. All text and photos were kept.
- A "See it on the 3D map" button on 25 guides.

**SEO**
- New homepage title and description, a share image (`og:image`), and TouristDestination structured data.
- BreadcrumbList structured data and `og:image` on every guide.
- All internal links use the clean canonical URLs (no `.html`).
- A real 404 page; before, every unknown URL returned the homepage with status 200.
- `/homepage` and `/index` redirect to `/`.
- `/advertise` (it didn't exist) removed from the sitemap.
- Two broken links fixed: Carrauntoohil → MacGillycuddy's Reeks, and "Races August" → Killarney Races.
- "Before" snapshot saved in `seo/` for comparison.

### 2026-10-12 → 10-13
- robots.txt, sitemap updates, and canonical URLs fixed across all pages.
- About page added.
- Emoji replaced with custom line icons and designed card tiles.
- Section photos for Heritage, Eat & Drink and Events.

### 2026-08-01
- Homepage and sitemap replaced.

### 2026-06-01 → 06-11
- Section hubs and guides built out: Discover (National Park, Gap of Dunloe, Torc, …), Heritage (moved into `heritage/`), Activities, Eat & Drink and Events.

### 2026-05-09
- First upload and newsletter function (`functions/subscribe.js`).

---

## Open items / ideas

The full prioritised SEO list is in `seo/report-2026-12-22.md` §7.

- **Search Console** (property `https://www.killarney.ai/`, owned by a different Google account from the one Chrome usually uses): submit the sitemap and request indexing. Real data from Jul–Dec 2026 is in the SEO report §1.2: 22.8k impressions, 166 clicks, average position 16.7. Biggest win: push Ladies View, Jaunting Car, Muckross Abbey, Puck Fair, the Reeks and Top 5 Coffee from about position 11 into the top 5.
- **Check in Search Console (mid-January):** whether the six reworked pages moved up from about position 11. Also see whether "hype coffee killarney" (89 impressions, position 6.6) is worth covering: Hype Coffee isn't in the coffee guide and needs checking first.
- **Content:**
  - expand `/activities` into a full "Things to do in Killarney" guide, then the other hubs;
  - new pages: Ross Castle, Ring of Kerry, lake boat tours, itineraries, getting here, where to stay.

- **SEO after-report.** Re-run `seo/baseline.sh` in about 3–4 weeks (mid-January 2027) and compare it with `seo/baseline-2026-12-22.tsv`. Add Google Search Console data (rankings, clicks, impressions); the site is already verified there.
- **Ask Radio Kerry for permission** to list its Killarney headlines on `/news`. If they agree, add their feed to `data/live-config.json`.
- **Test on real phones.** The 3D map has so far been tested in desktop Chrome and phone-sized Chrome screenshots, not yet in iPhone Safari.
- **Real photos** for Gap of Dunloe, Torc Waterfall, Muckross Abbey, Ladies View and Innisfallen, which show icons for now. Note that the Torc guide's hero is a general woodland photo.
- **Faster images:** smaller WebP versions of the photos (currently 150–400 KB JPEGs).
- **More Event structured data.** Only Puck Fair and St Patrick's Day have it so far, because their dates are fixed. Add the others to `EVENTS` in `tools/seo-pass.mjs` once the 2027 dates are announced. The race dates are out, but `EVENTS` takes only one date range per page and the races have four.
- **Unpublished drafts** from Dec 2026 (root-level `golf.html`, `music.html`, `wellness.html`, `advertise.html`, etc.) exist only in a private local backup and were never committed here. Decide whether to bring them in.
- The `eat-drink/a` and `events/a` files are empty placeholders from creating folders on GitHub. They're harmless and can be deleted.
