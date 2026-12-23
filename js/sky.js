/* killarney.ai — the living sky behind the 3D map on the homepage.
   Follows the real sun, moon and weather in Killarney, whatever the visitor's own time zone.
   Sun and moon are calculated here (within about half a degree); the weather comes from
   js/site.js through the 'killarney-weather' event. Until it arrives, or if it fails,
   the sky is partly cloudy.
   To look at another moment: /?sky=2027-06-21T21:30Z&wx=61&clouds=90 (time in UTC, wx = WMO weather code). */
(function () {
  'use strict';
  const LAT = 52.06, LON = -9.5, D = Math.PI / 180;
  const sin = a => Math.sin(a * D), cos = a => Math.cos(a * D), atan2 = (y, x) => Math.atan2(y, x) / D;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ── Where the sun and moon are ──
  function place(lon, lat, d) { // ecliptic → position in Killarney's sky
    const e = 23.439 - 4e-7 * d;
    const ra = atan2(sin(lon) * cos(e) - Math.tan(lat * D) * sin(e), cos(lon));
    const dec = Math.asin(sin(lat) * cos(e) + cos(lat) * sin(e) * sin(lon)) / D;
    const H = 280.46062 + 360.98564737 * d + LON - ra; // hour angle
    const alt = Math.asin(sin(LAT) * sin(dec) + cos(LAT) * cos(dec) * cos(H)) / D;
    const az = (atan2(sin(H), cos(H) * sin(LAT) - Math.tan(dec * D) * cos(LAT)) + 540) % 360;
    return { ra, dec, H, alt, az };
  }
  function sunMoon(date) {
    const d = date / 864e5 - 10957.5; // days from 1 Jan 2000, 12:00 UTC
    const g = 357.529 + 0.98560028 * d;
    const sl = 280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g);
    const sun = place(sl, 0, d);
    const L = 218.316 + 13.17639648 * d, M = 134.963 + 13.06499295 * d, F = 93.272 + 13.22935024 * d, E = 297.850 + 12.19074912 * d;
    const ml = L + 6.289 * sin(M) + 1.274 * sin(2 * E - M) + 0.658 * sin(2 * E) + 0.214 * sin(2 * M) - 0.186 * sin(g) - 0.114 * sin(2 * F);
    const mb = 5.128 * sin(F) + 0.281 * sin(M + F) + 0.278 * sin(M - F) + 0.173 * sin(2 * E - F);
    const moon = place(ml, mb, d);
    moon.alt -= 0.95 * cos(moon.alt); // the moon is near enough for our place on Earth to matter
    moon.lit = (1 - cos(ml - sl) * cos(mb)) / 2;
    // which way the bright side faces, anticlockwise from straight up
    const chi = atan2(cos(sun.dec) * sin(sun.ra - moon.ra), sin(sun.dec) * cos(moon.dec) - cos(sun.dec) * sin(moon.dec) * cos(sun.ra - moon.ra));
    const q = atan2(sin(moon.H), Math.tan(LAT * D) * cos(moon.dec) - sin(moon.dec) * cos(moon.H));
    moon.tilt = chi - q;
    return { sun, moon };
  }

  // ── Colours: top, upper, lower, horizon, by the height of the sun ──
  const hex = s => s.match(/\w\w/g).map(v => parseInt(v, 16));
  const pal = (alt, ...c) => ({ alt, c: c.map(hex) });
  const NIGHT = [pal(-16, '050b1c', '0b1730', '132a48', '24405c'), pal(-9, '0d1836', '1d2b52', '3d4a70', '5d6480')];
  const DAY = [pal(10, '3a78b0', '6fa6cc', 'aecbd9', 'dbe4df'), pal(30, '2f74b0', '6aa5cf', 'b5d3e2', 'dbe7e6')];
  const EVENING = [...NIGHT, pal(-4, '232c56', '5b4777', 'b0627a', 'dc8f6c'), pal(0, '2c3766', '7a5682', 'd9775f', 'f6b36c'), pal(4, '40578a', '9a7f9c', 'e2a585', 'f4cf9c'), ...DAY];
  const MORNING = [...NIGHT, pal(-4, '2c3a62', '66608a', 'b98a94', 'e0ad92'), pal(0, '43587f', '9486a2', 'e0a994', 'f6d3ac'), pal(4, '4d6d9a', 'a3a0b6', 'e6c2ac', 'f6dfc0'), ...DAY];
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  function colours(alt, rising) {
    const p = rising ? MORNING : EVENING;
    let i = p.findIndex(x => x.alt > alt);
    if (i === 0) return p[0].c;
    if (i < 0) return p[p.length - 1].c;
    const t = (alt - p[i - 1].alt) / (p[i].alt - p[i - 1].alt);
    return p[i - 1].c.map((c, k) => mix(c, p[i].c[k], t));
  }

  // ── Weather (WMO codes, as used by Open-Meteo) ──
  function readWeather(w) {
    const code = w.weather_code ?? 2;
    const byCode = code === 0 ? 0 : code === 1 ? 0.2 : code === 2 ? 0.5 : 1;
    const wet = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
    return {
      cloud: Number.isFinite(w.cloud_cover) ? w.cloud_cover / 100 : byCode,
      rain: !wet ? 0 : [51, 53, 56, 61, 80].includes(code) ? 0.55 : 1,
      snow: (code >= 71 && code <= 77) || code === 85 || code === 86 ? 1 : 0,
      fog: code === 45 || code === 48 ? 1 : 0,
    };
  }
  window.killarneySky = { sunMoon, colours, readWeather };

  const hero = document.querySelector('.hero'), sky = hero && hero.querySelector('.sky');
  if (!sky) return;
  const $ = s => sky.querySelector(s);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const query = new URLSearchParams(location.search);

  // ── Textures, drawn once ──
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
  (function clouds() { // soft noise that repeats sideways without a seam
    const W = 640, H = 256, [c, x] = canvas(W, H), d = x.createImageData(W, H);
    const R = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
    const N = (u, v, p) => {
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i1 = i % p, i2 = (i + 1) % p;
      return (R(i1, j) * (1 - s) + R(i2, j) * s) * (1 - t) + (R(i1, j + 1) * (1 - s) + R(i2, j + 1) * s) * t;
    };
    for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
      let s = 0, a = 0.5, p = 5;
      for (let o = 0; o < 6; o++) { s += a * N(i / W * p, y / H * p * 1.5 + o * 17, p); a *= 0.52; p *= 2; }
      const edge = Math.min(1, y / 40) * Math.min(1, (H - y) / 120), k = (y * W + i) * 4;
      d.data[k] = d.data[k + 1] = d.data[k + 2] = 255;
      d.data[k + 3] = ease(0.5, 0.76, s) * edge * 215;
    }
    x.putImageData(d, 0, 0);
    sky.style.setProperty('--cloud', `url(${c.toDataURL()})`);
  })();
  function fall(kind) { // one tile of rain or snow, repeated and moved by CSS
    const [c, x] = canvas(240, 240);
    x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
    for (let i = 0; i < (kind === 'rain' ? 34 : 30); i++) {
      const px = 14 + Math.random() * 212, py = 6 + Math.random() * 206, a = 0.2 + Math.random() * 0.5;
      x.globalAlpha = a; x.beginPath();
      if (kind === 'rain') { x.lineWidth = 1; x.moveTo(px, py); x.lineTo(px - 3, py + 14 + a * 14); x.stroke(); }
      else { x.arc(px, py, 1 + a * 2, 0, 7); x.fill(); }
    }
    sky.style.setProperty('--fall', `url(${c.toDataURL()})`);
  }
  function stars() {
    const c = $('.sky-stars'), r = Math.min(2, devicePixelRatio || 1), w = c.width = c.clientWidth * r, h = c.height = c.clientHeight * r, x = c.getContext('2d');
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 380; i++) {
      const m = rnd();
      x.fillStyle = `rgba(${m > 0.8 ? '255,236,210' : '225,235,255'},${0.25 + 0.75 * rnd()})`;
      x.beginPath(); x.arc(rnd() * w, Math.pow(rnd(), 1.3) * h * 0.75, (0.4 + Math.pow(m, 6) * 1.3) * r, 0, 7); x.fill();
    }
  }
  let drawnMoon = '';
  function drawMoon(m) {
    const key = m.lit.toFixed(2) + Math.round(m.tilt / 4);
    if (key === drawnMoon) return; drawnMoon = key;
    const c = $('.sky-moon'), x = c.getContext('2d'), S = c.width, r = S / 2 - 2;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S);
    x.translate(S / 2, S / 2);
    x.fillStyle = 'rgba(150,170,205,.13)'; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); // earthshine
    x.rotate(-(m.tilt + 90) * D); // drawn with the bright side to the right
    x.beginPath(); x.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    x.ellipse(0, 0, r * Math.abs(1 - 2 * m.lit), r, 0, Math.PI / 2, -Math.PI / 2, m.lit < 0.5);
    x.closePath(); x.save(); x.clip();
    x.fillStyle = '#fffef6'; x.fillRect(-S, -S, 2 * S, 2 * S);
    for (const [a, b, s] of [[-.32, -.3, .42], [.14, -.38, .3], [.34, -.1, .3], [-.45, .12, .38], [.42, .18, .22], [-.1, .36, .24]]) { // soft grey seas
      const g = x.createRadialGradient(a * r, b * r, 0, a * r, b * r, s * r);
      g.addColorStop(0, 'rgba(112,126,150,.3)'); g.addColorStop(1, 'rgba(112,126,150,0)');
      x.fillStyle = g; x.fillRect(-S, -S, 2 * S, 2 * S);
    }
    x.restore();
  }

  // ── Paint ──
  const rgb = c => `rgb(${c.map(Math.round)})`;
  let now = readWeather({}), falling = '';
  now.cloud = 0.4;
  let goal = now, fixed = query.get('sky') ? new Date(query.get('sky')) : null;
  if (fixed && isNaN(fixed)) fixed = null;

  function put(el, body, size) { // south-west view: things rise on the left and set on the right
    const phone = innerWidth <= 760, x = clamp((body.az - 60) / 240);
    el.style.left = (phone ? 20 + x * 66 : 57 + x * 35) + '%';
    const low = phone ? 22 : 37, high = phone ? 13 : 14;
    el.style.top = low - (low - high) * clamp(sin(body.alt) / 0.87, -0.4, 1) + '%';
  }
  function paint() {
    const date = fixed || new Date(), { sun, moon } = sunMoon(date), alt = sun.alt;
    const rising = sun.az < 180, day = ease(-8, 6, alt), night = 1 - ease(-13, -5, alt), low = ease(-8, -1, alt) * (1 - ease(4, 14, alt));
    const dull = ease(0.55, 1, now.cloud); // how far the clouds hide the sky
    const grey = [mix([14, 19, 30], [92, 112, 132], day), mix([20, 27, 40], [126, 146, 162], day), mix([30, 38, 52], [156, 167, 174], day), mix([42, 51, 64], [184, 192, 196], day)];
    let c = colours(alt, rising).map((v, i) => mix(v, grey[i], dull * 0.76));
    if (now.fog) c = c.map((v, i) => mix(v, mix(grey[3], [222, 226, 226], 0.5 * day), (0.45 + 0.13 * i) * now.fog));
    sky.style.background = `linear-gradient(180deg,${rgb(c[0])} 0%,${rgb(c[1])} 28%,${rgb(c[2])} 52%,${rgb(c[3])} 78%)`;

    const warm = mix(rising ? [255, 226, 205] : [255, 178, 124], [255, 255, 255], 1 - low);
    const lit = mix(mix([80, 104, 138], warm, day), mix(grey[2], mix([240, 243, 245], warm, low * 0.6), 0.85 * day), dull);
    const base = mix(mix([50, 66, 95], mix(warm, [150, 100, 135], low * 0.75), day), mix(grey[0], [66, 80, 96], 0.7 * day), dull);
    sky.style.setProperty('--cloud-lit', rgb(lit)); sky.style.setProperty('--cloud-base', rgb(base));
    const amount = ease(0, 0.6, now.cloud) * (0.4 + 0.6 * day);
    $('.sky-far').style.opacity = 0.95 * amount;
    $('.sky-near').style.opacity = 0.85 * amount * ease(0.15, 0.9, now.cloud);

    const clear = 1 - dull * 0.97;
    const s = $('.sky-sun'), m = $('.sky-moon');
    put(s, sun); put(m, moon);
    s.style.opacity = ease(-7, -0.5, alt) * clear * (1 - now.fog * 0.8);
    s.style.setProperty('--disc', alt > -1.5 ? 1 : 0);
    s.style.setProperty('--glow', mix(rising ? [255, 205, 160] : [255, 150, 90], [255, 250, 225], 1 - low).map(Math.round));
    m.style.opacity = moon.alt < 0 || moon.lit < 0.02 ? 0 : (0.35 + 0.65 * (1 - day)) * ease(0, 3, moon.alt) * clear * (1 - now.fog);
    if (moon.alt > 0) drawMoon(moon);
    $('.sky-stars').style.opacity = night * (1 - ease(0.2, 0.95, now.cloud)) * (1 - now.fog);

    const kind = now.snow > 0.01 ? 'snow' : now.rain > 0.01 ? 'rain' : '';
    if (kind && kind !== falling) { fall(kind); sky.dataset.fall = kind; }
    falling = kind || falling;
    $('.sky-fall').style.opacity = still ? 0 : now.snow ? 0.7 * now.snow : 0.55 * now.rain;

    $('.sky-dim').style.opacity = day; // keeps the white text readable on a bright sky

    // the land gets darker, cooler or warmer with the sky
    hero.style.setProperty('--land', `brightness(${(0.5 + 0.5 * day - 0.12 * dull * day).toFixed(3)}) saturate(${(0.72 + 0.28 * day - 0.15 * dull).toFixed(3)}) sepia(${(0.16 * low * (1 - dull)).toFixed(3)})`);
  }

  // Weather arrives after the page: change over gently
  let timer = 0;
  function setWeather(w) {
    const from = now, t0 = performance.now(); goal = readWeather(w); clearInterval(timer);
    const step = () => {
      const t = still ? 1 : ease(0, 1500, performance.now() - t0);
      now = {}; for (const k in goal) now[k] = from[k] + (goal[k] - from[k]) * t;
      paint(); if (t >= 1) clearInterval(timer);
    };
    timer = setInterval(step, 50); step();
  }
  window.killarneySky.show = (date, w) => { fixed = date; if (w) setWeather(w); else paint(); };

  stars(); paint();
  if (query.has('wx') || query.has('clouds')) setWeather({ weather_code: +(query.get('wx') || 2), cloud_cover: query.has('clouds') ? +query.get('clouds') : undefined });
  else addEventListener('killarney-weather', e => setWeather(e.detail));
  setInterval(() => { if (!document.hidden) paint(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { stars(); paint(); }, 200); });
  new IntersectionObserver(([e]) => sky.classList.toggle('resting', !e.isIntersecting)).observe(hero);
})();
