// ---- fx.js
// Effects made of splats: particles, ground decals (telegraphs, shadows), slash arcs. Plus floating text and screen shake.
const FX = (() => {
  const MAXP = 9000, MAXD = 6000;
  const P = []; // particles
  let pdata = new Float32Array(MAXP * 16), ddata = new Float32Array(MAXD * 16);
  let pbuf = null, dbuf = null, np = 0, nd = 0;
  const texts = [];
  const stains = [], waves = [];
  let shake = 0, shakeT = 0;
  const PCOL = PALETTE.map(h => ((h >> 16) & 255) + ((h >> 8) & 255) * 256 + (h & 255) * 65536);
  function init() {
    pbuf = GFX.buffer(pdata, 0, true);
    dbuf = GFX.buffer(ddata, 0, true);
  }
  // o: x,y,z, vx,vy,vz, life, size, col (palette index or array), g (gravity), drag, em, shrink, flat, grow
  function spawn(o) {
    if (P.length >= MAXP) P.shift();
    o.t = 0;
    o.life = o.life || 0.5;
    o.vx = o.vx || 0; o.vy = o.vy || 0; o.vz = o.vz || 0;
    o.g = o.g ?? 0;
    o.drag = o.drag ?? 1;
    o.size = o.size || 0.08;
    o.em = o.em ?? true;
    P.push(o);
    return o;
  }
  function burst(x, y, z, n, o) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = (Math.random() - 0.3) * (o.up ?? 1.2), sp = (o.speed || 4) * (0.3 + Math.random() * 0.7);
      const c = Array.isArray(o.col) ? o.col[(Math.random() * o.col.length) | 0] : o.col;
      spawn({ x, y, z, vx: Math.cos(a) * sp, vy: e * sp + (o.vy || 0), vz: Math.sin(a) * sp, life: (o.life || 0.5) * (0.6 + Math.random() * 0.6), size: (o.size || 0.07) * (0.6 + Math.random() * 0.8), col: c, g: o.g ?? 9, drag: o.drag ?? 2, em: o.em ?? true, shrink: o.shrink ?? true, floor: o.floor ?? true });
    }
  }
  function put(arr, k, x, y, z, s, sy, col, al, flags) {
    const q = k * 16;
    arr[q] = x; arr[q + 1] = y; arr[q + 2] = z; arr[q + 3] = al;
    arr[q + 4] = s * s; arr[q + 5] = 0; arr[q + 6] = 0; arr[q + 7] = PCOL[col] ?? col;
    arr[q + 8] = sy * sy; arr[q + 9] = 0; arr[q + 10] = s * s; arr[q + 11] = flags;
    arr[q + 12] = arr[q + 13] = arr[q + 14] = arr[q + 15] = 0;
  }
  // an ellipsoid splat: radius s across, half-length L along the particle's velocity
  function putStreak(arr, k, p, s, L, col, al) {
    const v = Math.hypot(p.vx, p.vy, p.vz), ux = p.vx / v, uy = p.vy / v, uz = p.vz / v;
    const a = s * s, b = L * L - a;
    const q = k * 16;
    arr[q] = p.x; arr[q + 1] = p.y; arr[q + 2] = p.z; arr[q + 3] = al;
    arr[q + 4] = a + b * ux * ux; arr[q + 5] = b * ux * uy; arr[q + 6] = b * ux * uz; arr[q + 7] = PCOL[col] ?? col;
    arr[q + 8] = a + b * uy * uy; arr[q + 9] = b * uy * uz; arr[q + 10] = a + b * uz * uz; arr[q + 11] = p.em ? 32 : 0;
    arr[q + 12] = arr[q + 13] = arr[q + 14] = arr[q + 15] = 0;
  }
  // ---- fire: tongues of flame that rise, curl and cool from white to red to smoke, with embers and a little smoke
  const FIRE = [20, 19, 18, 43, 13, 12, 11], FIRE_CORE = [20, 19, 19, 18, 43, 13], FIRE_SKIN = [18, 43, 43, 13, 12, 11];
  function flame(x, y, z, size, o) {
    o = o || {};
    const s = size || 0.12;
    // one tongue of flame: a handful of tiny embers rising from a ring at its base and drawn in toward a tip,
    // stretched as they climb, so together they make the flame's shape rather than any one of them being seen
    const n = Math.max(8, Math.round(s * 170));
    const life = 0.24 + Math.random() * 0.14, h = s * (2.5 + Math.random() * 3.5);
    // the tip leans and wanders, so neighbouring tongues flicker apart instead of stacking into a ball
    const lean = s * 1.1, tx = x + (Math.random() - 0.5) * lean + (o.vx || 0) * 0.1, tz = z + (Math.random() - 0.5) * lean + (o.vz || 0) * 0.1;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, u = Math.sqrt(Math.random()), r = u * s;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const l = life * (0.6 + Math.random() * 0.6), inner = u < 0.45;
      // a hot core only at the heart; the skin of the flame is orange going to red
      spawn({ x: px, y: y + Math.random() * s * 0.3, z: pz, vx: (tx - px) / l, vy: h / l * (0.6 + Math.random() * 0.6), vz: (tz - pz) / l, g: 0, drag: 0, life: l, size: s * (inner ? 0.16 + Math.random() * 0.08 : 0.2 + Math.random() * 0.1), col: inner ? FIRE_CORE : FIRE_SKIN, em: true, shrink: true, streak: 0.008 });
    }
    if (Math.random() < 0.15) spawn({ x, y: y + h * 0.6, z, vx: (Math.random() - 0.5) * 1.2, vy: 1.2 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.2, g: -0.5, drag: 1, life: 0.5 + Math.random() * 0.4, size: 0.008, col: [20, 19, 43, 13], em: true, streak: 0.01, sway: Math.random() * 6 });
    // smoke: a few faint wisps above the tip
    if (Math.random() < (o.smoke ?? 0.12)) for (let i = 0; i < 4; i++) spawn({ x: tx + (Math.random() - 0.5) * s, y: y + h * (0.9 + Math.random() * 0.4), z: tz + (Math.random() - 0.5) * s, vx: (Math.random() - 0.5) * 0.3, vy: 0.8 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.3, drag: 1.5, life: 0.8, size: s * 0.25, grow: 1.4, col: [3, 2, 1], em: false, alpha: 0.25, fade: true });
  }
  // ---- water: drops thrown in a spray that stretch as they fly and leave ripples where they land, foam, and fine mist
  const WATER = [26, 25, 44, 24, 23];
  function splash(x, y, z, n, o) {
    o = o || {};
    const sp = o.speed || 4, dx = o.dx || 0, dz = o.dz || 0;
    for (let i = 0; i < n * 2; i++) {
      const a = Math.random() * 6.283, r = 0.3 + Math.random() * 0.7;
      spawn({ x, y, z, vx: Math.cos(a) * sp * r + dx * sp, vy: (o.up ?? 3) * (0.5 + Math.random()), vz: Math.sin(a) * sp * r + dz * sp, g: 13, drag: 0.6, life: 0.45 + Math.random() * 0.3, size: (o.size || 0.045) * 0.3 * (0.5 + Math.random() * 0.8), col: WATER, em: true, streak: 0.006, floor: false, splashOn: Math.random() < 0.35 });
    }
    // fine mist: many tiny droplets hanging in the air, never one big blob
    for (let i = 0; i < n * 0.6; i++) spawn({ x: x + (Math.random() - 0.5) * 0.4, y: y + Math.random() * 0.4, z: z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 0.8 + dx * 1.5, vy: 0.3 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 0.8 + dz * 1.5, g: 0.5, drag: 2.5, life: 0.5 + Math.random() * 0.4, size: 0.014 + Math.random() * 0.01, col: [26, 25, 44], em: true, alpha: 0.6, fade: true });
    if (o.ring !== false) wave(x, z, 0.15, o.ringR || 1.1, 0.5, [26, 25, 44], { width: 0.05 });
  }
  // a single drop falling from something wet
  function drip(x, y, z) {
    spawn({ x, y, z, vx: 0, vy: -0.5, vz: 0, g: 9, drag: 0.2, life: 0.5, size: 0.014, col: [26, 25, 44], em: true, streak: 0.025, splashOn: true });
  }
  // per-frame ground marks
  function decal(x, z, s, col, al, em) {
    if (nd >= MAXD) return;
    put(ddata, nd++, x, 0.04, z, s, 0.01, col, al ?? 1, em === false ? 0 : 32);
  }
  function shadow(x, z, r) {
    if (nd >= MAXD) return;
    // a dark flat blot of several splats
    put(ddata, nd++, x, 0.03, z, r * 0.62, 0.01, 47, 0.75, 32);
  }
  function ring(x, z, r, col, fill, em) {
    const n = Math.max(10, Math.ceil(r * 14));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      decal(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.07, col, 1, em);
    }
    if (fill > 0) {
      const rr = r * Math.min(1, fill);
      const m = Math.max(6, Math.ceil(rr * 10));
      for (let i = 0; i < m; i++) {
        const a = (i / m) * 6.283;
        decal(x + Math.cos(a) * rr, z + Math.sin(a) * rr, 0.06, col, 1, em);
      }
      // sparse fill
      const k = Math.ceil(r * r * 3);
      for (let i = 0; i < k; i++) {
        const a = i * 2.39996, d = Math.sqrt((i + 0.5) / k) * r;
        decal(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.08, col, 0.35, em);
      }
    }
  }
  // a rectangle telegraph from (x,z) along (dx,dz), length L, half-width w
  function lane(x, z, dx, dz, L, w, col, fill) {
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const px = -dz, pz = dx;
    const n = Math.ceil(L * 6);
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * L;
      for (const s of [-1, 1]) decal(x + dx * t + px * w * s, z + dz * t + pz * w * s, 0.07, col);
      if (fill && t < L * fill) for (let k = -1; k <= 1; k++) if ((i + k) % 2 === 0) decal(x + dx * t + px * w * k * 0.5, z + dz * t + pz * w * k * 0.5, 0.08, col, 0.35);
    }
  }
  // a sword arc of light: centre, facing angle, radius, sweep from a0 to a1 relative
  function arc(x, y, z, ang, r0, r1, a0, a1, cols, life) {
    const n = Math.ceil(Math.abs(a1 - a0) * r1 * 8);
    for (let i = 0; i <= n; i++) {
      const a = ang + a0 + (a1 - a0) * (i / n);
      const t = i / n;
      for (let k = 0; k < 4; k++) {
        const rr = r0 + (r1 - r0) * (0.35 + 0.65 * (k / 3));
        spawn({ x: x + Math.sin(a) * rr, y: y + (Math.random() - 0.5) * 0.08, z: z + Math.cos(a) * rr, life: (life || 0.14) * (0.6 + t * 0.8), size: (0.1 + 0.05 * t) * (k === 3 ? 0.8 : 1), col: cols[Math.min(cols.length - 1, 3 - k)], em: true, shrink: true, delay: t * 0.04 });
      }
    }
  }
  // marks left on the floor that fade: ink, scorch, water
  function stain(x, z, size, col, life) {
    if (!WORLD.walkable(x, z)) return;
    if (stains.length > 700) stains.shift();
    stains.push({ x, z, size, col, life: life || 4, t: 0 });
  }
  // an expanding ring on the ground
  function wave(x, z, r0, r1, life, col, o) {
    if (waves.length > 160) return;
    waves.push(Object.assign({ x, z, r0, r1, life, col, t: 0 }, o || {}));
  }
  // bright sparks thrown along a direction
  function sparks(x, y, z, dx, dz, n, cols) {
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(dx, dz) + (Math.random() - 0.5) * 1.8, sp = 6 + Math.random() * 9;
      spawn({ x, y, z, vx: Math.sin(a) * sp, vy: (Math.random() - 0.2) * 5, vz: Math.cos(a) * sp, life: 0.18 + Math.random() * 0.15, size: 0.035 + Math.random() * 0.03, col: cols || [20, 19, 8], em: true, drag: 5, g: 10, shrink: true, streak: 0.022 });
    }
  }
  // ink spatter: droplets that fly, fall, and stain where they land
  function ink(x, y, z, dx, dz, n, cols) {
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(dx, dz) + (Math.random() - 0.5) * 1.4, sp = 2 + Math.random() * 5;
      spawn({ x, y, z, vx: Math.sin(a) * sp, vy: 1 + Math.random() * 3, vz: Math.cos(a) * sp, life: 0.7, size: 0.035 + Math.random() * 0.035, col: cols || [47, 35, 46], em: false, drag: 1, g: 14, shrink: false, stainOn: true });
    }
  }
  function text(x, y, z, s, color, big) {
    let stack = 0;
    for (const t of texts) if (t.t < 0.4 && Math.hypot(t.x - x, t.z - z) < 1.2) stack++;
    texts.push({ x: x + (Math.random() - 0.5) * 0.5, y: y + stack * 0.45, z, s: String(s), color, t: 0, life: big ? 1.1 : 0.8, big, vx: (Math.random() - 0.5) * 0.6 });
  }
  function kick(a) {
    shake = Math.max(shake, a * (SETTINGS.shake / 100));
  }
  function update(dt) {
    np = 0;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += dt;
      if (p.t >= p.life) { P.splice(i, 1); continue; }
      p.vy -= p.g * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.stainOn && p.y < 0.06 && p.vy < 0) {
        stain(p.x, p.z, p.size * (p.stainK || 1.3), Array.isArray(p.col) ? p.col[0] : p.col, p.stainLife || 1.8 + Math.random() * 1.2);
        P.splice(i, 1);
        continue;
      }
      if (p.splashOn && p.y < 0.06 && p.vy < 0) {
        if (WORLD.walkable(p.x, p.z)) wave(p.x, p.z, 0.04, 0.35, 0.35, [26, 25], { width: 0.03 });
        P.splice(i, 1);
        continue;
      }
      if (p.floor && p.y < 0.05 && WORLD.walkable(p.x, p.z)) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      if (p.sway !== undefined) { p.x += Math.sin(p.t * 2 + p.sway) * dt * 0.5; p.z += Math.cos(p.t * 1.7 + p.sway) * dt * 0.4; }
      if (p.floor && p.y <= 0.06 && p.g === 0) p.vy = 0;
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      texts[i].t += dt;
      if (texts[i].t > texts[i].life) texts.splice(i, 1);
    }
    for (let i = stains.length - 1; i >= 0; i--) { stains[i].t += dt; if (stains[i].t > stains[i].life) stains.splice(i, 1); }
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.t += dt;
      if (w.t > w.life) { waves.splice(i, 1); continue; }
      const k = w.t / w.life, e = 1 - Math.pow(1 - k, 2.2);
      const r = w.r0 + (w.r1 - w.r0) * e;
      if (w.dust && Math.random() < 0.8) {
        const a = Math.random() * 6.283;
        spawn({ x: w.x + Math.cos(a) * r, y: 0.1, z: w.z + Math.sin(a) * r, vx: Math.cos(a) * 2, vz: Math.sin(a) * 2, vy: 1.2, life: 0.35, size: 0.06, col: w.dust, em: false, g: 3 });
      }
    }
    shakeT += dt;
    shake *= Math.exp(-dt * 9);
  }
  function shakeOffset() {
    if (shake < 0.01) return [0, 0];
    return [Math.sin(shakeT * 61) * shake, Math.cos(shakeT * 47) * shake];
  }
  // write particles into the GPU buffer; decals are added during the frame and flushed here
  function flush() {
    groundMarks();
    np = 0;
    for (const p of P) {
      if (p.delay > 0) continue;
      if (np >= MAXP) break;
      const f = p.t / p.life;
      let s = p.size * (p.shrink ? 1 - f * 0.85 : 1) * (p.grow ? 1 + f * p.grow : 1);
      const col = Array.isArray(p.col) ? p.col[Math.min(p.col.length - 1, Math.floor(f * p.col.length))] : p.col;
      const al = p.fade ? (p.alpha ?? 1) * (1 - f) : p.alpha ?? 2;
      if (p.streak) {
        // stretched along its motion: drops, sparks and embers read as streaks, not dots
        const v = Math.hypot(p.vx, p.vy, p.vz);
        if (v > 0.01) { putStreak(pdata, np++, p, s, s + v * p.streak, col, al); continue; }
      }
      put(pdata, np++, p.x, p.y, p.z, s, p.flat ? 0.01 : s, col, al, p.em ? 32 : 0);
    }
    GFX.update(pbuf, pdata, np);
    GFX.update(dbuf, ddata, nd);
  }
  // stains and waves become decals each frame
  function groundMarks() {
    for (const st of stains) {
      const f = 1 - st.t / st.life;
      decal(st.x, st.z, st.size * (0.7 + 0.3 * f), st.col, 0.25 + 0.45 * f, false);
    }
    for (const w of waves) {
      const k = w.t / w.life, e = 1 - Math.pow(1 - k, 2.2);
      const r = w.r0 + (w.r1 - w.r0) * e;
      const n = Math.max(12, Math.ceil(r * 16));
      const cols = Array.isArray(w.col) ? w.col : [w.col];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283;
        const c = cols[Math.floor((i * 7) % cols.length)];
        decal(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r, (w.width || 0.1) * (1 - k * 0.6), c, 1 - k * 0.5, true);
        if (w.thick) decal(w.x + Math.cos(a) * r * 0.93, w.z + Math.sin(a) * r * 0.93, (w.width || 0.1) * 0.7 * (1 - k), cols[0], 0.6 - k * 0.5, true);
      }
    }
  }
  function drawDecals() {
    GFX.draw(dbuf, { bias: 0.006, noDepth: true });
    nd = 0;
  }
  function drawParticles() {
    GFX.draw(pbuf, { soft: true });
  }
  function clear() {
    P.length = 0;
    texts.length = 0;
    stains.length = 0;
    waves.length = 0;
    nd = 0;
  }
  return { init, spawn, burst, flame, splash, drip, FIRE, WATER, decal, stain, wave, sparks, ink, shadow, ring, lane, arc, text, texts, kick, update, flush, drawDecals, drawParticles, shakeOffset, clear, PCOL, get count() { return P.length; } };
})();

