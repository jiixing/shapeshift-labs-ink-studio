// ---- gibs.js
// Bodies that break apart into the very splats they are made of. When a yokai dies its model is caught in its
// last pose, every splat placed in the world, and the lot thrown outward in clumps that crumble as they land,
// then settle as a puddle of splats and melt away. Spirits come apart upward and fade instead of falling.
const GIBS = (() => {
  const MAX = 30000;
  const px = new Float32Array(MAX), py = new Float32Array(MAX), pz = new Float32Array(MAX);
  const vx = new Float32Array(MAX), vy = new Float32Array(MAX), vz = new Float32Array(MAX);
  const cov = new Float32Array(MAX * 6), col = new Float32Array(MAX), al = new Float32Array(MAX), fl = new Float32Array(MAX);
  const t = new Float32Array(MAX), life = new Float32Array(MAX), rest = new Uint8Array(MAX), lift = new Float32Array(MAX), flat = new Float32Array(MAX);
  let n = 0, data = new Float32Array(MAX * 16), buf = null, nd = 0;
  function init() { buf = GFX.buffer(data, 0, true); }
  function hash(a, b, c) { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); }
  function kill(i) {
    n--;
    if (i === n) return;
    px[i] = px[n]; py[i] = py[n]; pz[i] = pz[n]; vx[i] = vx[n]; vy[i] = vy[n]; vz[i] = vz[n];
    cov.copyWithin(i * 6, n * 6, n * 6 + 6);
    col[i] = col[n]; al[i] = al[n]; fl[i] = fl[n]; t[i] = t[n]; life[i] = life[n]; rest[i] = rest[n]; lift[i] = lift[n]; flat[i] = flat[n];
  }
  // e: the foe, drawn once into a capture; dir: the killing blow's direction; spirit: rise and fade, no gravity
  function burst(e, dir, spirit) {
    const cap = [];
    GFX.capture(cap);
    try { drawFoe(e); } finally { GFX.capture(null); }
    let total = 0;
    for (const c of cap) total += c[0].count;
    if (!total) return;
    const keep = Math.min(1, 2600 / total);
    const cx = e.x, cy = (e.h || 1.4) * 0.5, cz = e.z;
    const dx = dir ? dir[0] : 0, dz = dir ? dir[1] : 0;
    for (const [b, M, o] of cap) {
      const d = b.data, yo = (o && o.yoff) || 0;
      for (let k = 0; k < b.count; k++) {
        if (keep < 1 && Math.random() > keep) continue;
        if (n >= MAX) kill(0);
        const q = k * 16;
        const lx = d[q], ly = d[q + 1], lz = d[q + 2];
        const x = M[0] * lx + M[4] * ly + M[8] * lz + M[12], y = M[1] * lx + M[5] * ly + M[9] * lz + M[13] + yo, z = M[2] * lx + M[6] * ly + M[10] * lz + M[14];
        // the splat's shape turned with the body: M S M^T on its 3x3
        const a = d[q + 4], ab = d[q + 5], ac = d[q + 6], bb = d[q + 8], bc = d[q + 9], cc = d[q + 10];
        const i = n++, c6 = i * 6;
        const r = [[M[0], M[4], M[8]], [M[1], M[5], M[9]], [M[2], M[6], M[10]]];
        const S = [[a, ab, ac], [ab, bb, bc], [ac, bc, cc]];
        const T = [0, 1, 2].map(u => [0, 1, 2].map(v => r[u][0] * S[0][v] + r[u][1] * S[1][v] + r[u][2] * S[2][v]));
        const C = (u, v) => T[u][0] * r[v][0] + T[u][1] * r[v][1] + T[u][2] * r[v][2];
        cov[c6] = C(0, 0); cov[c6 + 1] = C(0, 1); cov[c6 + 2] = C(0, 2); cov[c6 + 3] = C(1, 1); cov[c6 + 4] = C(1, 2); cov[c6 + 5] = C(2, 2);
        px[i] = x; py[i] = y; pz[i] = z;
        col[i] = d[q + 7]; al[i] = d[q + 3]; fl[i] = Math.floor(d[q + 11] / 16) * 16; // keep its look, drop any sway
        // clumps: splats that share a cell of the body fly together, so the body breaks into pieces first
        const CS = 0.32, gx = Math.floor(x / CS), gy = Math.floor(y / CS), gz = Math.floor(z / CS);
        const h1 = hash(gx, gy, gz), h2 = hash(gz, gx, gy), h3 = hash(gy, gz, gx);
        let ox = (gx + 0.5) * CS - cx, oy = (gy + 0.5) * CS - cy, oz = (gz + 0.5) * CS - cz;
        const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
        if (spirit) {
          const sp = 1 + h1 * 2.5;
          vx[i] = ox * sp + (Math.random() - 0.5) * 0.6; vy[i] = 0.8 + oy * sp * 0.5 + h2 * 1.5; vz[i] = oz * sp + (Math.random() - 0.5) * 0.6;
          life[i] = 0.7 + h3 * 0.7;
        } else {
          // each clump flies as one lump: its splats share a velocity with only a little spread
          // most of the body slumps where it stood; a few lumps are thrown clear by the blow
          const sp = h1 < 0.65 ? 0.35 + h1 * 1.2 : 2 + (h1 - 0.65) * 8;
          vx[i] = (ox * 0.8 + dx * 1.1) * sp + (Math.random() - 0.5) * 0.25;
          vy[i] = (0.7 + Math.max(0, oy) * 0.6 + h2 * 0.9) * sp * 0.75 + (Math.random() - 0.5) * 0.25;
          vz[i] = (oz * 0.8 + dz * 1.1) * sp + (Math.random() - 0.5) * 0.25;
          life[i] = 3.5 + h3 * 2;
        }
        t[i] = 0; rest[i] = 0; lift[i] = spirit ? 1 : 0; flat[i] = 1;
      }
    }
  }
  function update(dt) {
    for (let i = n - 1; i >= 0; i--) {
      t[i] += dt;
      if (t[i] >= life[i] || py[i] < -4) { kill(i); continue; }
      if (rest[i]) continue;
      if (lift[i]) {
        const dr = Math.exp(-2.2 * dt);
        vx[i] *= dr; vy[i] *= dr; vz[i] *= dr;
        px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
        continue;
      }
      vy[i] -= 17 * dt;
      const dr = Math.exp(-0.4 * dt);
      vx[i] *= dr; vz[i] *= dr;
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
      if (py[i] < 0.03 && vy[i] < 0 && WORLD.walkable(px[i], pz[i])) {
        // landing: a little bounce that dies quickly, spreading flat as it comes to rest
        py[i] = 0.03;
        // the lump breaks as it hits: its splats spill out a little around where it struck
        if (flat[i] === 1) { vx[i] += (Math.random() - 0.5) * 1.6; vz[i] += (Math.random() - 0.5) * 1.6; }
        vy[i] *= -0.22; vx[i] *= 0.45; vz[i] *= 0.45;
        flat[i] = Math.max(0.25, flat[i] * 0.55);
        if (Math.abs(vy[i]) < 0.5 && Math.hypot(vx[i], vz[i]) < 0.4) rest[i] = 1;
      }
    }
  }
  function flush() {
    nd = 0;
    for (let i = 0; i < n; i++) {
      const left = life[i] - t[i];
      // melt away at the end: shrink, and spirits fade first
      const k = lift[i] ? Math.max(0, Math.min(1, left / 0.5)) : Math.max(0, Math.min(1, left / 0.8));
      const s2 = k * k, f = flat[i], q = nd * 16, c6 = i * 6;
      data[q] = px[i]; data[q + 1] = py[i] - (1 - k) * 0.03; data[q + 2] = pz[i]; data[q + 3] = lift[i] ? Math.min(al[i], 0.95) * k : al[i];
      data[q + 4] = cov[c6] * s2 * (2 - f); data[q + 5] = cov[c6 + 1] * s2; data[q + 6] = cov[c6 + 2] * s2 * (2 - f);
      data[q + 7] = col[i]; data[q + 8] = cov[c6 + 3] * s2 * f * f; data[q + 9] = cov[c6 + 4] * s2 * f; data[q + 10] = cov[c6 + 5] * s2 * (2 - f);
      data[q + 11] = fl[i]; data[q + 12] = 0; data[q + 13] = 0; data[q + 14] = 0; data[q + 15] = 0;
      nd++;
    }
    GFX.update(buf, data, nd);
  }
  function draw() { if (nd) GFX.draw(buf, {}); }
  function clear() { n = 0; nd = 0; }
  return { init, burst, update, flush, draw, clear, get count() { return n; } };
})();

