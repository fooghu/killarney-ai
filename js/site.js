/* killarney.ai — shared behaviour: theme, navigation, search, live info. */
(function () {
  'use strict';
  const VERSION = new URL(document.currentScript.src).search; // ?v=…, set by tools/version-assets.mjs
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

  // ── Search: guides, events and news. The engine and its data load on first use. ──
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let engine = null;
  const loadSearch = () => engine ||= import('/js/search.js' + VERSION).then(async m => {
    const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
    const live = json('/api/search').catch(() => ({}));
    const pages = await json('/data/search.json' + VERSION);
    const e = { search: m.createSearch(pages), html: m.resultsHtml };
    live.then(l => { e.search = m.createSearch(pages, l); dispatchEvent(new Event('search-live')); });
    return e;
  }).catch(err => { engine = null; throw err; });
  $$('.search-modal .search').forEach(box => {
    const input = $('input', box), list = $('.results', box);
    let hl = -1, shown = '';
    const status = document.createElement('span');
    status.className = 'sr-only'; status.setAttribute('role', 'status'); box.append(status);
    const message = text => { list.innerHTML = `<li class="none">${esc(text)}</li>`; status.textContent = text; };
    const render = async () => {
      const q = input.value;
      if (!q.trim()) { list.classList.remove('show'); shown = ''; return; }
      if (!shown) message('Searching…');
      list.classList.add('show');
      try {
        const e = await loadSearch();
        if (q !== input.value) return;
        const r = e.search(q), keep = q === shown && hl >= 0 ? $$('a', list)[hl]?.href : null;
        shown = q; hl = -1;
        if (!r.count) return message(`Nothing on killarney.ai matches “${q.trim()}” yet.`);
        list.innerHTML = e.html(r);
        status.textContent = `${r.count} result${r.count === 1 ? '' : 's'}`;
        if (keep) { const links = $$('a', list); hl = links.findIndex(a => a.href === keep); if (hl >= 0) links[hl].classList.add('hl'); }
        else list.scrollTop = 0;
      } catch { shown = ''; message('Search couldn’t load. Check your connection and try again.'); }
    };
    const go = async () => { await render(); const a = $$('a', list)[Math.max(hl, 0)]; if (a) a.click(); };
    list.addEventListener('click', e => { if (e.target.closest('a')) { list.classList.remove('show'); closeModal(); } });
    input.addEventListener('input', render);
    input.addEventListener('focus', () => { loadSearch().catch(() => {}); render(); });
    addEventListener('search-live', () => { if (list.classList.contains('show')) render(); });
    input.addEventListener('keydown', e => {
      const links = $$('a', list);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); if (!links.length) return;
        hl = e.key === 'ArrowDown' ? (hl + 1) % links.length : (hl <= 0 ? links.length : hl) - 1;
        links.forEach((a, i) => a.classList.toggle('hl', i === hl));
        links[hl].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') { e.preventDefault(); go(); }
      else if (e.key === 'Escape') { list.classList.remove('show'); input.blur(); closeModal(); }
    });
    const form = input.closest('form');
    if (form) form.addEventListener('submit', e => { e.preventDefault(); go(); });
    document.addEventListener('click', e => { if (!box.contains(e.target)) list.classList.remove('show'); });
  });
  $$('[data-search-chip]').forEach(c => c.addEventListener('click', e => {
    const input = $('.hero .search input'); if (!input) return;
    e.preventDefault(); input.value = c.dataset.searchChip; input.dispatchEvent(new Event('input')); input.focus();
  }));

  const modal = $('#searchModal');
  function closeModal() { if (modal) modal.classList.remove('open'); }
  function openSearch(text) {
    if (!modal) return;
    const input = $('input', modal);
    setSheet(false); modal.classList.add('open');
    if (text != null) input.value = text;
    input.focus();
  }
  $$('[data-search-open]').forEach(b => b.addEventListener('click', () => openSearch()));
  // The homepage search box opens the same panel, where the results have room
  $$('.hero .search').forEach(box => {
    const input = $('input', box), open = () => { openSearch(input.value); input.value = ''; };
    input.addEventListener('focus', open);
    input.addEventListener('input', open);
    box.addEventListener('submit', e => { e.preventDefault(); open(); });
  });
  if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  addEventListener('keydown', e => {
    if (e.key === '/' && !/input|textarea/i.test(document.activeElement.tagName) && modal) { e.preventDefault(); openSearch(); }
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
    fetch('https://api.open-meteo.com/v1/forecast?latitude=52.06&longitude=-9.50&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m&daily=sunrise,sunset,temperature_2m_max,precipitation_probability_max&timezone=Europe%2FDublin&forecast_days=1')
      .then(r => r.json()).then(d => {
        const codes = { 0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 95: 'Thunderstorm' };
        const c = d.current, dl = d.daily;
        dispatchEvent(new CustomEvent('killarney-weather', { detail: c })); // the living sky (js/sky.js)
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
    fill('[data-live-events]', d.events, e => `<li><a class="live-item" href="/events"><span class="live-date"><b>${day(e.start, { day: 'numeric' })}</b>${day(e.start, { month: 'short' })}</span><span class="live-body"><strong>${esc(e.name)}</strong><small>${full(e.start)}${e.end !== e.start ? ' – ' + full(e.end) : ''}${e.venue ? ' · ' + esc(e.venue) : ''}</small></span></a></li>`);
    fill('[data-live-news]', d.news, n => `<li><a class="live-item" href="${web(n.url)}" rel="noopener"><span class="live-body"><strong>${esc(n.title)}</strong><small>${esc(n.source)} · ${full(n.date)}</small></span></a></li>`);
    strip.hidden = !(d.warnings.length || d.events.length || d.news.length);
  }).catch(() => {});

  // ── Newsletter result ──
  const q = new URLSearchParams(location.search).get('subscribed');
  const note = $('[data-subscribe-note]');
  if (q && note) note.textContent = q === '1' ? 'Thank you — you’re on the list.' : 'That didn’t work. Please check the address and try again.';
})();
