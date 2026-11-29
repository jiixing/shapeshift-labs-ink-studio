// ---- world.js
// Chambers: a floating platform of baked tiles over the abyss, its stones and lanterns, and the torii gates out.
// All static splats of a chamber are merged into one GPU buffer with bakeInto.
const WORLD = (() => {
  const TS = 2; // tile size
  let room = null;
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // kind: 'combat' | 'boss' | 'shop' | 'spring' | 'reward' | 'start'
  function generate(o) {
    const R = rng(o.seed);
    const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
    const bio = BIOMES[o.biome];
    let N, Mz;
    if (o.kind === 'boss') N = Mz = 12;
    else if (o.kind === 'combat') { N = ri(8, 11); Mz = ri(8, 11); }
    else { N = 6; Mz = 6; }
    const g = new Uint8Array(N * Mz).fill(1);
    const at = (i, j) => (i < 0 || j < 0 || i >= N || j >= Mz ? 0 : g[i * Mz + j]);
    const set = (i, j, v) => { if (i >= 0 && j >= 0 && i < N && j < Mz) g[i * Mz + j] = v; };
    if (o.kind === 'combat') {
      // bite rectangles out of the left and right corners and the edges, never the top or bottom corner
      for (let k = 0; k < ri(2, 4); k++) {
        const w = ri(1, 3), h = ri(1, 3);
        const side = ri(0, 3);
        let i0, j0;
        if (side === 0) { i0 = N - w; j0 = 0; }
        else if (side === 1) { i0 = 0; j0 = Mz - h; }
        else if (side === 2) { i0 = ri(2, N - 3); j0 = R() < 0.5 ? 0 : Mz - h; }
        else { i0 = R() < 0.5 ? 0 : N - w; j0 = ri(2, Mz - 3); }
        for (let i = i0; i < i0 + w; i++) for (let j = j0; j < j0 + h; j++) if (i + j > 1 && i + j < N + Mz - 4) set(i, j, 0);
      }
      // pits or pools inside
      for (let k = 0; k < ri(0, 2); k++) {
        const i0 = ri(2, N - 4), j0 = ri(2, Mz - 4), w = ri(1, 2), h = ri(1, 2);
        if (Math.abs(i0 - N / 2) < 1.5 && Math.abs(j0 - Mz / 2) < 1.5) continue;
        for (let i = i0; i < i0 + w; i++) for (let j = j0; j < j0 + h; j++) set(i, j, bio.water ? 2 : 0);
      }
    }
    if (o.kind === 'boss' && o.biome === 1) {
      // the serpent's pool at the top
      for (let i = 1; i < 5; i++) for (let j = 1; j < 5; j++) if ((i - 2.5) ** 2 + (j - 2.5) ** 2 < 4.5) set(i, j, 2);
    }
    // keep what is joined to the entry
    const seen = new Uint8Array(N * Mz), st = [[N - 1, Mz - 1]];
    while (st.length) {
      const [i, j] = st.pop();
      if (at(i, j) !== 1 || seen[i * Mz + j]) continue;
      seen[i * Mz + j] = 1;
      st.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    for (let k = 0; k < N * Mz; k++) if (g[k] === 1 && !seen[k]) g[k] = 0;
    const ox = -N, oz = -Mz; // centre the platform on the origin
    const center = (i, j) => [ox + i * TS + 1, oz + j * TS + 1];
    const r = { kind: o.kind, biome: o.biome, N, M: Mz, g, ox, oz, at, center, props: [], doors: [], lights: [], deco: [] };
    // exits: edges facing -x or -z near the top corner
    const slots = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < Mz; j++) {
      if (at(i, j) !== 1) continue;
      const [cx, cz] = center(i, j);
      if (!at(i, j - 1)) slots.push({ i, j, x: cx, z: cz - 1, yaw: 0, nx: 0, nz: -1, score: i + j + R() * 0.5 });
      if (!at(i - 1, j)) slots.push({ i, j, x: cx - 1, z: cz, yaw: Math.PI / 2, nx: -1, nz: 0, score: i + j + R() * 0.5 });
    }
    slots.sort((a, b) => a.score - b.score);
    const want = o.doors || 0;
    for (const s of slots) {
      if (r.doors.length >= want) break;
      if (s.score > N * 0.9 + Mz * 0.9) break;
      if (r.doors.some(d => Math.hypot(d.x - s.x, d.z - s.z) < 5.5)) continue;
      r.doors.push(s);
    }
    // entry: the bottom corner
    const [ex, ez] = center(N - 1, Mz - 1);
    r.entry = [ex - 0.5, ez - 0.5];
    // props
    const taken = new Set();
    const busy = (i, j) => taken.has(i * 100 + j);
    r.doors.forEach(d => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) taken.add((d.i + a) * 100 + d.j + b); });
    for (let a = -2; a <= 0; a++) for (let b = -2; b <= 0; b++) taken.add((N - 1 + a) * 100 + Mz - 1 + b);
    const free = () => {
      for (let t = 0; t < 40; t++) {
        const i = ri(0, N - 1), j = ri(0, Mz - 1);
        if (at(i, j) === 1 && !busy(i, j)) return [i, j];
      }
      return null;
    };
    const SOLID = { toro: 0.45, grave: 0.4, pillar: 0.5, boulder: 0.75, jizo: 0.3, tree: 0.35, soulpost: 0.3, brazier: 0.45, redpillar: 0.35, andon: 0.25 };
    const nProps = o.kind === 'combat' ? ri(4, 7) : o.kind === 'boss' ? 6 : 3;
    for (let k = 0; k < nProps; k++) {
      const c = free();
      if (!c) break;
      const name = bio.props[ri(0, bio.props.length - 1)];
      if (o.kind === 'boss' && SOLID[name] && Math.abs(c[0] - N / 2) < 3.5 && Math.abs(c[1] - Mz / 2) < 3.5) continue;
      const [cx, cz] = center(c[0], c[1]);
      const x = cx + (R() - 0.5) * 0.9, z = cz + (R() - 0.5) * 0.9;
      // never leave a gap between two stones too narrow to walk through
      if (SOLID[name]) {
        // nor between a stone and the edge: solid props keep a full stride of floor all round them
        const cl = SOLID[name] + 1.0;
        let tight = false;
        for (let k = 0; k < 8 && !tight; k++) { const a = (k / 8) * Math.PI * 2, px = x + Math.cos(a) * cl, pz = z + Math.sin(a) * cl; if (at(Math.floor((px - ox) / 2), Math.floor((pz - oz) / 2)) !== 1) tight = true; }
        if (tight) continue;
      }
      if (SOLID[name] && r.props.some(p => p.r && Math.hypot(p.x - x, p.z - z) < p.r + SOLID[name] + 1.1)) continue;
      if (SOLID[name]) {
        taken.add(c[0] * 100 + c[1]);
        r.props.push({ model: name, x, z, yaw: name === 'toro' || name === 'grave' || name === 'jizo' ? 0 : R() * 6.28, r: SOLID[name] });
      } else r.deco.push({ model: name, x, z, yaw: R() * 6.28 });
      if (PROP_LIGHT[name]) r.lights.push({ p: [x, PROP_LIGHT[name].y, z], r: PROP_LIGHT[name].r, c: PROP_LIGHT[name].c, i: PROP_LIGHT[name].i, flick: R() * 6 });
    }
    // lights along the rim, so every chamber has pools of colour at its edges
    const rim = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < Mz; j++) if (at(i, j) === 1 && !busy(i, j) && (!at(i + 1, j) || !at(i, j + 1) || !at(i - 1, j) || !at(i, j - 1))) rim.push([i, j]);
    const nRim = o.kind === 'boss' ? 6 : o.kind === 'combat' ? ri(3, 5) : 4;
    for (let k = 0; k < nRim && rim.length; k++) {
      const [i, j] = rim.splice(Math.floor(R() * rim.length), 1)[0];
      if (r.props.some(p => Math.hypot(p.x - center(i, j)[0], p.z - center(i, j)[1]) < 4)) continue;
      const [cx, cz] = center(i, j);
      // push out towards the open edge
      const dx = (!at(i + 1, j) ? 0.6 : !at(i - 1, j) ? -0.6 : 0), dz = (!at(i, j + 1) ? 0.6 : !at(i, j - 1) ? -0.6 : 0);
      const name = bio.edge[k % bio.edge.length];
      taken.add(i * 100 + j);
      r.props.push({ model: name, x: cx + dx, z: cz + dz, yaw: 0, r: SOLID[name] });
      const L = PROP_LIGHT[name];
      r.lights.push({ p: [cx + dx, L.y, cz + dz], r: L.r, c: L.c, i: L.i, flick: R() * 6 });
    }
    // floating lanterns on the river
    if (bio.water) for (let i = 0; i < N; i++) for (let j = 0; j < Mz; j++) if (at(i, j) === 2 && R() < 0.6) {
      const [cx, cz] = center(i, j);
      const x = cx + (R() - 0.5) * 1.2, z = cz + (R() - 0.5) * 1.2;
      r.deco.push({ model: 'flantern', x, z, yaw: R() * 6.28, y: -0.1 });
      if (r.lights.length < 30) r.lights.push({ p: [x, 0.5, z], r: 2.6, c: [1, 0.75, 0.35], i: 0.8, flick: R() * 6 });
    }
    // the ritual circle at the heart of fighting chambers
    if (o.kind === 'combat' || o.kind === 'boss') {
      const c = center(Math.floor(N / 2), Math.floor(Mz / 2));
      if (at(Math.floor(N / 2), Math.floor(Mz / 2)) === 1) r.deco.push({ model: 'sigil', x: c[0] - 1, z: c[1] - 1, yaw: R() * 6.28 });
    }
    // edge lanterns at the door gates' sides
    for (const d of r.doors) r.lights.push({ p: [d.x - d.nx * 0.5, 1.5, d.z - d.nz * 0.5], r: 3.5, c: [1, 0.3, 0.3], i: 0, door: d });
    // scatter decor (lilies, bones) in biome 2 and at edges
    for (let k = 0; k < (bio.water ? 10 : 4); k++) {
      const c = free();
      if (!c) break;
      const [cx, cz] = center(c[0], c[1]);
      r.deco.push({ model: bio.deco[Math.floor(R() * bio.deco.length)], x: cx + (R() - 0.5) * 1.4, z: cz + (R() - 0.5) * 1.4, yaw: R() * 6.28 });
    }
    r.urns = [];
    if (o.kind === 'combat' || o.kind === 'reward')
      for (let k = 0; k < ri(1, 3); k++) {
        const c = free();
        if (!c) break;
        taken.add(c[0] * 100 + c[1]);
        const [cx, cz] = center(c[0], c[1]);
        r.urns.push([cx + (R() - 0.5) * 0.8, cz + (R() - 0.5) * 0.8]);
      }
    r.free = () => {
      const c = free();
      return c ? center(c[0], c[1]) : null;
    };
    r.rand = R;
    return r;
  }

  function build(r) {
    const bio = BIOMES[r.biome];
    const items = [];
    const R = r.rand;
    for (let i = 0; i < r.N; i++) for (let j = 0; j < r.M; j++) {
      const v = r.at(i, j);
      const [cx, cz] = r.center(i, j);
      if (v === 1) {
        const pick = R();
        const vv = pick < 0.68 ? 0 : pick < (bio.tile === 'tile_d' ? 0.96 : 0.86) ? 1 : 2;
        items.push([bio.tile + (bio.tile === 'tile_c' ? [1, 0, 2][vv] : vv), cx, 0, cz, Math.floor(R() * 4) * (Math.PI / 2), nearWater(r, i, j)]);
        if (!r.at(i + 1, j)) items.push([bio.cliff, cx, 0, cz, Math.PI / 2]);
        if (!r.at(i, j + 1)) items.push([bio.cliff, cx, 0, cz, 0]);
      } else if (v === 2) {
        // the water itself is laid as one surface for the whole room below; the floor is laid here too, kept only
        // where the rounded bank claims the tile
        items.push([bio.tile + (bio.tile === 'tile_c' ? 1 : 0), cx, 0, cz, Math.floor(R() * 4) * (Math.PI / 2), true]);
        if (!r.at(i + 1, j)) items.push([bio.cliff, cx, 0, cz, Math.PI / 2]);
        if (!r.at(i, j + 1)) items.push([bio.cliff, cx, 0, cz, 0]);
      }
    }
    const pools = waterSurface(r);
    for (const p of r.props) items.push([p.model, p.x, 0, p.z, p.yaw]);
    for (const p of r.deco) items.push([p.model, p.x, p.y || 0, p.z, p.yaw]);
    // the room is cut into square chunks so the renderer can skip whatever is off screen
    const CH = 6;
    const groups = new Map(), raws = new Map();
    for (const it of items) {
      const key = Math.floor((it[1] - r.ox) / CH) + ',' + Math.floor((it[3] - r.oz) / CH);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(it);
    }
    for (let k = 0; k < pools.length; k += 16) {
      const key = Math.floor((pools[k] - r.ox) / CH) + ',' + Math.floor((pools[k + 2] - r.oz) / CH);
      if (!groups.has(key)) groups.set(key, []);
      if (!raws.has(key)) raws.set(key, []);
      raws.get(key).push(k);
    }
    if (room && room.chunks) for (const c of room.chunks) GFX.free(c.buf);
    r.chunks = [];
    let total = 0;
    for (const [key, list] of groups) {
      const raw = raws.get(key) || [];
      let n = raw.length;
      for (const it of list) for (const p of ASSETS.models[it[0]].list) n += p.n;
      let data = new Float32Array(n * 16);
      let at = 0;
      for (const it of list)
        for (const p of ASSETS.models[it[0]].list) {
          const c = Math.cos(it[4]), sn = Math.sin(it[4]);
          const px = c * p.pivot[0] + sn * p.pivot[2], pz = -sn * p.pivot[0] + c * p.pivot[2];
          bakeInto(data, at, p.data, p.n, it[1] + px, it[2] + p.pivot[1], it[3] + pz, it[4], 1);
          if (it[5]) {
            // a floor tile by the water: the shore curves, so drop whatever the water has claimed
            let w = at;
            for (let k = at; k < at + p.n; k++) {
              if (shoreAt(r, data[k * 16], data[k * 16 + 2]) > 0.03) continue;
              if (w !== k) data.copyWithin(w * 16, k * 16, k * 16 + 16);
              w++;
            }
            at = w;
          } else at += p.n;
        }
      for (const k of raw) { data.set(pools.subarray(k, k + 16), at * 16); at++; }
      n = at;
      data = data.subarray(0, n * 16);
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = data[i * 16 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
      r.chunks.push({ buf: GFX.buffer(data, n), min: mn, max: mx, n });
      total += n;
    }
    r.splats = total;
    room = r;
    return r;
  }

  // ---- water: one surface over all the room's water tiles, its edge a smooth curve rather than the tiles' squares
  function nearWater(r, i, j) {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (r.at(i + a, j + b) === 2) return true;
    return false;
  }
  function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // how far inside the water a point is: above 0 is water, below is land; the tiles' mask is blurred so
  // corners round off both ways, and a little noise lets the bank wander
  function shoreAt(r, x, z) {
    let m = 0;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const i = Math.floor((x + a * 0.7 - r.ox) / TS), j = Math.floor((z + b * 0.7 - r.oz) / TS);
      const w = (3 - Math.abs(a)) * (3 - Math.abs(b));
      m += (r.at(i, j) === 2 ? 1 : 0) * w;
    }
    m /= 81;
    // well inside the land, no puddles of its own
    if (m < 0.22) return -1;
    return m - 0.5 + (vnoise(x * 0.7, z * 0.7) - 0.5) * 0.55 + (vnoise(x * 2.3 + 7, z * 2.3) - 0.5) * 0.12;
  }
  function waterSurface(r) {
    const out = [];
    const PC = FX.PCOL, tmpl = ASSETS.models.water.list[0].data;
    const flagsEm = tmpl[11];
    const put = (x, y, z, s, sy, col, al, flags, ph, sp, rg) => out.push(x, y, z, al, s * s, 0, 0, PC[col], sy * sy, 0, s * s, flags, ph, sp, rg, 0);
    // every point over and next to the water tiles
    let i0 = 1e9, i1 = -1, j0 = 1e9, j1 = -1;
    for (let i = 0; i < r.N; i++) for (let j = 0; j < r.M; j++) if (r.at(i, j) === 2) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    if (i1 < 0) return new Float32Array(0);
    const x0 = r.ox + (i0 - 1) * TS, x1 = r.ox + (i1 + 2) * TS, z0 = r.oz + (j0 - 1) * TS, z1 = r.oz + (j1 + 2) * TS;
    const st = 0.06;
    for (let x = x0; x < x1; x += st) for (let z = z0; z < z1; z += st) {
      const jx = x + (hash2(x * 9, z * 7) - 0.5) * 0.02, jz = z + (hash2(x * 5, z * 11) - 0.5) * 0.02;
      const i = Math.floor((jx - r.ox) / TS), j = Math.floor((jz - r.oz) / TS), t = r.at(i, j);
      if (!t) continue;
      const d = shoreAt(r, jx, jz);
      if (d > 0) {
        // open water, toned by slow currents; shallower and paler near the bank
        const v = vnoise(jx * 1.1 + 3, jz * 1.1) * 0.75 + vnoise(jx * 3 + 1, jz * 3) * 0.25;
        const c = d < 0.04 ? 24 : v > 0.64 ? 24 : v > 0.52 ? 23 : v < 0.4 ? 21 : 22;
        put(jx, -0.11, jz, 0.09, 0.02, c, 2, flagsEm, jx * 1.5 + jz, 1.2, 0.01);
        const w = vnoise(jx * 2 + 9, jz * 0.6);
        if (w > 0.62 && hash2(jx * 3, jz * 3) < 0.4) put(jx, -0.085, jz, 0.035, 0.01, w > 0.7 ? 25 : 44, 2, flagsEm, jx * 3, 2.2, 0.035);
        if (hash2(jx * 13, jz * 17) < 0.012) put(jx, -0.075, jz, 0.02, 0.01, hash2(jx, jz) < 0.5 ? 25 : 26, 2, flagsEm, hash2(jz, jx) * 6, 3, 0.06);
        // the lapping edge: a ribbon of pale foam along the curve
        if (d < 0.02) put(jx, -0.07, jz, 0.022, 0.01, d < 0.01 ? 26 : 25, 0.8, flagsEm, jx * 4 + jz * 4, 2.6, 0.03);
      } else if (d > -0.04) {
        // the land's lip, darkened where the water laps it
        put(jx, 0.005, jz, 0.05, 0.01, 47, 0.45, 0, 0, 0, 0);
      }
    }
    return new Float32Array(out);
  }

  // ---- collision
  function tileAt(x, z) {
    if (!room) return 0;
    const i = Math.floor((x - room.ox) / TS), j = Math.floor((z - room.oz) / TS);
    return room.at(i, j);
  }
  // the river shallows are walkable: you wade through them, a little slower
  function walkable(x, z, fly) {
    const t = tileAt(x, z);
    return t === 1 || t === 2;
  }
  function wet(x, z) {
    return tileAt(x, z) === 2;
  }
  function circleOk(x, z, r, fly) {
    const k = r * 0.8;
    return walkable(x, z, fly) && walkable(x + k, z, fly) && walkable(x - k, z, fly) && walkable(x, z + k, fly) && walkable(x, z - k, fly);
  }
  // moves e (x, z, r) by dx, dz; returns true if it was stopped by something
  function move(e, dx, dz, fly) {
    let hit = false;
    // if something already left us overlapping an edge, any step that keeps our centre on the floor is allowed, so we can always walk free
    const free = circleOk(e.x, e.z, e.r, fly);
    const ok = (x, z) => (free ? circleOk(x, z, e.r, fly) : walkable(x, z, fly) || !walkable(e.x, e.z, fly));
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
    for (let s = 0; s < steps; s++) {
      const sx = dx / steps, sz = dz / steps;
      const px = e.x, pz = e.z;
      if (ok(e.x + sx, e.z)) e.x += sx;
      else hit = true;
      if (ok(e.x, e.z + sz)) e.z += sz;
      else hit = true;
      if (!room.props.length) continue;
      // props: settle out of every one we overlap (a few rounds, since two close stones push against each other),
      // and only keep the step if it leaves us no deeper inside them than before
      const pen0 = penetration(px, pz, e.r);
      for (let it = 0; it < 4; it++) {
        let mx = 0, mz = 0, any = false;
        for (const p of room.props) {
          const ddx = e.x - p.x, ddz = e.z - p.z, d = Math.hypot(ddx, ddz), m = p.r + e.r;
          if (d < m && d > 1e-4) { mx += (ddx / d) * (m - d); mz += (ddz / d) * (m - d); any = true; }
        }
        if (!any) break;
        hit = true;
        if (ok(e.x + mx, e.z + mz)) { e.x += mx; e.z += mz; }
        else if (ok(e.x + mx, e.z)) e.x += mx;
        else if (ok(e.x, e.z + mz)) e.z += mz;
        else break;
      }
      if (penetration(e.x, e.z, e.r) > pen0 + 1e-4) { e.x = px; e.z = pz; hit = true; }
    }
    return hit;
  }
  function penetration(x, z, r) {
    let t = 0;
    for (const p of room.props) { const d = Math.hypot(x - p.x, z - p.z), m = p.r + r; if (d < m) t += m - d; }
    return t;
  }
  // is the straight line clear for a projectile
  function solidAt(x, z) {
    for (const p of room.props) if (Math.hypot(x - p.x, z - p.z) < p.r * 0.9) return true;
    return false;
  }
  // flow field toward a target tile, rebuilt when the target changes tile
  let flow = null;
  function steer(x, z, tx, tz, fly) {
    // a clear straight line needs no help
    const L = Math.hypot(tx - x, tz - z), n = Math.ceil(L / 0.5);
    let clear = true;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (!walkable(x + (tx - x) * t, z + (tz - z) * t, fly)) { clear = false; break; }
    }
    if (clear) return [tx - x, tz - z];
    const r = room, gi = Math.floor((tx - r.ox) / TS), gj = Math.floor((tz - r.oz) / TS);
    const key = gi * 1000 + gj + (fly ? 0.5 : 0);
    if (!flow || flow.key !== key || flow.room !== r) {
      const d = new Int16Array(r.N * r.M).fill(-1), q = [];
      const ok = (i, j) => { const v = r.at(i, j); return v === 1 || v === 2; };
      if (ok(gi, gj)) { d[gi * r.M + gj] = 0; q.push(gi, gj); }
      for (let h = 0; h < q.length; h += 2) {
        const i = q[h], j = q[h + 1], dv = d[i * r.M + j];
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + a, nj = j + b;
          if (!ok(ni, nj) || d[ni * r.M + nj] >= 0) continue;
          d[ni * r.M + nj] = dv + 1;
          q.push(ni, nj);
        }
      }
      flow = { key, room: r, d };
    }
    const si = Math.floor((x - r.ox) / TS), sj = Math.floor((z - r.oz) / TS);
    const here = si >= 0 && sj >= 0 && si < r.N && sj < r.M ? flow.d[si * r.M + sj] : -1;
    let best = null, bd = here < 0 ? 1e9 : here;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = si + a, nj = sj + b;
      if (ni < 0 || nj < 0 || ni >= r.N || nj >= r.M) continue;
      const v = flow.d[ni * r.M + nj];
      if (v >= 0 && v < bd) { bd = v; best = [ni, nj]; }
    }
    if (!best) return [tx - x, tz - z];
    const c = r.center(best[0], best[1]);
    return [c[0] - x, c[1] - z];
  }
  return { generate, build, steer, walkable, wet, circleOk, move, tileAt, solidAt, get room() { return room; } };
})();

