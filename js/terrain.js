/* killarney.ai — interactive 3D map of the Killarney valley.
   A stylised low-poly relief laid out from real coordinates (1 unit = 1 km),
   with the town, landmarks and main roads. Plain WebGL, no library.
   Hero mode: a slow drifting overview. Map mode: drag, zoom, rotate, fly-to.
   The sky behind it is js/sky.js. If WebGL is missing the hero shows a photo instead. */
(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  if (!canvas) return;
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, powerPreference: 'low-power' });
  const hero = canvas.closest('.hero');
  if (!gl) { // no 3D: show the photo instead of the sky
    const photo = hero.querySelector('.hero-photo');
    photo.src = photo.dataset.src; photo.hidden = false; photo.alt = 'Sunset over Lough Leane with the mountains of Killarney National Park';
    hero.classList.add('no-3d');
    return;
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Geography: lon/lat → km, north is −z ──
  const LON0 = -9.60, LAT0 = 52.015;
  const geo = (lon, lat) => [(lon - LON0) * 68.5, -(lat - LAT0) * 111];

  const P = [ // [lon, lat, height km, spread km]
    [-9.82, 51.995, 0.85, 1.7], [-9.78, 51.997, 0.95, 1.5], [-9.742, 51.999, 1.04, 1.3], // the Reeks
    [-9.72, 52.004, 0.98, 1.2], [-9.70, 52.010, 0.88, 1.2], [-9.685, 52.018, 0.75, 1.1],
    [-9.668, 52.028, 0.52, 1.0],
    [-9.625, 52.012, 0.83, 1.4],  // Purple Mountain
    [-9.612, 52.033, 0.73, 1.2],  // Tomies
    [-9.585, 51.972, 0.56, 1.3],  // Shehy
    [-9.500, 51.988, 0.54, 1.2],  // Torc Mountain
    [-9.482, 51.958, 0.84, 1.8],  // Mangerton
    [-9.455, 51.975, 0.55, 1.5],
    [-9.66, 51.950, 0.70, 2.2], [-9.74, 51.960, 0.80, 2.0],
    [-9.548, 52.074, 0.13, 1.0],  // Aghadoe hill
  ].map(([lon, lat, h, s]) => { const [x, z] = geo(lon, lat); return { x, z, h, s }; });

  const lakes = [ // [lon, lat, rx, rz, rotation]
    [-9.574, 52.046, 2.85, 1.95, -0.25], // Lough Leane
    [-9.535, 52.013, 1.9, 0.62, -0.35], // Muckross Lake
    [-9.603, 51.985, 1.25, 0.45, 0.5],  // Upper Lake
    [-9.575, 52.000, 1.6, 0.16, 0.95],  // Long Range
  ].map(([lon, lat, rx, rz, r]) => { const [x, z] = geo(lon, lat); return { x, z, rx, rz, c: Math.cos(r), s: Math.sin(r) }; });

  // ── Noise ──
  function hash(x, y) { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 4; i++) { s += a * vnoise(x * f, y * f); f *= 2.1; a *= 0.5; } return s; }
  function smooth(a, b, t) { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); }

  const EXAG = 1.7;
  const [TX, TZ] = geo(-9.507, 52.059); // Killarney town centre
  function lakeMask(x, z) {
    let m = 0;
    const wob = (fbm(x * 0.9 + 9, z * 0.9 - 4) - 0.5) * 0.5;
    for (const L of lakes) {
      const dx = x - L.x, dz = z - L.z;
      const u = (dx * L.c - dz * L.s) / L.rx, v = (dx * L.s + dz * L.c) / L.rz;
      m = Math.max(m, 1 - smooth(0.82, 1.05, Math.sqrt(u * u + v * v) + wob));
    }
    return m;
  }
  function height(x, z) {
    let h = 0.04 + fbm(x * 0.35, z * 0.35) * 0.09;
    for (const p of P) {
      const d2 = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.s * p.s);
      h += p.h * Math.exp(-d2 * 0.9) * (0.8 + 0.4 * fbm(x * 1.3 + p.x, z * 1.3));
    }
    h += (fbm(x * 1.6 + 3, z * 1.6) - 0.5) * 0.06 * (0.3 + h);
    // carve the Gap of Dunloe: a narrow glacial pass between Purple Mountain and the Reeks
    {
      const [ax, az] = geo(-9.636, 52.044), [bx, bz] = geo(-9.655, 51.988);
      const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
      const d2 = (x - ax - vx * t) ** 2 + (z - az - vz * t) ** 2;
      const floor = 0.12 + 0.12 * Math.sin(Math.PI * t);
      const g = Math.exp(-d2 / 0.18);
      h = h * (1 - g) + Math.min(h, floor) * g;
    }
    // flatten the town site a little
    const t = Math.exp(-((x - TX) ** 2 + (z - TZ) ** 2) / 1.2);
    h = h * (1 - 0.6 * t) + 0.06 * 0.6 * t;
    const [ix, iz] = geo(-9.552, 52.050); // Innisfallen
    const isl = Math.exp(-((x - ix) ** 2 + (z - iz) ** 2) / 0.08) * 0.09;
    const m = lakeMask(x, z);
    h = h * (1 - m) + (-0.05 + isl) * m;
    return h * EXAG;
  }

  // ── Colours ──
  const C = {
    shore: [0.62, 0.6, 0.42], meadow: [0.4, 0.56, 0.25], wood: [0.16, 0.33, 0.17],
    heath: [0.36, 0.42, 0.22], heather: [0.42, 0.33, 0.3], rock: [0.46, 0.45, 0.42], peak: [0.7, 0.69, 0.66],
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function colour(h, ny, x, z) {
    const n = fbm(x * 2.2, z * 2.2);
    let c;
    if (h < 0.04) c = C.shore;
    else if (h < 0.22) c = mix(C.meadow, C.wood, smooth(0.35, 0.65, n));
    else if (h < 0.45) c = mix(C.wood, C.heath, smooth(0.22, 0.45, h));
    else if (h < 1.05) c = mix(C.heath, C.heather, smooth(0.4, 0.7, n));
    else if (h < 1.55) c = mix(C.heather, C.rock, smooth(1.05, 1.5, h));
    else c = mix(C.rock, C.peak, smooth(1.55, 1.75, h));
    if (ny < 0.8 && h > 0.3) c = mix(c, C.rock, 0.45);
    const town = Math.exp(-((x - TX) ** 2 + (z - TZ) ** 2) / 0.5);
    c = mix(c, [0.55, 0.58, 0.42], town * 0.5);
    const j = (hash(x * 13, z * 7) - 0.5) * 0.05;
    return [c[0] + j, c[1] + j, c[2] + j];
  }

  // ── Geometry writer: [pos3, normal3, colour3] per vertex ──
  const verts = [];
  function tri(a, b, c, col, up) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (up && ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    if (!col) col = colour((a[1] + b[1] + c[1]) / 3, ny, (a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3);
    for (const p of [a, b, c]) verts.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2]);
  }
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };

  // Terrain grid
  const X0 = -14, X1 = 12, Z0 = -10, Z1 = 10;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const NX = small ? 110 : 170, NZ = Math.round(NX * (Z1 - Z0) / (X1 - X0));
  const grid = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const jx = (i > 0 && i < NX) ? (hash(i, j) - 0.5) * 0.45 : 0, jz = (j > 0 && j < NZ) ? (hash(j, i) - 0.5) * 0.45 : 0;
    const x = X0 + (i + jx) * (X1 - X0) / NX, z = Z0 + (j + jz) * (Z1 - Z0) / NZ;
    grid.push([x, height(x, z), z]);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = grid[j * (NX + 1) + i], b = grid[j * (NX + 1) + i + 1], c = grid[(j + 1) * (NX + 1) + i], d = grid[(j + 1) * (NX + 1) + i + 1];
    if ((i + j) & 1) { tri(a, c, b, null, true); tri(b, c, d, null, true); } else { tri(a, c, d, null, true); tri(a, d, b, null, true); }
  }
  // The rendered surface is the triangulated grid, so sit things on it rather than on height().
  const cell = (X1 - X0) / NX;
  function ground(x, z) {
    // max of nearby samples keeps objects from sinking into flat-shaded facets
    let h = -1;
    for (const [dx, dz] of [[0, 0], [cell * .5, 0], [-cell * .5, 0], [0, cell * .5], [0, -cell * .5]]) h = Math.max(h, height(x + dx, z + dz));
    return h;
  }

  // Roads: ribbons draped over the ground
  const ROAD = [0.9, 0.86, 0.74];
  const roads = [
    [[-9.507, 52.057], [-9.506, 52.048], [-9.504, 52.038], [-9.503, 52.026], [-9.506, 52.012], [-9.507, 52.003], [-9.518, 51.992], [-9.54, 51.982], [-9.565, 51.972], [-9.592, 51.962], [-9.61, 51.95]], // N71
    [[-9.512, 52.061], [-9.53, 52.064], [-9.555, 52.066], [-9.585, 52.063], [-9.612, 52.058], [-9.63, 52.05], [-9.637, 52.041], [-9.642, 52.031], [-9.647, 52.021], [-9.649, 52.012], [-9.652, 52.0], [-9.66, 51.986]], // west road & Gap
    [[-9.512, 52.054], [-9.52, 52.049], [-9.531, 52.044]], // Ross Road
    [[-9.505, 52.064], [-9.49, 52.072], [-9.47, 52.08]], // N22 north-east
    [[-9.512, 52.062], [-9.53, 52.072], [-9.548, 52.074]], // up to Aghadoe
  ];
  for (const road of roads) {
    const pts = [];
    for (let k = 0; k < road.length - 1; k++) {
      const [ax, az] = geo(...road[k]), [bx, bz] = geo(...road[k + 1]);
      const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / (cell * 0.5)));
      for (let s = 0; s < n; s++) pts.push([ax + (bx - ax) * s / n, az + (bz - az) * s / n]);
    }
    pts.push(geo(...road[road.length - 1]));
    const w = 0.013;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, px = -dz / l * w, pz = dx / l * w;
      const ya = ground(ax, az) + 0.012, yb = ground(bx, bz) + 0.012;
      if (ya < 0.02 || yb < 0.02) continue;
      quad([ax + px, ya, az + pz], [ax - px, ya, az - pz], [bx - px, yb, bz - pz], [bx + px, yb, bz + pz], ROAD);
    }
  }

  // Buildings: box + pitched roof
  function house(x, z, w, d, h, rot, wall, roof, roofH = 0.35) {
    const y = ground(x, z) - 0.01, c = Math.cos(rot), s = Math.sin(rot);
    const at = (u, v, yy) => [x + u * c - v * s, yy, z + u * s + v * c];
    const hw = w / 2, hd = d / 2, top = y + h, ridge = top + h * roofH;
    const A = at(-hw, -hd, y), B = at(hw, -hd, y), Cc = at(hw, hd, y), D = at(-hw, hd, y);
    const A2 = at(-hw, -hd, top), B2 = at(hw, -hd, top), C2 = at(hw, hd, top), D2 = at(-hw, hd, top);
    const R1 = at(-hw, 0, ridge), R2 = at(hw, 0, ridge);
    quad(A, A2, B2, B, wall); quad(B, B2, C2, Cc, wall); quad(Cc, C2, D2, D, wall); quad(D, D2, A2, A, wall);
    quad(A2, R1, R2, B2, roof); quad(C2, R2, R1, D2, roof);
    tri(B2, R2, C2, wall); tri(D2, R1, A2, wall);
  }
  function tower(x, z, w, h, wall, cap) {
    house(x, z, w, w, h, 0, wall, wall, 0.02);
    const y = ground(x, z) + h * 1.02;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) house(x + u * w * 0.42, z + v * w * 0.42, w * 0.16, w * 0.16, h * 0.08, 0, cap, cap, 0.01);
    void y;
  }
  function spire(x, z, w, h, col) {
    const y = ground(x, z) + h, top = [x, y + h * 0.9, z];
    const pts = [[x - w, y, z - w], [x + w, y, z - w], [x + w, y, z + w], [x - w, y, z + w]];
    for (let k = 0; k < 4; k++) tri(pts[k], top, pts[(k + 1) % 4], col);
  }

  const WALLS = [[0.93, 0.91, 0.86], [0.95, 0.93, 0.88], [0.9, 0.86, 0.78], [0.78, 0.33, 0.3], [0.36, 0.55, 0.7], [0.93, 0.8, 0.45], [0.55, 0.7, 0.55], [0.88, 0.88, 0.9]];
  const SLATE = [0.5, 0.52, 0.56], ROOFS = [[0.5, 0.52, 0.56], [0.44, 0.46, 0.5], [0.62, 0.36, 0.3], [0.56, 0.5, 0.46]], STONE = [0.68, 0.64, 0.56], DARKSTONE = [0.5, 0.48, 0.44];
  const streets = [ // town street lines, as lon/lat pairs
    [[-9.5075, 52.0635], [-9.5068, 52.0575]], // High St → Main St
    [[-9.5068, 52.0590], [-9.5150, 52.0597]], // New St
    [[-9.5068, 52.0598], [-9.5010, 52.0594]], // Plunkett St → College St
    [[-9.5060, 52.0575], [-9.5030, 52.0480]], // Muckross Road
    [[-9.5040, 52.0600], [-9.4950, 52.0560]], // Park Road
    [[-9.5075, 52.0635], [-9.5150, 52.0650]], // Port Road
  ];
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [[la, pa], [lb, pb]] of streets) {
    const [ax, az] = geo(la, pa), [bx, bz] = geo(lb, pb);
    const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, rot = Math.atan2(dz, dx);
    for (let t = 0.03; t < len; t += 0.05 + rnd() * 0.02) {
      for (const side of [-1, 1]) {
        if (rnd() < 0.12) continue;
        const off = 0.045 + rnd() * 0.015;
        const x = ax + dx * t - dz * off * side, z = az + dz * t + dx * off * side;
        const wall = WALLS[Math.floor(rnd() * WALLS.length)];
        house(x, z, 0.04 + rnd() * 0.012, 0.03, 0.022 + rnd() * 0.018, rot, wall, ROOFS[Math.floor(rnd() * 4)]);
      }
    }
  }
  // scattered houses around the edge of town
  for (let k = 0; k < 110; k++) {
    const a = rnd() * Math.PI * 2, r = 0.35 + rnd() * 0.65;
    const x = TX + Math.cos(a) * r * 1.2, z = TZ + Math.sin(a) * r * 0.8;
    if (lakeMask(x, z) > 0.1) continue;
    const [kx, kz] = geo(-9.512, 52.058); // keep Killarney House gardens green
    if (Math.hypot(x - kx, z - kz) < 0.28) continue;
    house(x, z, 0.035, 0.028, 0.02 + rnd() * 0.01, rnd() * Math.PI, WALLS[k % 3], ROOFS[k % 4]);
  }
  // Landmarks
  { const [x, z] = geo(-9.5160, 52.0597); house(x, z, 0.05, 0.13, 0.05, Math.PI / 2, STONE, SLATE, 0.5); house(x, z - 0.075, 0.03, 0.03, 0.09, 0, STONE, STONE, 0.02); spire(x, z - 0.075, 0.016, 0.09, SLATE); } // St Mary's Cathedral
  { const [x, z] = geo(-9.5125, 52.0587); house(x, z, 0.1, 0.035, 0.035, 0.05, [0.95, 0.92, 0.85], SLATE); } // Killarney House
  { const [x, z] = geo(-9.5318, 52.0427); tower(x, z, 0.045, 0.085, STONE, DARKSTONE); house(x + 0.04, z + 0.03, 0.06, 0.03, 0.03, 0.3, STONE, DARKSTONE, 0.05); } // Ross Castle
  { const [x, z] = geo(-9.5030, 52.0185); house(x, z, 0.11, 0.06, 0.045, 0.2, [0.86, 0.8, 0.68], SLATE, 0.4); house(x + 0.06, z + 0.03, 0.05, 0.04, 0.035, 0.2, [0.86, 0.8, 0.68], SLATE); } // Muckross House
  { const [x, z] = geo(-9.5040, 52.0307); house(x, z, 0.08, 0.03, 0.035, 0.1, DARKSTONE, DARKSTONE, 0.05); house(x - 0.03, z, 0.025, 0.025, 0.06, 0, DARKSTONE, DARKSTONE, 0.02); } // Muckross Abbey
  { const [x, z] = geo(-9.5530, 52.0715); tower(x, z, 0.015, 0.05, STONE, STONE); house(x + 0.04, z, 0.05, 0.025, 0.02, 0, DARKSTONE, DARKSTONE, 0.05); } // Aghadoe

  const data = new Float32Array(verts);

  // ── Shaders ──
  function shader(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  const FOG = [0.89, 0.78, 0.69];
  const common = `precision mediump float;
    uniform vec3 uEye; uniform vec3 uFog; uniform vec3 uSun;
    vec3 fogged(vec3 c, vec3 p){ float d = length(p - uEye); return mix(c, uFog, smoothstep(18.0, 48.0, d)); }
    float vignette(vec3 p){ return 1.0 - smoothstep(0.72, 0.98, length((p.xz - vec2(-1.0, 0.0)) / vec2(13.0, 10.0))); }`;
  const landProg = program(
    `attribute vec3 aPos; attribute vec3 aN; attribute vec3 aC; uniform mat4 uMVP;
     varying vec3 vN; varying vec3 vC; varying vec3 vP;
     void main(){ vN=aN; vC=aC; vP=aPos; gl_Position=uMVP*vec4(aPos,1.0); }`,
    common + `varying vec3 vN; varying vec3 vC; varying vec3 vP;
     void main(){
       vec3 nn = dot(vN, uEye - vP) < 0.0 ? -vN : vN;   // light both faces
       float dif = max(dot(nn, uSun), 0.0);
       vec3 sky = vec3(0.55,0.62,0.78) * (0.35 + 0.25*max(nn.y, 0.0)) + 0.06;
       vec3 c = vC * (sky + vec3(1.05,0.9,0.72) * dif * 0.95);
       float e = vignette(vP);
       gl_FragColor = vec4(fogged(c, vP) * e, e);
     }`);
  const waterProg = program(
    `attribute vec2 aXZ; uniform mat4 uMVP; varying vec3 vP;
     void main(){ vP=vec3(aXZ.x, 0.0, aXZ.y); gl_Position=uMVP*vec4(vP,1.0); }`,
    common + `varying vec3 vP; uniform float uT;
     void main(){
       vec3 v = normalize(uEye - vP);
       float w = sin(vP.x*9.0 + uT*0.8)*sin(vP.z*7.5 - uT*0.6) + 0.5*sin((vP.x+vP.z)*14.0 + uT*1.3);
       vec3 n = normalize(vec3(w*0.006, 1.0, w*0.005));
       float fres = pow(1.0 - max(dot(v, n), 0.0), 3.0);
       vec3 deep = vec3(0.1,0.22,0.29), skyc = vec3(0.5,0.56,0.64);
       vec3 h = normalize(uSun + v);
       float spec = pow(max(dot(n, h), 0.0), 400.0) * 0.6;
       vec3 c = mix(deep, skyc, min(fres, 0.7)*0.55) + spec*vec3(1.0,0.86,0.6)*0.8;
       float e = vignette(vP);
       gl_FragColor = vec4(fogged(c, vP) * e, e);
     }`);

  const landBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, landBuf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const waterBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([X0, Z0, X1, Z0, X0, Z1, X1, Z0, X1, Z1, X0, Z1]), gl.STATIC_DRAW);
  const landCount = data.length / 9;
  const L = { pos: gl.getAttribLocation(landProg, 'aPos'), n: gl.getAttribLocation(landProg, 'aN'), c: gl.getAttribLocation(landProg, 'aC') };
  const W = { xz: gl.getAttribLocation(waterProg, 'aXZ') };
  const U = p => ({ mvp: gl.getUniformLocation(p, 'uMVP'), eye: gl.getUniformLocation(p, 'uEye'), fog: gl.getUniformLocation(p, 'uFog'), sun: gl.getUniformLocation(p, 'uSun'), t: gl.getUniformLocation(p, 'uT') });
  const UL = U(landProg), UW = U(waterProg);

  // ── Matrices ──
  function persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; }
  function look(e, c) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = zz, xy = 0, xz = -zx; l = Math.hypot(xx, xz); xx /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
  }
  function mul(a, b) { const r = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s; } return r; }

  // ── Labels ──
  const markers = [...hero.querySelectorAll('.map-pin')].map((el, i) => {
    const [x, z] = geo(+el.dataset.lon, +el.dataset.lat);
    return { el, i, level: +(el.dataset.level || 1), p: [x, Math.max(ground(x, z), 0) + (+(el.dataset.lift || 0.08)), z], w: 0, h: 0 };
  });

  // ── Camera: orbit around a ground target ──
  const narrowNow = () => canvas.clientWidth / Math.max(1, canvas.clientHeight) < 0.9;
  const VIEWS = {
    overview: () => narrowNow() ? { x: -1.5, z: 0.6, d: 28.5, az: 2.45, pitch: 0.48 } : { x: -1.5, z: 0.6, d: 25.3, az: 2.45, pitch: 0.43 },
    town: () => ({ x: TX - 0.1, z: TZ, d: 2.6, az: 0.15, pitch: 0.78 }),
    lakes: () => { const [x, z] = geo(-9.545, 52.040); return { x, z, d: 8.5, az: 2.3, pitch: 0.62 }; },
    muckross: () => { const [x, z] = geo(-9.515, 52.012); return { x, z, d: 6.5, az: 2.9, pitch: 0.6 }; },
    gap: () => { const [x, z] = geo(-9.648, 52.012); return { x, z, d: 8, az: 3.05, pitch: 0.6 }; },
  };
  const cam = { ...VIEWS.overview(), off: 0, offY: 0 };
  const goal = { ...cam };
  let mapMode = false, flying = false, drift = !reduceMotion;
  function flyTo(name) {
    const v = VIEWS[name]();
    if (name !== 'overview' && narrowNow()) v.d *= 1.75; // phones see a narrower slice
    Object.assign(goal, v); flying = true; kick();
    const b = hero.querySelector(`[data-map-view="${name}"]`);
    if (b) { const row = b.parentElement; row.scrollLeft = b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2; }
  }

  // ── Interaction ──
  const pointers = new Map();
  let lastPinch = 0, lastAngle = 0, rotating = false;
  canvas.addEventListener('contextmenu', e => { if (mapMode) e.preventDefault(); });
  canvas.addEventListener('pointerdown', e => {
    if (!mapMode) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    rotating = e.button === 2 || e.shiftKey;
    flying = false; drift = false;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; lastPinch = Math.hypot(a.x - b.x, a.y - b.y); lastAngle = Math.atan2(b.y - a.y, b.x - a.x); }
  });
  canvas.addEventListener('pointermove', e => {
    if (!mapMode || !pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId), dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (lastPinch) goal.d = clampD(goal.d * lastPinch / dist);
      goal.az -= (ang - lastAngle); lastPinch = dist; lastAngle = ang;
    } else if (rotating) {
      goal.az -= dx * 0.006; goal.pitch = Math.min(1.35, Math.max(0.22, goal.pitch + dy * 0.004));
    } else pan(dx, dy);
    kick();
  });
  const up = e => { pointers.delete(e.pointerId); if (pointers.size < 2) lastPinch = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => {
    if (!mapMode) return;
    e.preventDefault(); flying = false; drift = false;
    goal.d = clampD(goal.d * Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); kick();
  }, { passive: false });
  function clampD(d) { return Math.min(32, Math.max(1.4, d)); }
  function pan(dx, dy) {
    const k = goal.d * 1.1 / canvas.clientHeight;
    const s = Math.sin(goal.az), c = Math.cos(goal.az);
    // right = (c, -s), forward (into screen) = (-s, -c)
    goal.x -= (dx * c + dy * s) * k; goal.z -= (-dx * s + dy * c) * k;
    goal.x = Math.min(10, Math.max(-12, goal.x)); goal.z = Math.min(8, Math.max(-8.5, goal.z));
  }
  addEventListener('keydown', e => {
    if (!mapMode || /input|textarea/i.test(document.activeElement.tagName)) return;
    const k = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (k) { e.preventDefault(); pan(...k); flying = false; kick(); }
    if (e.key === '+' || e.key === '=') zoom(0.75);
    if (e.key === '-' || e.key === '_') zoom(1.33);
    if (e.key === 'Escape') setMode(false);
  });
  function zoom(f) { goal.d = clampD(goal.d * f); flying = false; kick(); }

  // UI hooks (buttons in the page)
  function setMode(on, view = 'town') {
    mapMode = on;
    hero.classList.toggle('map-mode', on);
    document.documentElement.classList.toggle('map-active', on);
    if (on) { drift = false; flyTo(view); if (Math.abs(hero.getBoundingClientRect().top) > 2) scrollTo({ top: hero.offsetTop, behavior: reduceMotion ? 'auto' : 'smooth' }); }
    else { flyTo('overview'); drift = !reduceMotion; }
    hero.querySelectorAll('[data-map-view]').forEach(b => b.classList.toggle('on', on && b.dataset.mapView === view));
  }
  // Deep links: /#map, /#map-lakes, /#map-gap …
  function fromHash() {
    const m = location.hash.match(/^#map(?:-(\w+))?$/);
    if (m) setMode(true, VIEWS[m[1]] ? m[1] : 'town');
  }
  addEventListener('hashchange', fromHash);
  hero.querySelectorAll('[data-map-open]').forEach(b => b.addEventListener('click', () => setMode(true)));
  hero.querySelectorAll('[data-map-close]').forEach(b => b.addEventListener('click', () => setMode(false)));
  hero.querySelectorAll('[data-map-view]').forEach(b => b.addEventListener('click', () => {
    hero.querySelectorAll('[data-map-view]').forEach(o => o.classList.toggle('on', o === b));
    flyTo(b.dataset.mapView);
  }));
  hero.querySelectorAll('[data-map-zoom]').forEach(b => b.addEventListener('click', () => zoom(+b.dataset.mapZoom)));

  // Hero-mode parallax
  let pointerX = 0, pointerY = 0, px = 0, py = 0;
  hero.addEventListener('pointermove', e => {
    if (mapMode) return;
    const r = hero.getBoundingClientRect();
    pointerX = (e.clientX - r.left) / r.width - 0.5; pointerY = (e.clientY - r.top) / r.height - 0.5;
  });

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  }

  // ── Render loop (runs only while visible) ──
  let visible = true, running = false, t0 = performance.now(), idle = 0;
  function kick() { idle = 0; if (!running && visible) { running = true; requestAnimationFrame(frame); } }

  function frame(now) {
    resize();
    const t = (now - t0) / 1000;
    const narrow = narrowNow();
    px += (pointerX - px) * 0.04; py += (pointerY - py) * 0.04;
    if (!mapMode) {
      const o = VIEWS.overview();
      goal.x = o.x; goal.z = o.z; goal.d = o.d; goal.pitch = o.pitch - py * 0.06;
      goal.az = o.az + (drift ? Math.sin(t * 0.05) * 0.16 : 0) + px * 0.25;
    }
    goal.off = mapMode ? 0 : (narrow ? 0 : -0.42);
    goal.offY = mapMode ? 0 : (narrow ? -0.32 : 0);
    const k = flying ? 0.06 : 0.18;
    let moving = 0;
    for (const key of ['x', 'z', 'd', 'az', 'pitch', 'off', 'offY']) {
      const diff = goal[key] - cam[key]; cam[key] += diff * (key === 'd' ? k * 0.9 : k); moving += Math.abs(diff);
    }
    if (flying && moving < 0.002) flying = false;

    const asp = canvas.width / canvas.height;
    const ty = Math.max(0, ground(cam.x, cam.z)) * 0.6;
    const eye = [cam.x + Math.sin(cam.az) * Math.cos(cam.pitch) * cam.d, ty + Math.sin(cam.pitch) * cam.d, cam.z + Math.cos(cam.az) * Math.cos(cam.pitch) * cam.d];
    const proj = persp(narrow ? 0.8 : 0.62, asp, Math.max(0.02, cam.d * 0.01), 120);
    proj[8] = cam.off; proj[9] = cam.offY;
    const mvp = mul(proj, look(eye, [cam.x, ty, cam.z]));

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(landProg); gl.bindBuffer(gl.ARRAY_BUFFER, landBuf);
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
    gl.enableVertexAttribArray(L.pos); gl.vertexAttribPointer(L.pos, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(L.n); gl.vertexAttribPointer(L.n, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(L.c); gl.vertexAttribPointer(L.c, 3, gl.FLOAT, false, 36, 24);
    gl.uniformMatrix4fv(UL.mvp, false, mvp); gl.uniform3fv(UL.eye, eye); gl.uniform3fv(UL.fog, FOG); gl.uniform3fv(UL.sun, SUN);
    gl.drawArrays(gl.TRIANGLES, 0, landCount);

    gl.useProgram(waterProg); gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf);
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
    gl.enableVertexAttribArray(W.xz); gl.vertexAttribPointer(W.xz, 2, gl.FLOAT, false, 8, 0);
    gl.uniformMatrix4fv(UW.mvp, false, mvp); gl.uniform3fv(UW.eye, eye); gl.uniform3fv(UW.fog, FOG); gl.uniform3fv(UW.sun, SUN);
    gl.uniform1f(UW.t, reduceMotion ? 0 : t);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    placeLabels(mvp, narrow);
    hero.classList.add('is-3d');

    // keep animating while drifting, moving, or the water is in view; otherwise idle out
    idle = moving > 0.0005 || pointers.size ? 0 : idle + 1;
    if (visible && (drift || idle < 30 || (mapMode && !reduceMotion))) requestAnimationFrame(frame);
    else running = false;
  }

  function placeLabels(mvp, narrow) {
    const Wd = canvas.clientWidth, Ht = canvas.clientHeight;
    const zd = cam.d / (narrow ? 1.75 : 1);
    const maxLevel = !mapMode ? 1 : zd < 4 ? 3 : zd < 13 ? 2 : 1;
    const shown = [];
    for (const m of markers) {
      const [x, y, z] = m.p;
      const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12], cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13], cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
      const sx = (cx / cw * 0.5 + 0.5) * Wd, sy = (1 - (cy / cw * 0.5 + 0.5)) * Ht;
      const half = (m.w || 90) / 2;
      let on = cw > 0 && m.level <= maxLevel && sx - half > 6 && sx + half < Wd - 6 && sy > 90 && sy < Ht - (mapMode ? 110 : 60);
      if (!mapMode) on = on && !m.el.classList.contains(narrow ? 'minor' : 'x') && (narrow ? sy < Ht * 0.33 : sx - (m.w || 90) / 2 > Wd * 0.52);
      if (on) {
        if (!m.w) { m.w = m.el.firstElementChild.offsetWidth || 90; m.h = 28; }
        const box = [sx - m.w / 2 - 4, sy - 52, sx + m.w / 2 + 4, sy - 52 + m.h];
        if (shown.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) on = false;
        else shown.push(box);
      }
      m.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      m.el.classList.toggle('off', !on);
    }
  }

  const SUN = (() => { const v = [-0.55, 0.42, 0.72]; const l = Math.hypot(...v); return v.map(c => c / l); })();

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(canvas);
  addEventListener('resize', kick);
  fromHash();
  if (/[?&]instant\b/.test(location.search)) Object.assign(cam, goal); // for screenshots
  kick();
})();
