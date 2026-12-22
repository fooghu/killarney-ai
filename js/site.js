/* killarney.ai — shared behaviour: theme, navigation, search, live info. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ── Theme ──
  const root = document.documentElement;
  const saved = localStorage.getItem('theme');
  if (saved) root.dataset.theme = saved;
  $$('[data-theme-toggle]').forEach(b => b.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next; localStorage.setItem('theme', next);
  }));

  // ── Nav goes solid once you scroll past the hero ──
  const nav = $('.nav');
  const onScroll = () => nav && nav.classList.toggle('solid', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // ── Mobile sheet ──
  const sheet = $('#sheet');
  const setSheet = open => {
    if (!sheet) return;
    sheet.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
    $$('[data-sheet-open]').forEach(b => b.setAttribute('aria-expanded', open));
    if (open) $('[data-sheet-close]', sheet).focus();
  };
  $$('[data-sheet-open]').forEach(b => b.addEventListener('click', () => setSheet(true)));
  $$('[data-sheet-close]').forEach(b => b.addEventListener('click', () => setSheet(false)));

  // ── Search over every guide on the site ──
  const PAGES = [
    ['/discover', 'Discover Killarney', 'Discover', 'nature landscape scenery'],
    ['/discover/national-park', 'Killarney National Park', 'Discover', 'park unesco biosphere deer oak'],
    ['/discover/gap-of-dunloe', 'Gap of Dunloe', 'Discover', 'valley walk cycle pony kate kearney'],
    ['/discover/torc-waterfall', 'Torc Waterfall', 'Discover', 'short walk waterfall rainy day'],
    ['/discover/three-lakes', 'The Three Lakes', 'Discover', 'lough leane muckross upper lake boat'],
    ['/discover/ladies-view', "Ladies View & Moll's Gap", 'Discover', 'viewpoint ring of kerry drive photo'],
    ['/discover/macgillycuddys-reeks', "MacGillycuddy's Reeks & Carrauntoohil", 'Discover', 'mountain climb highest peak hike'],
    ['/discover/black-valley', 'Black Valley', 'Discover', 'remote valley walk'],
    ['/discover/wildlife', 'Wildlife of Killarney', 'Discover', 'red deer eagles birds animals'],
    ['/discover/reenadinna-yew-wood', 'Reenadinna Yew Wood', 'Discover', 'forest woodland trees'],
    ['/discover/killarneywood', 'Killarneywood', 'Discover', 'oak forest woodland'],
    ['/discover/muckross-gardens', 'Muckross House & Gardens', 'Discover', 'house victorian gardens rainy day kids'],
    ['/discover/purple-mountain', 'Purple Mountain', 'Discover', 'hike mountain'],
    ['/heritage', 'Heritage of Killarney', 'Heritage', 'history celtic ancient'],
    ['/heritage/muckross-abbey', 'Muckross Abbey', 'Heritage', 'friary ruin medieval'],
    ['/heritage/innisfallen-island', 'Innisfallen Island', 'Heritage', 'monastery annals boat'],
    ['/heritage/ross-island', 'Ross Island Copper Mines', 'Heritage', 'bronze age mines ross castle'],
    ['/heritage/aghadoe', 'Aghadoe', 'Heritage', 'round tower church view'],
    ['/heritage/kenmare-stone-circle', 'Kenmare Stone Circle', 'Heritage', 'bronze age stones'],
    ['/heritage/ringforts-ogham', 'Ringforts & Ogham Stones', 'Heritage', 'celtic stones forts'],
    ['/heritage/puck-fair', 'Puck Fair — the history', 'Heritage', 'goat killorglin tradition'],
    ['/heritage/traditional-music', 'Traditional Music in Kerry', 'Heritage', 'sliabh luachra trad session'],
    ['/activities', 'Things to Do in Killarney', 'Activities', 'activities experiences'],
    ['/activities/hiking', 'Hiking & Walking', 'Activities', 'walks trails hike'],
    ['/activities/cycling', 'Cycling', 'Activities', 'bike hire routes'],
    ['/activities/golf', 'Golf', 'Activities', 'courses golf club'],
    ['/activities/fishing', 'Fishing', 'Activities', 'trout salmon angling'],
    ['/activities/watersports', 'Watersports', 'Activities', 'kayak paddleboard boat tour'],
    ['/activities/wellness', 'Wellness & Spa', 'Activities', 'spa hotel relax rainy day'],
    ['/activities/jaunting-car', 'Jaunting Cars', 'Activities', 'horse carriage jarvey'],
    ['/activities/family', 'Family Activities', 'Activities', 'kids children family rainy day'],
    ['/eat-drink', 'Eat & Drink', 'Eat & Drink', 'food drink'],
    ['/eat-drink/restaurants', 'Restaurants', 'Eat & Drink', 'dinner lunch food'],
    ['/eat-drink/top-10-bars', 'Top 10 Bars', 'Eat & Drink', 'pubs pint guinness'],
    ['/eat-drink/top-5-coffee', 'Top 5 Coffee Shops', 'Eat & Drink', 'cafe coffee breakfast'],
    ['/eat-drink/live-music-pubs', 'Live Music & Trad Sessions', 'Eat & Drink', 'pubs music session night'],
    ['/eat-drink/town-laneways', 'Town & Laneways', 'Eat & Drink', 'shopping town streets'],
    ['/events', 'Annual Events', 'Events', 'festivals calendar'],
    ['/events/st-patricks-day', "St Patrick's Day", 'Events', 'march parade'],
    ['/events/pan-celtic', 'Pan Celtic Festival', 'Events', 'april celtic music'],
    ['/events/killarney-races', 'Killarney Races', 'Events', 'july august horse racing'],
    ['/events/puck-fair', 'Puck Fair, Killorglin', 'Events', 'august festival goat'],
    ['/events/wander-wild', 'Wander Wild Festival', 'Events', 'september outdoor wellness'],
    ['/events/killarney-junction', 'Killarney Junction Festival', 'Events', 'october music'],
    ['/events/christmas-killarney', 'Christmas in Killarney', 'Events', 'december market lights'],
    ['/whats-on', "What's On This Week", 'Events', 'today tonight weekend gigs concerts shows events'],
    ['/news', 'Killarney News', 'News', 'headlines latest weather warnings road closures'],
    ['/about', 'About killarney.ai', 'Site', 'about contact'],
  ];
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ');
  const INDEX = PAGES.map(([u, t, s, k]) => ({ u, t, s, hay: norm(t + ' ' + s + ' ' + k) }));
  function find(q) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return INDEX.map(p => {
      let score = 0;
      for (const w of words) {
        if (!p.hay.includes(w)) return null;
        score += norm(p.t).includes(w) ? 3 : 1;
        if (norm(p.t).startsWith(w)) score += 2;
      }
      return [score, p];
    }).filter(Boolean).sort((a, b) => b[0] - a[0]).slice(0, 8).map(x => x[1]);
  }
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  $$('.search').forEach(box => {
    const input = $('input', box), list = $('.results', box);
    let hl = -1;
    const render = () => {
      const r = find(input.value); hl = -1;
      if (!input.value.trim()) { list.classList.remove('show'); return; }
      list.innerHTML = r.length
        ? r.map(p => `<li><a href="${p.u}"><span>${esc(p.t)}</span><small>${esc(p.s)}</small></a></li>`).join('')
        : `<li class="none">No guide matches “${esc(input.value)}” yet.</li>`;
      list.classList.add('show');
    };
    input.addEventListener('input', render);
    input.addEventListener('focus', render);
    input.addEventListener('keydown', e => {
      const links = $$('a', list);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); if (!links.length) return;
        hl = (hl + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
        links.forEach((a, i) => a.classList.toggle('hl', i === hl));
      } else if (e.key === 'Enter') {
        e.preventDefault(); const a = links[hl] || links[0]; if (a) location.href = a.href;
      } else if (e.key === 'Escape') { list.classList.remove('show'); input.blur(); closeModal(); }
    });
    const form = input.closest('form');
    if (form) form.addEventListener('submit', e => { e.preventDefault(); const a = $('a', list); if (a) location.href = a.href; else render(); });
    document.addEventListener('click', e => { if (!box.contains(e.target)) list.classList.remove('show'); });
  });
  $$('[data-search-chip]').forEach(c => c.addEventListener('click', e => {
    const input = $('.hero .search input'); if (!input) return;
    e.preventDefault(); input.value = c.dataset.searchChip; input.dispatchEvent(new Event('input')); input.focus();
  }));

  const modal = $('#searchModal');
  function closeModal() { if (modal) modal.classList.remove('open'); }
  $$('[data-search-open]').forEach(b => b.addEventListener('click', () => {
    setSheet(false); modal.classList.add('open'); $('input', modal).focus();
  }));
  if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  addEventListener('keydown', e => {
    if (e.key === '/' && !/input|textarea/i.test(document.activeElement.tagName) && modal) { e.preventDefault(); modal.classList.add('open'); $('input', modal).focus(); }
    if (e.key === 'Escape') { closeModal(); setSheet(false); }
  });

  // ── Reveal on scroll ──
  const io = 'IntersectionObserver' in window && new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach(el => io ? io.observe(el) : el.classList.add('in'));

  // ── Gentle 3D tilt on the big tiles (pointer devices only) ──
  if (matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) {
    $$('[data-tilt]').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        el.style.transform = `perspective(900px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg) translateZ(0)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  // ── Events calendar: mark this month ──
  const m = new Date().getMonth();
  $$('.cal .month').forEach((el, i) => el.classList.toggle('now', i === m));

  // ── Live weather + daylight for Killarney ──
  const wx = $$('[data-weather]'), day = $$('[data-daylight]');
  if (wx.length || day.length) {
    fetch('https://api.open-meteo.com/v1/forecast?latitude=52.06&longitude=-9.50&current=temperature_2m,weather_code,wind_speed_10m&daily=sunrise,sunset,temperature_2m_max,precipitation_probability_max&timezone=Europe%2FDublin&forecast_days=1')
      .then(r => r.json()).then(d => {
        const codes = { 0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 95: 'Thunderstorm' };
        const c = d.current, dl = d.daily;
        const temp = Math.round(c.temperature_2m) + '°C', desc = codes[c.weather_code] || 'Weather';
        wx.forEach(el => {
          if (el.dataset.weather === 'short') el.textContent = `${temp} · ${desc} in Killarney now`;
          else el.innerHTML = `<strong>${temp} · ${desc}</strong><p>High ${Math.round(dl.temperature_2m_max[0])}°C, ${dl.precipitation_probability_max[0]}% chance of rain today</p>`;
        });
        const t = s => s.slice(11, 16);
        const mins = (new Date(dl.sunset[0]) - new Date(dl.sunrise[0])) / 60000;
        day.forEach(el => { el.innerHTML = `<strong>${t(dl.sunrise[0])} – ${t(dl.sunset[0])}</strong><p>${Math.floor(mins / 60)} h ${Math.round(mins % 60)} min of daylight today</p>`; });
      }).catch(() => {
        wx.forEach(el => { el.textContent = 'Killarney, County Kerry'; });
      });
  }

  // ── Homepage strip: warnings, what's on, news ──
  const strip = $('[data-live]');
  if (strip) fetch('/api/live').then(r => r.json()).then(d => {
    const day = (s, o) => new Intl.DateTimeFormat('en-IE', { timeZone: 'Europe/Dublin', ...o }).format(new Date(s.length === 10 ? s + 'T12:00:00Z' : s));
    const full = s => day(s, { weekday: 'short', day: 'numeric', month: 'short' });
    const web = u => /^https?:\/\//.test(u) ? esc(u) : '#';
    $('[data-live-warnings]').innerHTML = d.warnings.map(w => `<a class="warn warn-${/^(yellow|orange|red)$/i.test(w.level) ? w.level.toLowerCase() : 'yellow'}" href="/news"><strong>${esc(w.headline)}</strong><small>Source: Met Éireann. See details</small></a>`).join('');
    const fill = (sel, items, row) => { const box = $(sel); box.hidden = !items.length; $('ul', box).innerHTML = items.map(row).join(''); };
    fill('[data-live-events]', d.events, e => `<li><a class="live-item" href="/whats-on"><span class="live-date"><b>${day(e.start, { day: 'numeric' })}</b>${day(e.start, { month: 'short' })}</span><span class="live-body"><strong>${esc(e.name)}</strong><small>${full(e.start)}${e.end !== e.start ? ' – ' + full(e.end) : ''}${e.venue ? ' · ' + esc(e.venue) : ''}</small></span></a></li>`);
    fill('[data-live-news]', d.news, n => `<li><a class="live-item" href="${web(n.url)}" rel="noopener"><span class="live-body"><strong>${esc(n.title)}</strong><small>${esc(n.source)} · ${full(n.date)}</small></span></a></li>`);
    strip.hidden = !(d.warnings.length || d.events.length || d.news.length);
  }).catch(() => {});

  // ── Newsletter result ──
  const q = new URLSearchParams(location.search).get('subscribed');
  const note = $('[data-subscribe-note]');
  if (q && note) note.textContent = q === '1' ? 'Thank you — you’re on the list.' : 'That didn’t work. Please check the address and try again.';
})();
