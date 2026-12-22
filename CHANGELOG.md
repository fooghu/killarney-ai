# killarney.ai — changelog & handover

**Start here.** This file lets anyone (you, or a fresh Claude session with no
memory of past work) pick up the site from GitHub alone.

---

## How the site works

| What | Where / how |
|---|---|
| Live site | https://www.killarney.ai |
| Source | this repo, `fooghu/killarney-ai` (public) |
| Hosting | **Cloudflare Pages**, connected to this repo. Every push to `main` deploys to the live site in about 1 minute. A push to any other branch builds an unlisted (but public) preview at `https://<hash>.killarney-ai.pages.dev`, linked from the commit's check run on GitHub. |
| Build step | None. Plain HTML/CSS/JS, served as-is. Clean URLs: `/discover/torc-waterfall` serves `discover/torc-waterfall.html`. |
| Newsletter | `functions/subscribe.js` (Cloudflare Pages Function) forwards signups to Web3Forms. The form posts to `/subscribe`. |
| Redirects | `_redirects` (Cloudflare format) |
| Not-found page | `404.html` (served with a real 404 status) |

### Files that matter

```
index.html            Homepage: 3D map hero, plan bar, themes, must-sees, calendar
css/site.css          Design system v2 (colours, type, nav, homepage sections, 3D map UI)
css/pages.css         Guide-page components in the v2 style (hero, cards, breadcrumb…)
js/site.js            Shared: theme, menus, search over all guides, live weather/daylight
js/terrain.js         The 3D map (plain WebGL, no library)
tools/redesign.mjs    Applies the shared header/menus/footer to every guide page
seo/baseline.sh       SEO snapshot script (crawls the live sitemap)
seo/baseline-2026-12-22.tsv   "Before" SEO snapshot, taken just before the redesign
seo/audit.mjs         Full SEO audit (node seo/audit.mjs) → seo/audit-<date>.json/.tsv
seo/report-2026-12-22.md      SEO analysis + prioritised to-do list (read this for SEO work)
icons.svg             Line-icon sprite used by cards (#gap, #waterfall, #abbey, …)
discover/ heritage/ activities/ eat-drink/ events/   The guides (one .html each)
discover.html heritage.html activities.html eat-drink.html events.html about.html   Section hubs
homepage.html         OLD homepage, kept only as a file; /homepage redirects to /
shared.css            OLD stylesheet, only used by homepage.html
```

### Common jobs

**Add a new guide page**
1. Copy an existing guide in the same section, e.g. `discover/torc-waterfall.html`, and edit the text, title, description, canonical URL and breadcrumb.
2. Run `node tools/redesign.mjs`. This refreshes the header, footer, breadcrumb data and links on every page, and reports any broken links.
3. Add the page to the search list `PAGES` in `js/site.js`, to `sitemap.xml`, and if it belongs in a menu, to the menus in `index.html`. Then run step 2 again so every page gets the new menu.
4. Optional: in `tools/redesign.mjs`, add the page to `MAP_AREA` to give it a "See it on the 3D map" button.

**Change the menu or footer.** Edit them in `index.html` only, then run `node tools/redesign.mjs`. It copies them into every page.

**Preview locally.** Any static server works, for example `npx serve .`. Clean URLs need a server that maps `/x` to `x.html`; without one, open the `.html` paths directly.

**Undo a bad release.** Run `git revert <commit>` and `git push`, and Cloudflare redeploys. Or in the Cloudflare dashboard, go to Pages › killarney-ai › Deployments and roll back.

### The 3D map (`js/terrain.js`)
- It's a stylised relief built from real coordinates: 1 unit = 1 km, origin at 9.60°W, 52.015°N.
- Peaks are in `P`, lakes are ellipses in `lakes`, roads are lon/lat lines in `roads`, and town streets are in `streets`. The landmark models are the cathedral, Killarney House, Ross Castle, Muckross House and Abbey, and Aghadoe.
- Labels are the `.map-pin` elements in `index.html`, each with `data-lon`, `data-lat` and `data-level`. Level 1 shows in the overview, level 2 when zoomed to an area, level 3 in town. A pin with no link uses `<span class="map-pin info">`.
- The preset views are in `VIEWS`. Deep links: `/#map`, `/#map-town`, `/#map-lakes`, `/#map-muckross`, `/#map-gap`.
- Devices without WebGL see `img-sunset.jpg` instead.

---

## Changelog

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

- **Bare domain broken (urgent).** `killarney.ai` without www has its DNS at Wix (ns4/ns5.wixdns.net), with an A record of 192.0.2.1, a dead placeholder address. Move DNS to Cloudflare, add `killarney.ai` as a Pages custom domain, and 301 it to www. Needs the owner's Wix and Cloudflare logins.
- **Search Console** (property `https://www.killarney.ai/`, owned by a different Google account from the one Chrome usually uses): submit the sitemap and request indexing. Real data from Jul–Dec 2026 is in the SEO report §1.2: 22.8k impressions, 166 clicks, average position 16.7. Biggest win: push Ladies View, Jaunting Car, Muckross Abbey, Puck Fair, the Reeks and Top 5 Coffee from about position 11 into the top 5.
- **Quick SEO fixes:**
  - `/activities` canonical (currently points to `.html`);
  - shorter titles and descriptions;
  - sitemap `lastmod`;
  - TouristAttraction and Event structured data;
  - author line and "Last updated" on guides;
  - `_headers` caching.
- **Content:**
  - expand `/activities` into a full "Things to do in Killarney" guide, then the other hubs;
  - new pages: Ross Castle, Ring of Kerry, lake boat tours, itineraries, getting here, where to stay.

- **SEO after-report.** Re-run `seo/baseline.sh` in about 3–4 weeks (mid-January 2027) and compare it with `seo/baseline-2026-12-22.tsv`. Add Google Search Console data (rankings, clicks, impressions); the site is already verified there.
- **Test on real phones.** The 3D map has so far been tested in desktop Chrome and phone-sized Chrome screenshots, not yet in iPhone Safari.
- **Real photos** for Gap of Dunloe, Torc Waterfall, Muckross Abbey, Ladies View and Innisfallen, which show icons for now. Note that the Torc guide's hero is a general woodland photo.
- **Faster images:** smaller WebP versions of the photos (currently 150–400 KB JPEGs).
- **Event structured data** (dates and venues), so events can appear in Google's event listings.
- **Unpublished drafts** from Dec 2026 (root-level `golf.html`, `music.html`, `wellness.html`, `advertise.html`, etc.) exist only in a private local backup and were never committed here. Decide whether to bring them in.
- The `eat-drink/a` and `events/a` files are empty placeholders from creating folders on GitHub. They're harmless and can be deleted.
