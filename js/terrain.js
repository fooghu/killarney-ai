/* killarney.ai — 3D hero landscape.
   A stylised low-poly relief of the Killarney valley, laid out from real
   coordinates (1 unit = 1 km). Plain WebGL, no library. If WebGL is missing
   the hero simply keeps its photo. */
(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  if (!canvas) return;
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, powerPreference: 'low-power' });
  if (!gl) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Geography: lon/lat → km, north is −z ──
  const LON0 = -9.60, LAT0 = 52.015;
  const geo = (lon, lat) => [(lon - LON0) * 68.5, -(lat - LAT0) * 111];

  const peaks = [ // [lon, lat, height km, spread km]
    // MacGillycuddy's Reeks ridge, west to east
    [-9.82, 51.995, 0.85, 1.7], [-9.78, 51.997, 0.95, 1.5], [-9.742, 51.999, 1.04, 1.3],
    [-9.72, 52.004, 0.98, 1.2], [-9.70, 52.010, 0.88, 1.2], [-9.685, 52.018, 0.75, 1.1],
    [-9.668, 52.028, 0.52, 1.0],
    [-9.625, 52.012, 0.83, 1.4],  // Purple Mountain
    [-9.612, 52.033, 0.73, 1.2],  // Tomies
    [-9.585, 51.972, 0.56, 1.3],  // Shehy
    [-9.500, 51.988, 0.54, 1.2],  // Torc Mountain
    [-9.482, 51.958, 0.84, 1.8],  // Mangerton
    [-9.455, 51.975, 0.55, 1.5],
    [-9.66, 51.950, 0.70, 2.2],   // hills south of Black Valley
    [-9.74, 51.960, 0.80, 2.0],
    [-9.548, 52.074, 0.13, 1.0],  // Aghadoe hill
  ];
  const P = peaks.map(([lon, lat, h, s]) => { const [x, z] = geo(lon, lat); return { x, z, h, s }; });

  const lakes = [ // [lon, lat, rx km, rz km, rotation]
    [-9.570, 52.045, 3.4, 2.1, -0.25],  // Lough Leane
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

  const EXAG = 1.7, WATER = 0.0;
  function lakeMask(x, z) {
    let m = 0;
    const wob = (fbm(x * 0.9 + 9, z * 0.9 - 4) - 0.5) * 0.5;
    for (const L of lakes) {
      const dx = x - L.x, dz = z - L.z;
      const u = (dx * L.c - dz * L.s) / L.rx, v = (dx * L.s + dz * L.c) / L.rz;
      const d = Math.sqrt(u * u + v * v) + wob;
      m = Math.max(m, 1 - smooth(0.82, 1.05, d));
    }
    return m;
  }
  function smooth(a, b, t) { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); }

  function height(x, z) {
    let h = 0.04 + fbm(x * 0.35, z * 0.35) * 0.09;
    for (const p of P) {
      const d2 = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.s * p.s);
      h += p.h * Math.exp(-d2 * 0.9) * (0.8 + 0.4 * fbm(x * 1.3 + p.x, z * 1.3));
    }
    h += (fbm(x * 1.6 + 3, z * 1.6) - 0.5) * 0.06 * (0.3 + h);
    // Innisfallen island
    const [ix, iz] = geo(-9.552, 52.050);
    const isl = Math.exp(-((x - ix) ** 2 + (z - iz) ** 2) / 0.08) * 0.09;
    const m = lakeMask(x, z);
    h = h * (1 - m) + (-0.05 + isl) * m;
    return h * EXAG;
  }

  // ── Colours by height (km × EXAG) and slope ──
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
    const j = (hash(x * 13, z * 7) - 0.5) * 0.05;
    return [c[0] + j, c[1] + j, c[2] + j];
  }

  // ── Mesh: low-poly grid, flat shaded ──
  const X0 = -14, X1 = 12, Z0 = -10, Z1 = 10;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const NX = small ? 90 : 130, NZ = Math.round(NX * (Z1 - Z0) / (X1 - X0));
  const grid = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const jx = (i > 0 && i < NX) ? (hash(i, j) - 0.5) * 0.45 : 0, jz = (j > 0 && j < NZ) ? (hash(j, i) - 0.5) * 0.45 : 0;
    const x = X0 + (i + jx) * (X1 - X0) / NX, z = Z0 + (j + jz) * (Z1 - Z0) / NZ;
    grid.push([x, height(x, z), z]);
  }
  const data = new Float32Array(NX * NZ * 6 * 9);
  let o = 0;
  function tri(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3, cz = (a[2] + b[2] + c[2]) / 3;
    const col = colour(cy, ny, cx, cz);
    for (const p of [a, b, c]) { data.set(p, o); data.set([nx, ny, nz], o + 3); data.set(col, o + 6); o += 9; }
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = grid[j * (NX + 1) + i], b = grid[j * (NX + 1) + i + 1], c = grid[(j + 1) * (NX + 1) + i], d = grid[(j + 1) * (NX + 1) + i + 1];
    if ((i + j) & 1) { tri(a, c, b); tri(b, c, d); } else { tri(a, c, d); tri(a, d, b); }
  }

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
    vec3 fogged(vec3 c, vec3 p){ float d = length(p - uEye); float f = smoothstep(18.0, 48.0, d); return mix(c, uFog, f); }`;
  const terrainProg = program(
    `attribute vec3 aPos; attribute vec3 aN; attribute vec3 aC; uniform mat4 uMVP;
     varying vec3 vN; varying vec3 vC; varying vec3 vP;
     void main(){ vN=aN; vC=aC; vP=aPos; gl_Position=uMVP*vec4(aPos,1.0); }`,
    common + `varying vec3 vN; varying vec3 vC; varying vec3 vP;
     void main(){
       float dif = max(dot(vN, uSun), 0.0);
       vec3 sky = vec3(0.55,0.62,0.78) * (0.35 + 0.25*vN.y);
       vec3 c = vC * (sky + vec3(1.05,0.9,0.72) * dif * 0.95);
       float edge = 1.0 - smoothstep(0.72, 0.98, length((vP.xz - vec2(-1.0, 0.0)) / vec2(13.0, 10.0)));
       gl_FragColor = vec4(fogged(c, vP) * edge, edge);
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
       float edge = 1.0 - smoothstep(0.72, 0.98, length((vP.xz - vec2(-1.0, 0.0)) / vec2(13.0, 10.0)));
       gl_FragColor = vec4(fogged(c, vP) * edge, edge);
     }`);

  const tBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tBuf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const wBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, wBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([X0, Z0, X1, Z0, X0, Z1, X1, Z0, X1, Z1, X0, Z1]), gl.STATIC_DRAW);
  const vertCount = o / 9;

  // ── Matrices ──
  function persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; }
  function look(e, c) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = zz, xy = 0, xz = -zx; l = Math.hypot(xx, xz); xx /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
  }
  function mul(a, b) { const r = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s; } return r; }

  // ── Place markers (HTML, positioned each frame) ──
  const markers = [...document.querySelectorAll('.map-pin')].map(el => {
    const [x, z] = geo(+el.dataset.lon, +el.dataset.lat);
    return { el, p: [x, Math.max(height(x, z), 0) + 0.12, z] };
  });

  const sun = (() => { const v = [-0.55, 0.42, 0.72]; const l = Math.hypot(...v); return v.map(c => c / l); })();
  const target = [-1.5, 0.1, 0.6];
  let pointerX = 0, pointerY = 0, px = 0, py = 0;
  const hero = canvas.parentElement;
  hero.addEventListener('pointermove', e => {
    const r = hero.getBoundingClientRect();
    pointerX = (e.clientX - r.left) / r.width - 0.5; pointerY = (e.clientY - r.top) / r.height - 0.5;
  });

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  }

  let visible = true, t0 = performance.now();
  function frame(now) {
    resize();
    const t = reduceMotion ? 0 : (now - t0) / 1000;
    px += (pointerX - px) * 0.04; py += (pointerY - py) * 0.04;
    const asp = canvas.width / canvas.height;
    const az = 2.45 + Math.sin(t * 0.05) * 0.16 + px * 0.25;  // camera sits north-east, over the town
    const narrow = asp < 0.9;
    const r = narrow ? 25 : 23, ht = (narrow ? 13 : 10.5) - py * 1.5;
    const eye = [target[0] + Math.sin(az) * r, ht, target[2] + Math.cos(az) * r];
    const proj = persp(narrow ? 0.8 : 0.62, asp, 0.1, 120);
    proj[8] = narrow ? 0 : -0.42;   // shift the landscape right, clear of the headline
    proj[9] = narrow ? -0.32 : 0;   // on phones, lift it into the top half
    const mvp = mul(proj, look(eye, target));

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    for (const [prog, buf, setup, count] of [
      [terrainProg, tBuf, p => {
        const s = 36; let a;
        a = gl.getAttribLocation(p, 'aPos'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, s, 0);
        a = gl.getAttribLocation(p, 'aN'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, s, 12);
        a = gl.getAttribLocation(p, 'aC'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, s, 24);
      }, vertCount],
      [waterProg, wBuf, p => {
        const a = gl.getAttribLocation(p, 'aXZ'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 8, 0);
        gl.uniform1f(gl.getUniformLocation(p, 'uT'), t);
      }, 6],
    ]) {
      gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      for (let i = 0; i < 3; i++) gl.disableVertexAttribArray(i);
      setup(prog);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uMVP'), false, mvp);
      gl.uniform3fv(gl.getUniformLocation(prog, 'uEye'), eye);
      gl.uniform3fv(gl.getUniformLocation(prog, 'uFog'), FOG);
      gl.uniform3fv(gl.getUniformLocation(prog, 'uSun'), sun);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    }

    const W = canvas.clientWidth, H = canvas.clientHeight;
    for (const m of markers) {
      const [x, y, z] = m.p;
      const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12], cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13], cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
      const sx = (cx / cw * 0.5 + 0.5) * W, sy = (1 - (cy / cw * 0.5 + 0.5)) * H;
      const clearOfText = narrow ? sy < H * 0.42 : sx > W * 0.47;
      const on = cw > 0 && clearOfText && sx > 10 && sx < W - 10 && sy > 90 && sy < H - 60;
      m.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      m.el.classList.toggle('off', !on);
    }
    hero.classList.add('is-3d');
    if (visible && !reduceMotion) requestAnimationFrame(frame);
  }

  new IntersectionObserver(([e]) => {
    const was = visible; visible = e.isIntersecting;
    if (visible && !was && !reduceMotion) requestAnimationFrame(frame);
  }).observe(canvas);
  addEventListener('resize', () => { if (reduceMotion) requestAnimationFrame(frame); });
  requestAnimationFrame(frame);
})();
