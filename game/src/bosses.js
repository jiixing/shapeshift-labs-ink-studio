// ---- bosses.js
// The great foes of Yomi.
const BOSS = {};
function makeBoss(type, x, z) {
  const hp = { gasha: 1500, orochi: 1900, raijin: 3400, mukade: 3900, izanami: 5400 }[type];
  const dmgMul = { gasha: 1, orochi: 1, raijin: 1.3, mukade: 1.4, izanami: 1.5 }[type];
  const e = {
    type, boss: true, x, z, y: 0, r: 1.6, yaw: Math.PI / 4, vx: 0, vz: 0, mass: 99, h: 4,
    maxhp: hp, hp, armor: 0, maxArmor: 0, dmg: 1, state: 'intro', st: 0, cd: 2.0, flash: 0, spawning: 0, team: 'foe',
    weak: 0, drench: 0, root: 0, jolt: 0, stagger: 0, pose: {}, hurtT: 0, scale: 1, phase: 1, summoned: 0, hits: 0, dmgMul
  };
  BOSS[type].init(e);
  return e;
}
function bossTick(e, dt) {
  e.flash = Math.max(0, e.flash - dt);
  if (e.hitJ) e.hitJ.t += dt;
  e.hurtT = Math.max(0, e.hurtT - dt);
  e.weak = Math.max(0, e.weak - dt);
  e.drench = Math.max(0, e.drench - dt);
  e.jolt = Math.max(0, e.jolt - dt);
  e.root = 0;
  if (e.burn && e.burn.n > 0) {
    e.burn.t -= dt;
    e.burnTick = (e.burnTick || 0) + dt;
    if (e.burnTick > 0.5) { e.burnTick = 0; damageFoe(e, (bv('a_atk') || 4) * e.burn.n * 0.5, { src: 'boon', color: '#ff9a7a' }); }
    if (e.burn.t <= 0) e.burn.n = 0;
  }
  e.st += dt;
  if (e.phase === 1 && e.hp < e.maxhp * 0.5) {
    e.phase = 2;
    SFX.play('roar');
    FX.kick(0.5);
    FX.text(e.x, 5, e.z, 'ENRAGED', '#ec5a4c', true);
  }
  if (e.phase === 2 && e.hp < e.maxhp * 0.3 && (e.type === 'raijin' || e.type === 'mukade' || e.type === 'izanami')) {
    e.phase = 3;
    SFX.play('roar');
    FX.kick(0.7);
    FX.text(e.x, 5, e.z, 'WRATHFUL', '#ff4f8b', true);
  }
}
function summonMinions(e, list, tier) {
  SFX.play('roar');
  FX.kick(0.3);
  for (const t of list) {
    const p = WORLD.room.free();
    if (!p) continue;
    const f = makeFoe(t, p[0], p[1], tier ? { tier } : undefined);
    f.minion = true;
    G.foes.push(f);
  }
}
function pushOutOf(cx, cz, r) {
  const P = G.player;
  const d = Math.hypot(P.x - cx, P.z - cz);
  if (d < r + P.r && d > 1e-3) {
    P.x = cx + ((P.x - cx) / d) * (r + P.r);
    P.z = cz + ((P.z - cz) / d) * (r + P.r);
  }
}

// ------------------------------------------------------------------ Gashadokuro
// he lies under the ritual circle at the heart of the room; walk in close and he breaks up through the floor,
// then turns to face you wherever you go
function gashaAim(e) {
  e.fw = [Math.sin(e.yaw), Math.cos(e.yaw)]; e.sd = [Math.cos(e.yaw), -Math.sin(e.yaw)];
  for (const h of e.hands) { h.hx = e.x + e.sd[0] * 2.4 * h.k + e.fw[0] * 1.6; h.hz = e.z + e.sd[1] * 2.4 * h.k + e.fw[1] * 1.6; }
}
function gashaCracks(e) {
  // jagged cracks running out from the centre, each a list of points
  const out = [];
  for (let i = 0; i < 9; i++) {
    let a = (i / 9) * TAU + rnd(-0.25, 0.25), x = 0, z = 0;
    const pts = [], L = rnd(3.5, 6.5);
    for (let d = 0; d < L; d += 0.12) { a += rnd(-0.35, 0.35) * 0.4; x += Math.sin(a) * 0.12; z += Math.cos(a) * 0.12; pts.push([x, z, d / L]); }
    out.push(pts);
    // a branch or two
    if (Math.random() < 0.7) { const b = pts[Math.floor(pts.length * rnd(0.3, 0.6))]; let bx = b[0], bz = b[1], ba = a + rnd(-1.2, 1.2); for (let d = 0; d < L * 0.4; d += 0.12) { ba += rnd(-0.2, 0.2); bx += Math.sin(ba) * 0.12; bz += Math.cos(ba) * 0.12; pts.push([bx, bz, b[2] + d / L]); } }
  }
  return out;
}
BOSS.gasha = {
  init(e) {
    e.r = 2.2;
    e.hands = [1, -1].map(k => ({ k, x: 0, z: 0, y: -3, hx: 0, hz: 0, state: 'rest', st: 0, tx: 0, tz: 0 }));
    gashaAim(e);
    for (const h of e.hands) { h.x = h.hx; h.z = h.hz; }
    e.next = 0;
    e.state = 'dormant'; e.spawning = 1; e.hidden = true;
    e.cracks = gashaCracks(e); e.crackK = 0;
    e.hitboxes = () => [{ x: e.x + e.fw[0] * 1.0, z: e.z + e.fw[1] * 1.0, r: 1.5 }].concat(e.hands.filter(h => h.y < 1.2).map(h => ({ x: h.x + e.fw[0] * 0.8, z: h.z + e.fw[1] * 0.8, r: 1.0 })));
  },
  update(e, dt) {
    bossTick(e, dt);
    const P = G.player;
    if (e.state === 'dormant') {
      // asleep under the floor until you come close to the circle
      if (Math.hypot(P.x - e.x, P.z - e.z) < 6.5) { e.state = 'emerge'; e.st = 0; SFX.play('rumble'); }
      return;
    }
    if (e.state === 'emerge') {
      // the floor splits outward from the circle, glowing from below, the ground shaking harder and harder
      e.crackK = Math.min(1, e.st / 1.1);
      FX.kick(0.05 + e.st * 0.1);
      if (Math.random() < 0.7) { const c = pickr(e.cracks), p = c[Math.floor(Math.random() * c.length * e.crackK)]; if (p) FX.burst(e.x + p[0], 0.1, e.z + p[1], 3, { col: [3, 4, 5], speed: 2.5, size: 0.04, em: false }); }
      // embers welling up out of the cracks
      for (let k = 0; k < 3; k++) { const c = pickr(e.cracks), p = c[Math.floor(Math.random() * c.length * e.crackK)]; if (p) FX.spawn({ x: e.x + p[0], y: 0.05, z: e.z + p[1], vx: rnd(-0.2, 0.2), vy: rnd(1, 2.5), vz: rnd(-0.2, 0.2), drag: 1, life: rnd(0.5, 0.9), size: 0.025, col: [19, 18, 13, 12], em: true, shrink: true, sway: Math.random() * 6 }); }
      if (Math.random() < 0.5) FX.spawn({ x: e.x + rnd(-1.5, 1.5), y: 0.1, z: e.z + rnd(-1.5, 1.5), vy: rnd(1, 2.5), drag: 1.5, life: 0.8, size: 0.06, grow: 2, col: [3, 2], alpha: 0.35, fade: true });
      if (e.st > 1.3) {
        // he breaks through
        e.state = 'intro'; e.st = 0; e.hidden = false;
        e.yaw = angTo(e.x, e.z, P.x, P.z); e.byaw = e.yaw; gashaAim(e);
        for (const h of e.hands) { h.x = h.hx; h.z = h.hz; h.y = -3; }
        SFX.play('slam'); SFX.play('roar');
        FX.kick(1.0);
        FX.wave(e.x, e.z, 1, 7, 0.6, [13, 12, 3], { width: 0.14, thick: true });
        for (let i = 0; i < 140; i++) { const a = Math.random() * TAU, sp = rnd(3, 9); FX.spawn({ x: e.x + Math.sin(a) * rnd(0.5, 2.2), y: rnd(0.1, 0.8), z: e.z + Math.cos(a) * rnd(0.5, 2.2), vx: Math.sin(a) * sp, vy: rnd(4, 11), vz: Math.cos(a) * sp, g: 22, drag: 0.4, life: rnd(0.9, 1.5), size: rnd(0.025, 0.07), col: pickr([[3], [4], [5], [6], [47]]), em: false, floor: true, streak: 0.006 }); }
        FX.burst(e.x, 0.5, e.z, 60, { col: [3, 4, 5, 6], speed: 6, size: 0.05, em: false });
        // the blast throws you back from the hole
        const d = Math.hypot(P.x - e.x, P.z - e.z) || 1;
        if (d < 5) { P.kx = (P.x - e.x) / d * 9; P.kz = (P.z - e.z) / d * 9; }
        UI.banner(BIOMES[G.run.biome].bossName, BIOMES[G.run.biome].bossTitle, 3);
      }
      return;
    }
    pushOutOf(e.x, e.z, 2.0);
    for (const h of e.hands) if (h.y < 0.5) pushOutOf(h.x + e.fw[0] * 0.5, h.z + e.fw[1] * 0.5, 0.8);
    if (e.state === 'intro') {
      // the skull and shoulders heave up out of the hole, then the hands claw their way out after
      for (const h of e.hands) {
        const k = clamp((e.st - 0.7 - (h.k > 0 ? 0 : 0.25)) / 0.5, 0, 1);
        if (k > 0 && h.y < -2.5) { FX.burst(h.hx, 0.3, h.hz, 40, { col: [3, 4, 5, 6], speed: 5, size: 0.045, em: false }); SFX.play('slam', 60, h.hx, h.hz); FX.kick(0.35); }
        h.y = -3 + 3 * (1 - (1 - k) * (1 - k)) + (k > 0 && k < 1 ? Math.sin(k * Math.PI) * 1.2 : 0);
      }
      if (e.st > 1.6) { e.state = 'fight'; e.st = 0; e.spawning = 0; for (const h of e.hands) h.y = 0; }
      return;
    }
    // turn to face you, steadily; never mid-sweep
    if (!e.hands.some(h => h.state === 'sweepPrep' || h.state === 'sweep')) {
      const rate = e.phase === 2 ? 2.2 : 1.4;
      e.yaw += clamp(angDiff(e.yaw, angTo(e.x, e.z, P.x, P.z)), -rate * dt, rate * dt);
      gashaAim(e);
    }
    const fast = e.phase === 2 ? 0.75 : 1;
    // summons
    if ((e.summoned === 0 && e.hp < e.maxhp * 0.66) || (e.summoned === 1 && e.hp < e.maxhp * 0.33)) {
      e.summoned++;
      summonMinions(e, e.summoned === 1 ? ['gaki', 'gaki', 'gaki'] : ['gaki', 'gaki', 'wisp', 'wisp']);
    }
    e.cd -= dt;
    if (e.cd <= 0 && e.hands.every(h => h.state === 'rest')) {
      const moves = ['slam', 'slam', 'sweep', 'spit'];
      const m = moves[e.next++ % moves.length];
      if (m === 'slam') {
        const hs = e.phase === 2 ? e.hands : [e.hands[e.next % 2]];
        hs.forEach((h, i) => { h.state = 'rise'; h.st = -i * 0.5; });
        e.cd = 2.6 * fast;
      } else if (m === 'sweep') {
        const h = e.hands[e.next % 2];
        h.state = 'sweepPrep'; h.st = 0;
        e.cd = 3.2 * fast;
      } else {
        e.spit = { n: e.phase === 2 ? 3 : 2, t: 0.6 };
        e.cd = 2.4 * fast;
      }
    }
    if (e.spit) {
      e.spit.t -= dt;
      e.jaw = 0.4;
      if (e.spit.t <= 0) {
        e.spit.n--;
        e.spit.t = 0.45;
        const a0 = angTo(e.x, e.z, P.x, P.z);
        const n = 9;
        for (let i = 0; i < n; i++) {
          const a = a0 + (i - (n - 1) / 2) * 0.16 + (e.spit.n % 2) * 0.08;
          shoot({ x: e.x + e.fw[0] * 1.6, z: e.z + e.fw[1] * 1.6, y: 2.2, vx: Math.sin(a) * 8, vz: Math.cos(a) * 8, dmg: 10, team: 'foe', r: 0.3, life: 3, kind: 'bone', src: e, overVoid: true });
        }
        SFX.play('shoot');
        if (e.spit.n <= 0) e.spit = null;
      }
    } else e.jaw = Math.max(0, (e.jaw || 0) - dt);
    for (const h of e.hands) {
      h.st += dt;
      if (h.st < 0) continue;
      if (h.state === 'rest') {
        h.x = lerp(h.x, h.hx, dt * 3); h.z = lerp(h.z, h.hz, dt * 3); h.y = lerp(h.y, 0, dt * 4);
      } else if (h.state === 'rise') {
        h.tx = lerp(h.tx || P.x, P.x, dt * 4); h.tz = lerp(h.tz || P.z, P.z, dt * 4);
        h.x = lerp(h.x, h.tx, dt * 5); h.z = lerp(h.z, h.tz, dt * 5); h.y = lerp(h.y, 3.2, dt * 4);
        const W = 1.05 * (e.phase === 2 ? 0.85 : 1);
        FX.ring(h.tx, h.tz, 1.8, 12, h.st / W);
        if (h.st > W) { h.state = 'drop'; h.st = 0; h.x = h.tx; h.z = h.tz; }
      } else if (h.state === 'drop') {
        h.y = Math.max(0, 3.2 - h.st * 30);
        if (h.y <= 0 && !h.landed) {
          h.landed = true;
          SFX.play('slam');
          FX.kick(0.45);
          FX.ring(h.x, h.z, 1.8, 13, 1);
          FX.burst(h.x, 0.2, h.z, 30, { col: [3, 4, 5, 6], speed: 7, size: 0.11, em: false });
          if (Math.hypot(P.x - h.x, P.z - h.z) < 1.8 + P.r * 0.5) hurtPlayer(18, e);
        }
        if (h.st > 1.0) { h.state = 'rest'; h.st = 0; h.landed = false; h.tx = h.tz = 0; }
      } else if (h.state === 'sweepPrep') {
        // go out to the side and wait over the lane
        const sx = e.x + e.sd[0] * 6.5 * h.k + e.fw[0] * 4.5, sz = e.z + e.sd[1] * 6.5 * h.k + e.fw[1] * 4.5;
        if (!h.lane) {
          const toP = (P.x - e.x) * e.fw[0] + (P.z - e.z) * e.fw[1];
          h.lane = clamp(toP, 2.5, 9);
        }
        const lx = e.x + e.fw[0] * h.lane + e.sd[0] * 7 * h.k, lz = e.z + e.fw[1] * h.lane + e.sd[1] * 7 * h.k;
        h.x = lerp(h.x, lx, dt * 5); h.z = lerp(h.z, lz, dt * 5); h.y = lerp(h.y, 0.4, dt * 5);
        FX.lane(lx, lz, -e.sd[0] * h.k, -e.sd[1] * h.k, 14, 1.0, 12, h.st / 1.0);
        if (h.st > 1.0) { h.state = 'sweep'; h.st = 0; h.sx = lx; h.sz = lz; SFX.play('swing2'); }
      } else if (h.state === 'sweep') {
        const t = Math.min(1, h.st / 0.55);
        h.x = h.sx - e.sd[0] * h.k * 14 * t; h.z = h.sz - e.sd[1] * h.k * 14 * t;
        if (Math.random() < 0.8) FX.burst(h.x, 0.2, h.z, 2, { col: [3, 4, 5], speed: 3, em: false });
        if (Math.hypot(P.x - h.x, P.z - h.z) < 1.3 + P.r) hurtPlayer(15, e);
        if (t >= 1) { h.state = 'rest'; h.st = 0; h.lane = 0; }
      }
    }
  },
  draw(e) {
    const o = flashOpts(e);
    if (e.dead) { const k = e.deathT / 2; if (k > 1) return; o.fade = 1 - k; o.flash = [0.5, 0.2, 0.6]; }
    const P = G.player;
    // the body turns to follow you, leans into its blows, and rises from the heap at the start
    gashaFloor(e);
    if (e.hidden) return;
    const want = e.yaw + clamp(angDiff(e.yaw, angTo(e.x, e.z, P.x, P.z)), -0.55, 0.55);
    e.byaw = e.byaw === undefined ? e.yaw : e.byaw + angDiff(e.byaw, want) * 0.06;
    const rise = e.state === 'intro' ? Math.min(1, e.st / 1.0) : 1;
    // up out of the hole with a heave that overshoots and settles
    const y0 = e.state === 'intro' ? -4.5 * Math.pow(1 - rise, 2) + Math.sin(rise * Math.PI) * 0.5 * (1 - rise * 0.5) : 0;
    const slamming = e.hands.some(h => h.state === 'drop' || h.state === 'sweep');
    e.lean = lerp(e.lean || 0, slamming ? 0.22 : e.spit ? -0.1 : 0, 0.1);
    const breathe = Math.sin(G.time * 1.6) * 0.05;
    const pose = e.pose;
    pose.head = [-(e.jaw || 0) * 0.5 + breathe + e.lean * 0.5, Math.sin(G.time * 0.7) * 0.12, Math.sin(G.time * 0.5) * 0.06];
    pose.body = [e.lean, 0, Math.sin(G.time * 0.9) * 0.03, 0, breathe * 0.4, 0];
    pose.handL = { hide: true };
    pose.handR = { hide: true };
    drawModel('gasha', e.x, y0, e.z, e.byaw, 1, pose, o);
    // the shoulders, exactly where the body's shoulder balls ended up after its turn, lean and breath
    const shoulders = { 1: partPoint('body', 1.65, 2.65, 0), [-1]: partPoint('body', -1.65, 2.65, 0) };
    const cb = Math.cos(e.byaw), sb = Math.sin(e.byaw);
    for (const h of e.hands) {
      const [sx, sy, sz] = shoulders[h.k];
      const hx = h.x, hz = h.z, hy = h.y;
      const hyaw = Math.atan2(hx - sx, hz - sz);
      // the wrist sits at the back of the hand
      const wx = hx + Math.sin(hyaw) * -1.0 + Math.cos(hyaw) * 0.2 * h.k, wz = hz + Math.cos(hyaw) * -1.0 - Math.sin(hyaw) * 0.2 * h.k, wy = hy + 0.6;
      // elbow: up and out to the side, at the point where two bones of fixed length meet
      const mx = (sx + wx) / 2, mz = (sz + wz) / 2;
      const ex = mx + cb * h.k * 1.1, ez = mz - sb * h.k * 1.1, ey = Math.max(sy, wy) + 1.0;
      const S0 = [sx, sy, sz], E = [ex, ey, ez], Wr = [wx, wy, wz];
      // one heavy upper bone, ending inside the shoulder ball and the elbow
      drawBone('gasha_bone', 'seg', S0, E, 1.25, o);
      // two forearm bones side by side, slightly apart
      const fdx = wx - ex, fdz = wz - ez, fl = Math.hypot(fdx, fdz) || 1;
      const ox = (-fdz / fl) * 0.13, oz = (fdx / fl) * 0.13;
      drawBone('gasha_bone', 'seg', [ex + ox, ey, ez + oz], [wx + ox * 0.6, wy, wz + oz * 0.6], 0.85, o);
      drawBone('gasha_bone', 'seg', [ex - ox, ey - 0.05, ez - oz], [wx - ox * 0.6, wy - 0.04, wz - oz * 0.6], 0.7, o);
      drawPart('gasha_joint', 'seg', sx, sy, sz, e.byaw + (h.k > 0 ? 0 : Math.PI), 1.15, 0, 0, o);
      drawPart('gasha_joint', 'seg', ex, ey, ez, hyaw, 1.25, 0, 0, o);
      drawPart('gasha_joint', 'seg', wx, wy, wz, hyaw, 0.85, 0, 0, o);
      const tilt = h.state === 'rise' ? -0.4 : h.state === 'sweep' ? 0.2 : 0;
      drawPart('gasha', h.k > 0 ? 'handL' : 'handR', hx, hy, hz, hyaw, 1, tilt, 0, o);
      if (hy > -0.5) FX.shadow(hx + Math.sin(hyaw) * 0.6, hz + Math.cos(hyaw) * 0.6, 1.1 * (1 - Math.min(0.6, hy / 6)));
    }
    if (e.state === 'intro' && Math.random() < 0.8) FX.burst(e.x + rnd(-2, 2), 0.3, e.z + rnd(-2, 2), 4, { col: [3, 4, 5, 6], speed: 4, size: 0.04, em: false });
  }
};
// the broken floor: cracks that glow as they open, then a dark pit with a rim of rubble where he came up
function gashaFloor(e) {
  if (e.state === 'dormant') return;
  const open = e.state === 'emerge' ? e.crackK : 1;
  const hot = e.state === 'emerge' ? 0.6 + 0.4 * Math.sin(G.time * 30) : e.state === 'intro' ? 1 - e.st / 1.6 : 0;
  for (const c of e.cracks) for (let i = 0; i < c.length; i++) {
    const p = c[i];
    if (p[2] > open) break;
    const w = 0.17 * (1 - p[2] * 0.6);
    FX.decal(e.x + p[0], e.z + p[1], w, 47, 0.95, false);
    if (hot > 0.05) FX.decal(e.x + p[0], e.z + p[1], w * 0.55, p[2] < 0.4 ? 19 : p[2] < 0.7 ? 18 : 13, hot, true);
  }
  if (e.state === 'emerge') return;
  // the hole
  FX.decal(e.x, e.z, 1.7, 47, 0.95, false);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; FX.decal(e.x + Math.sin(a) * 2.0, e.z + Math.cos(a) * 2.0, 0.4, 47, 0.7, false); }
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU + 0.3, r = 2.3 + (i % 3) * 0.15; FX.decal(e.x + Math.sin(a) * r, e.z + Math.cos(a) * r, 0.16 + (i % 4) * 0.03, i % 2 ? 4 : 5, 1, false); }
}

// ------------------------------------------------------------------ Yamata no Orochi
BOSS.orochi = {
  init(e) {
    e.r = 2.5;
    e.heads = [];
    const N = 6;
    for (let i = 0; i < N; i++) {
      const a = e.yaw + (i - (N - 1) / 2) * 0.42;
      const bx = e.x + Math.sin(a) * 1.5, bz = e.z + Math.cos(a) * 1.5;
      const rx = e.x + Math.sin(a) * 6.2, rz = e.z + Math.cos(a) * 6.2;
      e.heads.push({ i, a, bx, bz, rx, rz, x: rx, z: rz, y: 2.2, yaw: a, state: 'idle', st: rnd(0, 2), cd: rnd(1, 4) });
    }
    // every head has its own share of the serpent's life: cut one down and it stops fighting
    for (const h of e.heads) { h.maxhp = h.hp = e.maxhp / N; h.flash = 0; }
    e.hitboxes = () => e.heads.filter(h => !h.dead).map(h => ({ x: h.x, z: h.z, r: 1.0, y: h.y + 0.6, part: h }));
    e.onPartHit = (a, part) => {
      const P = G.player;
      let h = part && !part.dead ? part : null;
      // blows that land on the body (lightning, burns, blasts) go to the head nearest you
      if (!h) h = e.heads.filter(q => !q.dead).sort((p, q) => Math.hypot(p.x - P.x, p.z - P.z) - Math.hypot(q.x - P.x, q.z - P.z))[0];
      if (!h) return a;
      const d = Math.min(a, Math.ceil(h.hp));
      h.hp -= d;
      h.flash = 0.12;
      if (h.hp <= 0.5) BOSS.orochi.sever(e, h);
      // the last head down ends it, whatever crumbs of life the rounding left
      if (e.heads.every(q => q.dead)) return Math.max(d, Math.ceil(e.hp));
      return d;
    };
  },
  sever(e, h) {
    if (h.dead) return;
    h.dead = true;
    h.state = 'dead';
    h.deadT = 0;
    h.hp = 0;
    SFX.play('kill', 0, h.x, h.z);
    SFX.play('roar', 0);
    FX.kick(0.35);
    FX.burst(h.x, h.y, h.z, 40, { col: [28, 29, 30, 46, 47], speed: 7, size: 0.1, up: 2 });
    FX.wave(h.x, h.z, 0.3, 2.4, 0.4, [29, 30], { width: 0.1 });
    FX.text(h.x, h.y + 1.2, h.z, 'SEVERED', '#9cf06b', true);
    G.hitstop = Math.max(G.hitstop, 0.12);
    const live = e.heads.filter(q => !q.dead).length;
    if (live) UI.toast(live + (live === 1 ? ' HEAD REMAINS' : ' HEADS REMAIN'), '#9cf06b');
  },
  update(e, dt) {
    bossTick(e, dt);
    const P = G.player;
    if (e.state === 'intro') { if (e.st > 1.5) { e.state = 'fight'; e.st = 0; } return; }
    if ((e.summoned === 0 && e.hp < e.maxhp * 0.6) || (e.summoned === 1 && e.hp < e.maxhp * 0.3)) {
      e.summoned++;
      summonMinions(e, e.summoned === 1 ? ['kappa', 'kappa'] : ['kappa', 'yurei', 'gaki']);
    }
    // the spiral: all heads rear up and spray venom
    e.cd -= dt;
    if (e.cd <= 0 && !e.spiral && e.heads.every(h => h.state === 'idle' || h.dead)) {
      if (e.phase === 2 && Math.random() < 0.45) { e.spiral = { t: 0 }; e.cd = 6; SFX.play('roar'); }
      else e.cd = 0.7;
    }
    if (e.spiral) {
      e.spiral.t += dt;
      const t = e.spiral.t;
      if (t > 0.8 && t < 4.2) {
        e.spiral.k = (e.spiral.k || 0) + dt;
        if (e.spiral.k > 0.16) {
          e.spiral.k = 0;
          e.heads.forEach((h, i) => {
            if (h.dead) return;
            const a = h.yaw + Math.sin(t * 1.5 + i) * 0.9;
            shoot({ x: h.x, z: h.z, y: h.y, vx: Math.sin(a) * 6, vz: Math.cos(a) * 6, dmg: 9, team: 'foe', r: 0.28, life: 3.5, kind: 'venom', src: e, overVoid: true });
          });
          SFX.play('shoot', 120);
        }
      }
      if (t > 4.6) e.spiral = null;
    }
    let busy = e.heads.filter(h => h.state !== 'idle' && !h.dead).length;
    const living = e.heads.filter(h => !h.dead).length;
    for (const h of e.heads) {
      h.st += dt;
      h.flash = Math.max(0, (h.flash || 0) - dt);
      if (h.dead) {
        // a severed head drops to the floor, twitches, and fades
        h.deadT += dt;
        h.y = Math.max(0.35, h.y - dt * 6);
        continue;
      }
      h.cd -= dt;
      const sway = Math.sin(G.time * 1.2 + h.i * 1.7);
      const tyaw = angTo(h.x, h.z, P.x, P.z);
      h.yaw += clamp(angDiff(h.yaw, tyaw), -3 * dt, 3 * dt);
      if (h.state === 'idle') {
        const tx = h.rx + Math.sin(h.a + 1.57) * sway * 0.6, tz = h.rz + Math.cos(h.a + 1.57) * sway * 0.6;
        h.x = lerp(h.x, tx, dt * 3); h.z = lerp(h.z, tz, dt * 3);
        h.y = lerp(h.y, e.spiral ? 3.4 : 2.2 + sway * 0.2, dt * 3);
        const maxBusy = Math.min(living, e.phase === 2 ? 3 : 2);
        if (h.cd <= 0 && !e.spiral && busy < maxBusy) {
          busy++;
          const near = Math.hypot(P.x - h.x, P.z - h.z) < 7.5;
          h.state = near && Math.random() < 0.65 ? 'biteWind' : 'spitWind';
          h.st = 0;
          if (h.state === 'biteWind') { h.tx = P.x; h.tz = P.z; SFX.play('telegraph'); }
        }
      } else if (h.state === 'biteWind') {
        const dx = h.tx - h.x, dz = h.tz - h.z, L = Math.hypot(dx, dz);
        h.yaw = Math.atan2(dx, dz);
        h.y = lerp(h.y, 3.0, dt * 4);
        FX.lane(h.x, h.z, dx, dz, Math.min(8, L + 1), 0.7, 12, h.st / 0.75);
        if (h.st > 0.75) { h.state = 'bite'; h.st = 0; h.ox = h.x; h.oz = h.z; h.L = Math.min(8, L + 1); SFX.play('swing2'); }
      } else if (h.state === 'bite') {
        const t = Math.min(1, h.st / 0.18);
        h.x = h.ox + Math.sin(h.yaw) * h.L * t; h.z = h.oz + Math.cos(h.yaw) * h.L * t; h.y = lerp(3, 0.6, t);
        if (!h.struck && Math.hypot(P.x - h.x, P.z - h.z) < 1.0 + P.r) { h.struck = true; hurtPlayer(16, e); }
        if (t >= 1 && !h.landed) { h.landed = true; FX.burst(h.x, 0.3, h.z, 14, { col: [3, 4, 29], speed: 4, em: false }); FX.kick(0.15); }
        if (h.st > 1.1) { h.state = 'idle'; h.st = 0; h.cd = rnd(2.5, 4.5) * (e.phase === 2 ? 0.7 : 1); h.struck = h.landed = false; }
      } else if (h.state === 'spitWind') {
        h.y = lerp(h.y, 2.8, dt * 4);
        if (Math.random() < 0.5) FX.spawn({ x: h.x + Math.sin(h.yaw) * 0.9, y: h.y - 0.2, z: h.z + Math.cos(h.yaw) * 0.9, life: 0.3, size: 0.07, col: [29, 30], em: true, vy: -1 });
        if (h.st > 0.6) {
          const n = e.phase === 2 ? 3 : 1;
          for (let i = 0; i < n; i++) {
            const a = h.yaw + (i - (n - 1) / 2) * 0.25;
            shoot({ x: h.x + Math.sin(a), z: h.z + Math.cos(a), y: h.y - 0.3, vx: Math.sin(a) * 7.5, vz: Math.cos(a) * 7.5, dmg: 11, team: 'foe', r: 0.35, life: 3, kind: 'venom', src: e, overVoid: true, scale: 1.5 });
          }
          SFX.play('shoot');
          h.state = 'idle'; h.st = 0; h.cd = rnd(2.0, 3.5) * (e.phase === 2 ? 0.7 : 1);
        }
      }
    }
  },
  draw(e) {
    const o = flashOpts(e);
    if (e.dead) { const k = e.deathT / 2; if (k > 1) return; o.fade = 1 - k; o.flash = [0.5, 0.2, 0.6]; }
    drawModel('orochi_body', e.x, -0.35, e.z, e.yaw + Math.sin(G.time * 0.4) * 0.05, 1.15, null, o);
    for (const h of e.heads) {
      const ho = h.flash > 0 && !e.dead ? Object.assign({}, o, { flash: [0.5, 0.45, 0.4] }) : o;
      if (h.dead) {
        // the stump, and the head lying where it fell, fading
        const k = Math.min(1, h.deadT / 1.6);
        for (let q = 0; q < 2; q++) drawPart('orochi_seg', 'seg', h.bx + Math.sin(h.a) * q * 0.6, 1.0 + q * 0.35, h.bz + Math.cos(h.a) * q * 0.6, h.a, 1.15 - q * 0.1, 0, 0, Object.assign({}, o, { tint: [0.35, 0.05, 0.1, 0.35] }));
        // the head stays where it fell, on its side, its eyes gone dark
        drawPart('orochi_head', 'head', h.x, 0.32 + Math.max(0, h.y - 0.35), h.z, h.yaw, 1.2, 0.25, 1.35 + Math.sin(h.deadT * 30) * 0.05 * Math.max(0, 1 - h.deadT), Object.assign({}, o, { tint: [0.12, 0.08, 0.1, 0.45] }));
        FX.shadow(h.x, h.z, 0.6);
        if (Math.random() < 0.3 * (1 - k)) FX.spawn({ x: h.bx + Math.sin(h.a) * 0.6, y: 1.4, z: h.bz + Math.cos(h.a) * 0.6, vy: 2, life: 0.5, size: 0.05, col: pickr([29, 30, 46]), em: true });
        continue;
      }
      // the neck: a curve from its root on the body to the head
      const b0 = [h.bx, 0.9, h.bz], b2 = [h.x - Math.sin(h.yaw) * 0.5, h.y - 0.1, h.z - Math.cos(h.yaw) * 0.5];
      const b1 = [(b0[0] + b2[0]) / 2, Math.max(b0[1], b2[1]) + 1.4, (b0[2] + b2[2]) / 2];
      const n = 6;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, u = 1 - t;
        const x = u * u * b0[0] + 2 * u * t * b1[0] + t * t * b2[0];
        const y = u * u * b0[1] + 2 * u * t * b1[1] + t * t * b2[1];
        const z = u * u * b0[2] + 2 * u * t * b1[2] + t * t * b2[2];
        drawPart('orochi_seg', 'seg', x, y, z, h.yaw, 1.15 - t * 0.25, 0, 0, ho);
      }
      const pitch = h.state === 'bite' ? 0.5 : h.state === 'biteWind' ? -0.4 : 0;
      drawPart('orochi_head', 'head', h.x, h.y, h.z, h.yaw, 1.2, pitch, 0, ho);
      FX.shadow(h.x, h.z, 0.45);
    }
  }
};

// ------------------------------------------------------------------ Ikazuchi, thunder in Raijin's shape
BOSS.raijin = {
  init(e) {
    e.r = 1.3;
    e.hitboxes = () => [{ x: e.x, z: e.z, r: 1.4 }];
    e.drumSpin = 0;
    e.rings = [];
    e.strikes = [];
    e.next = 0;
  },
  update(e, dt) {
    bossTick(e, dt);
    const P = G.player;
    pushOutOf(e.x, e.z, 1.2);
    e.drumSpin += dt * (e.phase === 2 ? 2.2 : 0.8);
    // shock rings
    for (let i = e.rings.length - 1; i >= 0; i--) {
      const R = e.rings[i];
      R.r += dt * R.v;
      const n = Math.ceil(R.r * 9);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU;
        if (R.gap !== undefined && Math.abs(angDiff(a, R.gap)) < 0.35) continue;
        FX.decal(R.x + Math.sin(a) * R.r, R.z + Math.cos(a) * R.r, 0.11, k % 2 ? 19 : 20);
      }
      const d = Math.hypot(P.x - R.x, P.z - R.z);
      const inGap = R.gap !== undefined && Math.abs(angDiff(angTo(R.x, R.z, P.x, P.z), R.gap)) < 0.35;
      if (!R.hit && Math.abs(d - R.r) < 0.35 && !inGap && P.state !== 'dash') { R.hit = true; hurtPlayer(13, e); }
      if (R.r > 16) e.rings.splice(i, 1);
    }
    for (let i = e.strikes.length - 1; i >= 0; i--) {
      const S = e.strikes[i];
      S.t += dt;
      FX.ring(S.x, S.z, 1.3, 18, S.t / S.w);
      if (S.t >= S.w) {
        bolt(S.x, S.z, 0, 1.3);
        if (Math.hypot(P.x - S.x, P.z - S.z) < 1.3 + P.r * 0.5) hurtPlayer(15, e);
        e.strikes.splice(i, 1);
      }
    }
    if (e.state === 'intro') { if (e.st > 1.5) { e.state = 'idle'; e.st = 0; } return; }
    if ((e.summoned === 0 && e.hp < e.maxhp * 0.66) || (e.summoned === 1 && e.hp < e.maxhp * 0.33)) {
      e.summoned++;
      summonMinions(e, e.summoned === 1 ? ['skel', 'wisp', 'tengu'] : ['skel', 'skel', 'yurei', 'tengu'], 1);
    }
    const face = angTo(e.x, e.z, P.x, P.z);
    const d = Math.hypot(P.x - e.x, P.z - e.z);
    const fast = e.phase === 3 ? 0.5 : e.phase === 2 ? 0.65 : 0.85;
    if (e.state === 'idle') {
      e.yaw += clamp(angDiff(e.yaw, face), -3 * dt, 3 * dt);
      if (d > 5) { WORLD.move(e, Math.sin(face) * 2.8 * dt, Math.cos(face) * 2.8 * dt); e.walk = (e.walk || 0) + dt * 4; }
      if (e.st > 1.2 * fast) {
        const moves = ['drums', 'strikes', 'charge', 'strikes', 'drums', 'charge'];
        e.state = moves[e.next++ % moves.length];
        e.st = 0;
        if (e.state === 'charge') { e.cx = Math.sin(face); e.cz = Math.cos(face); e.yaw = face; e.charges = e.phase >= 2 ? 2 : 1; SFX.play('telegraph'); }
        if (e.state === 'drums') SFX.play('roar');
      }
    } else if (e.state === 'drums') {
      const beats = e.phase >= 2 ? 4 + (e.phase === 3 ? 1 : 0) : 3;
      const k = Math.floor(e.st / 0.55);
      if (k < beats && e.st - k * 0.55 < dt && e.st > 0.3) {
        SFX.play('drum');
        FX.kick(0.2);
        e.rings.push({ x: e.x, z: e.z, r: 0.8, v: e.phase === 3 ? 8 : 7, gap: e.phase >= 2 ? Math.random() * TAU : undefined });
        // in its wrath, every drum beat also calls a bolt down on the player
        if (e.phase === 3 && WORLD.walkable(P.x, P.z)) e.strikes.push({ x: P.x, z: P.z, t: 0, w: 0.75 });
        G.flashLight(e.x, e.z, [1, 0.85, 0.3], 7, 0.2);
      }
      if (e.st > beats * 0.55 + 0.8) { e.state = 'idle'; e.st = 0; }
    } else if (e.state === 'strikes') {
      const n = e.phase === 3 ? 14 : e.phase === 2 ? 11 : 8;
      const k = Math.floor(e.st / 0.18);
      if (k < n && e.st - k * 0.18 < dt) {
        const lead = k % 3 === 0 ? 0 : 1.5;
        const x = P.x + rnd(-lead, lead), z = P.z + rnd(-lead, lead);
        if (WORLD.walkable(x, z)) e.strikes.push({ x, z, t: 0, w: 0.85 });
      }
      if (e.st > n * 0.18 + 1) { e.state = 'idle'; e.st = 0; }
    } else if (e.state === 'charge') {
      if (e.st < 0.8) FX.lane(e.x, e.z, e.cx, e.cz, 12, 1.1, 12, e.st / 0.8);
      else if (e.st < 1.35) {
        const hit = WORLD.move(e, e.cx * 22 * dt, e.cz * 22 * dt);
        if (Math.random() < 0.9) FX.burst(e.x, 0.2, e.z, 2, { col: [19, 20, 24], speed: 3 });
        if (!e.struck && Math.hypot(P.x - e.x, P.z - e.z) < 1.4 + P.r) { e.struck = true; hurtPlayer(20, e); }
        if (hit) e.st = 1.35;
      } else if (e.st > 1.8) {
        e.struck = false;
        // enraged, it turns and charges again at once
        if (--e.charges > 0) { const f2 = angTo(e.x, e.z, P.x, P.z); e.cx = Math.sin(f2); e.cz = Math.cos(f2); e.yaw = f2; e.st = 0.3; SFX.play('telegraph'); }
        else { e.state = 'idle'; e.st = 0; }
      }
    }
  },
  draw(e) {
    const o = flashOpts(e);
    if (e.dead) { const k = e.deathT / 2; if (k > 1) return; o.fade = 1 - k; o.flash = [0.5, 0.4, 0.2]; }
    const P = e.pose;
    const w = Math.sin(e.walk || 0) * 0.4;
    const beat = e.state === 'drums' ? Math.sin(e.st * 11.4) : 0;
    P.legL = [w, 0, 0];
    P.legR = [-w, 0, 0];
    P.armL = [e.state === 'drums' ? -1.6 + beat : e.state === 'charge' ? 0.8 : -0.3, 0, 0.2];
    P.armR = [e.state === 'drums' ? -1.6 - beat : e.state === 'charge' ? 0.8 : -0.3, 0, -0.2];
    P.body = [e.state === 'charge' && e.st > 0.8 ? 0.4 : 0, 0, 0];
    P.drums = [0, 0, e.drumSpin];
    P.head = [0, Math.sin(G.time) * 0.15, 0];
    drawModel('raijin', e.x, 0, e.z, e.yaw, 1, P, o);
    FX.shadow(e.x, e.z, 1.6);
    if (Math.random() < (e.phase === 2 ? 0.5 : 0.2)) {
      const a = Math.random() * TAU;
      FX.spawn({ x: e.x + Math.cos(a) * 1.9 * Math.cos(e.yaw), y: 2.6 + Math.sin(a) * 1.9, z: e.z - Math.cos(a) * 1.9 * Math.sin(e.yaw), life: 0.2, size: 0.06, col: [19, 20], em: true });
    }
  }
};


// ------------------------------------------------------------------ Omukade, the thousand-legged gatekeeper
// The head steers; the body plates follow its trail.
BOSS.mukade = {
  init(e) {
    e.r = 1.0;
    e.fly = false;
    e.trail = [];
    for (let i = 0; i < 80; i++) e.trail.push([e.x - Math.sin(e.yaw) * i * 0.2, e.z - Math.cos(e.yaw) * i * 0.2]);
    e.segs = [];
    e.nSeg = 15;
    e.speed = 4.2;
    e.next = 0;
    e.hitboxes = () => [{ x: e.x, z: e.z, r: 1.1 }].concat(e.segs.filter((q, i) => i % 2 === 0).map(q => ({ x: q[0], z: q[1], r: 0.85 })));
    BOSS.mukade.place(e);
  },
  place(e) {
    // lay plates along the trail at fixed spacing
    const sp = 0.95;
    e.segs.length = 0;
    let want = sp, acc = 0, px = e.x, pz = e.z;
    for (const q of e.trail) {
      const d = Math.hypot(q[0] - px, q[1] - pz);
      while (acc + d >= want && e.segs.length < e.nSeg) {
        const k = (want - acc) / (d || 1);
        e.segs.push([px + (q[0] - px) * k, pz + (q[1] - pz) * k]);
        want += sp;
      }
      acc += d;
      px = q[0]; pz = q[1];
      if (e.segs.length >= e.nSeg) break;
    }
    while (e.segs.length < e.nSeg) e.segs.push(e.segs.length ? e.segs[e.segs.length - 1].slice() : [e.x, e.z]);
  },
  steer(e, to, turn, sp, dt) {
    e.yaw += clamp(angDiff(e.yaw, to), -turn * dt, turn * dt);
    let dx = Math.sin(e.yaw) * sp * dt, dz = Math.cos(e.yaw) * sp * dt;
    // feel ahead for the edge of the platform and swing away from it
    const ax = e.x + Math.sin(e.yaw) * 2.2, az = e.z + Math.cos(e.yaw) * 2.2;
    if (!WORLD.walkable(ax, az)) {
      const l = WORLD.walkable(e.x + Math.sin(e.yaw + 1) * 2.2, e.z + Math.cos(e.yaw + 1) * 2.2);
      e.yaw += (l ? 1 : -1) * 4 * dt;
    }
    const hit = WORLD.move(e, dx, dz);
    const last = e.trail[0];
    if (Math.hypot(e.x - last[0], e.z - last[1]) > 0.15) { e.trail.unshift([e.x, e.z]); if (e.trail.length > 140) e.trail.pop(); }
    e.walk = (e.walk || 0) + sp * dt;
    return hit;
  },
  update(e, dt) {
    bossTick(e, dt);
    const P = G.player;
    const M = BOSS.mukade;
    M.place(e);
    pushOutOf(e.x, e.z, 1.0);
    for (let i = 0; i < e.segs.length; i++) {
      const q = e.segs[i];
      pushOutOf(q[0], q[1], i === e.segs.length - 1 ? 0.6 : 0.75);
    }
    if (e.state === 'intro') {
      M.steer(e, e.yaw + Math.sin(e.st * 3) * 0.5, 2, 2.5, dt);
      if (e.st > 1.8) { e.state = 'idle'; e.st = 0; }
      return;
    }
    if ((e.summoned === 0 && e.hp < e.maxhp * 0.66) || (e.summoned === 1 && e.hp < e.maxhp * 0.33)) {
      e.summoned++;
      summonMinions(e, e.summoned === 1 ? ['kasa', 'kasa', 'tengu', 'tengu'] : ['jorogumo', 'tengu', 'kasa', 'rokuro'], 1);
    }
    const face = angTo(e.x, e.z, P.x, P.z);
    const d = Math.hypot(P.x - e.x, P.z - e.z);
    const fast = e.phase === 3 ? 0.45 : e.phase === 2 ? 0.6 : 0.75;
    // the head bites on contact while chasing
    const bite = () => {
      if (Math.hypot(P.x - e.x, P.z - e.z) < 1.2 + P.r && P.state !== 'dash' && !(e.biteCd > G.time)) { hurtPlayer(14, e); e.biteCd = G.time + 0.8; }
    };
    if (e.state === 'idle') {
      M.steer(e, face, 2.6, e.speed * (e.phase >= 2 ? 1.3 : 1), dt);
      bite();
      if (e.st > 2.2 * fast) {
        const moves = ['rush', 'spit', 'coil', 'rush', 'spit', 'coil'];
        e.state = moves[e.next++ % moves.length];
        e.st = 0;
        if (e.state === 'rush') { e.rx = Math.sin(face); e.rz = Math.cos(face); SFX.play('telegraph'); }
        if (e.state === 'spit') SFX.play('roar', 200);
        if (e.state === 'coil') { e.coilA = angTo(P.x, P.z, e.x, e.z); e.cx = P.x; e.cz = P.z; SFX.play('telegraph'); }
      }
    } else if (e.state === 'rush') {
      if (e.st < 0.9) {
        // rear up and aim
        M.steer(e, Math.atan2(e.rx, e.rz), 5, 0.6, dt);
        FX.lane(e.x, e.z, e.rx, e.rz, 14, 1.2, 12, e.st / 0.9);
        e.rear = Math.min(1, e.st / 0.5);
      } else if (e.st < 1.9) {
        e.rear = Math.max(0, e.rear - dt * 4);
        const hit = M.steer(e, Math.atan2(e.rx, e.rz), e.phase === 3 ? 1.4 : 0.6, 17, dt);
        if (Math.random() < 0.8) FX.burst(e.x, 0.2, e.z, 2, { col: [9, 10, 2, 3], speed: 4, em: false });
        if (!e.struck && Math.hypot(P.x - e.x, P.z - e.z) < 1.3 + P.r && P.state !== 'dash') { e.struck = true; hurtPlayer(20, e); }
        if (hit || !WORLD.walkable(e.x + e.rx * 1.6, e.z + e.rz * 1.6)) { FX.kick(0.4); SFX.play('slam'); e.st = 1.9; }
      } else if (e.st > 2.4) {
        e.struck = false;
        e.rushes = (e.rushes || 0) + 1;
        if (e.phase >= 2 && e.rushes % (e.phase === 3 ? 3 : 2)) { e.st = 0; const f2 = angTo(e.x, e.z, P.x, P.z); e.rx = Math.sin(f2); e.rz = Math.cos(f2); SFX.play('telegraph'); }
        else { e.state = 'idle'; e.st = 0; }
      } else M.steer(e, e.yaw, 1, 2, dt);
    } else if (e.state === 'spit') {
      M.steer(e, face, 3, 0.8, dt);
      e.rear = Math.min(1, e.st / 0.4);
      const n = e.phase === 3 ? 6 : e.phase === 2 ? 5 : 4;
      const k = Math.floor((e.st - 0.5) / 0.35);
      if (e.st > 0.5 && k < n && e.st - 0.5 - k * 0.35 < dt) {
        SFX.play('shoot', 0, e.x, e.z);
        const base = angTo(e.x, e.z, P.x, P.z);
        for (let j = -4; j <= 4; j++) {
          const a = base + j * 0.17 + (k % 2 ? 0.085 : 0);
          shoot({ x: e.x + Math.sin(a) * 1.2, z: e.z + Math.cos(a) * 1.2, y: 1.0, vx: Math.sin(a) * 10, vz: Math.cos(a) * 10, dmg: 9, team: 'foe', r: 0.3, life: 2.4, kind: 'venom', src: e });
        }
      }
      if (e.st > 0.5 + n * 0.35 + 0.6) { e.state = 'idle'; e.st = 0; e.rear = 0; }
    } else if (e.state === 'coil') {
      // circle the place the player stood, then clamp the ring shut
      const R0 = 5.2 - Math.max(0, e.st - 2.2) * 6;
      e.coilA += dt * (e.phase >= 2 ? 2.2 : 1.8);
      const tx = e.cx + Math.cos(e.coilA) * Math.max(1.5, R0), tz = e.cz + Math.sin(e.coilA) * Math.max(1.5, R0);
      M.steer(e, angTo(e.x, e.z, tx, tz), 6, 11, dt);
      if (e.st < 2.2) FX.ring(e.cx, e.cz, 5.2, 12, e.st / 2.2);
      else bite();
      // while it circles, it spits venom inward
      if (e.phase >= 2 && e.st < 2.2) { e.coilShot = (e.coilShot || 0) - dt; if (e.coilShot <= 0) { e.coilShot = e.phase === 3 ? 0.3 : 0.5; const a = angTo(e.x, e.z, P.x, P.z); shoot({ x: e.x, z: e.z, y: 1.0, vx: Math.sin(a) * 9, vz: Math.cos(a) * 9, dmg: 9, team: 'foe', r: 0.3, life: 2, kind: 'venom', src: e }); } }
      if (e.st > 2.9) { e.state = 'idle'; e.st = 0; }
    }
    // the plates hurt a little when they are thrashing
    if (e.state === 'rush' || e.state === 'coil')
      for (let i = 1; i < e.segs.length; i += 2) {
        const q = e.segs[i];
        if (Math.hypot(P.x - q[0], P.z - q[1]) < 0.95 + P.r && P.state !== 'dash' && !(e.segCd > G.time)) { hurtPlayer(8, e); e.segCd = G.time + 0.9; }
      }
  },
  draw(e) {
    const o = flashOpts(e);
    if (e.dead) { const k = e.deathT / 2.5; if (k > 1) return; o.fade = 1 - k; o.flash = [0.5, 0.3, 0.1]; }
    const n = e.segs.length;
    const rear = e.rear || 0;
    for (let i = n - 1; i >= 0; i--) {
      const q = e.segs[i], pq = i ? e.segs[i - 1] : [e.x, e.z];
      const yaw = Math.atan2(pq[0] - q[0], pq[1] - q[1]);
      const lift = i < 3 ? rear * (3 - i) * 0.45 : 0;
      const wob = Math.sin((e.walk || 0) * 3 - i * 0.9) * 0.08;
      const sc = i === n - 1 ? 1 : 1.0 - (i / n) * 0.35;
      drawPart(i === n - 1 ? 'mukade_tail' : 'mukade_seg', 'seg', q[0], lift + wob * 0.5, q[1], yaw, sc, i < 3 ? -rear * 0.4 : 0, wob, o);
      if (i % 3 === 0) FX.shadow(q[0], q[1], 0.75 * sc);
    }
    const pitch = e.state === 'spit' ? -0.3 * rear : -rear * 0.5;
    drawPart('mukade_head', 'head', e.x, rear * 1.6, e.z, e.yaw, 1.15, pitch, Math.sin((e.walk || 0) * 2) * 0.06, o);
    FX.shadow(e.x, e.z, 1.0);
  }
};

// ------------------------------------------------------------------ Izanami, queen of the dead
BOSS.izanami = {
  init(e) {
    e.r = 1.3;
    e.h = 4.2;
    e.hitboxes = () => [{ x: e.x, z: e.z, r: 1.45 }];
    e.hands = [];
    e.rings = [];
    e.pools = [];
    e.next = 0;
    e.spinA = 0;
    e.fade = undefined;
  },
  update(e, dt) {
    bossTick(e, dt);
    const P = G.player;
    pushOutOf(e.x, e.z, 1.2);
    // hands of the dead, bursting from the floor
    for (let i = e.hands.length - 1; i >= 0; i--) {
      const H = e.hands[i];
      H.t += dt;
      if (H.t < H.w) {
        FX.ring(H.x, H.z, 0.95, 46, H.t / H.w);
        if (Math.random() < 0.3) FX.spawn({ x: H.x + rnd(-0.6, 0.6), y: 0.05, z: H.z + rnd(-0.6, 0.6), vy: 1, life: 0.4, size: 0.05, col: pickr([35, 46, 37]), em: true });
      } else if (!H.done) {
        H.done = true;
        SFX.play('slam', 50, H.x, H.z);
        FX.burst(H.x, 0.2, H.z, 18, { col: [35, 46, 37, 38], speed: 6, up: 3, size: 0.09 });
        FX.wave(H.x, H.z, 0.2, 1.3, 0.3, [46, 37], { width: 0.1 });
        if (Math.hypot(P.x - H.x, P.z - H.z) < 0.95 + P.r * 0.5) hurtPlayer(14, e);
      } else if (H.t > H.w + 0.6) e.hands.splice(i, 1);
      if (H.done && H.t < H.w + 0.5) for (let k = 0; k < 2; k++) FX.spawn({ x: H.x + rnd(-0.3, 0.3), y: rnd(0, 1.6), z: H.z + rnd(-0.3, 0.3), vy: 3, life: 0.25, size: 0.08, col: pickr([46, 37, 38, 8]), em: true });
    }
    // wails: rings of dark fire with a gap to slip through
    for (let i = e.rings.length - 1; i >= 0; i--) {
      const R = e.rings[i];
      R.r += dt * R.v;
      const n = Math.ceil(R.r * 8);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU;
        if (Math.abs(angDiff(a, R.gap)) < 0.45) continue;
        FX.decal(R.x + Math.sin(a) * R.r, R.z + Math.cos(a) * R.r, 0.13, k % 2 ? 46 : 37);
      }
      const d = Math.hypot(P.x - R.x, P.z - R.z);
      const inGap = Math.abs(angDiff(angTo(R.x, R.z, P.x, P.z), R.gap)) < 0.45;
      if (!R.hit && Math.abs(d - R.r) < 0.35 && !inGap && P.state !== 'dash') { R.hit = true; hurtPlayer(13, e); }
      if (R.r > 17) e.rings.splice(i, 1);
    }
    // pools of rot she leaves in her second form
    for (let i = e.pools.length - 1; i >= 0; i--) {
      const Q = e.pools[i];
      Q.t += dt;
      if (Q.t > Q.life) { e.pools.splice(i, 1); continue; }
      const k = Math.min(1, Q.t / 0.8);
      for (let j = 0; j < 3; j++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * Q.r * k; FX.decal(Q.x + Math.cos(a) * r, Q.z + Math.sin(a) * r, 0.14, pickr([47, 35, 46])); }
      if (Math.random() < 0.25) FX.spawn({ x: Q.x + rnd(-Q.r, Q.r) * 0.7, y: 0.05, z: Q.z + rnd(-Q.r, Q.r) * 0.7, vy: 0.8, life: 0.6, size: 0.05, col: pickr([35, 46]), em: true });
      if (k >= 1 && Math.hypot(P.x - Q.x, P.z - Q.z) < Q.r && P.state !== 'dash' && !(e.poolCd > G.time)) { hurtPlayer(7, e); e.poolCd = G.time + 0.8; }
    }
    if (e.state === 'intro') { e.fadeIn = Math.min(1, e.st / 2); if (e.st > 2.2) { e.state = 'idle'; e.st = 0; } return; }
    if ((e.summoned === 0 && e.hp < e.maxhp * 0.75) || (e.summoned === 1 && e.hp < e.maxhp * 0.45) || (e.summoned === 2 && e.hp < e.maxhp * 0.2)) {
      e.summoned++;
      summonMinions(e, [['skel', 'yurei', 'rokuro', 'kasa'], ['oni', 'jorogumo', 'tengu', 'tengu'], ['skel', 'skel', 'rokuro', 'tengu', 'jorogumo']][e.summoned - 1], e.summoned === 1 ? 1 : 2);
    }
    const face = angTo(e.x, e.z, P.x, P.z);
    const d = Math.hypot(P.x - e.x, P.z - e.z);
    const fast = e.phase === 3 ? 0.4 : e.phase === 2 ? 0.55 : 0.75;
    e.yaw += clamp(angDiff(e.yaw, face), -2 * dt, 2 * dt);
    if (e.state === 'idle') {
      // she glides, keeping a middle distance
      const k = d > 7 ? 1 : d < 4 ? -1 : 0;
      if (k) WORLD.move(e, Math.sin(face) * 1.8 * k * dt, Math.cos(face) * 1.8 * k * dt);
      if (e.st > 1.5 * fast) {
        const moves = ['grasp', 'spiral', 'wail', 'grasp', 'blink', 'spiral', 'wail', 'blink'];
        e.state = moves[e.next++ % moves.length];
        e.st = 0;
        if (e.state === 'wail') SFX.play('roar');
        if (e.state === 'grasp' || e.state === 'spiral') SFX.play('telegraph');
      }
    } else if (e.state === 'grasp') {
      // hands chase the player across the floor
      const n = e.phase === 3 ? 16 : e.phase === 2 ? 12 : 8;
      const k = Math.floor(e.st / 0.2);
      if (k < n && e.st - k * 0.2 < dt) {
        const x = P.x + rnd(-0.8, 0.8), z = P.z + rnd(-0.8, 0.8);
        if (WORLD.walkable(x, z)) e.hands.push({ x, z, t: 0, w: 0.8 });
        if (e.phase >= 2 && k % (e.phase === 3 ? 2 : 3) === 0) { const a = Math.random() * TAU; const x2 = P.x + Math.cos(a) * 2.5, z2 = P.z + Math.sin(a) * 2.5; if (WORLD.walkable(x2, z2)) e.hands.push({ x: x2, z: z2, t: 0, w: 0.9 }); }
      }
      if (e.st > n * 0.2 + 0.9) { e.state = 'idle'; e.st = 0; }
    } else if (e.state === 'spiral') {
      // arms of dark fire wheeling out from her
      const arms = e.phase === 3 ? 6 : e.phase === 2 ? 5 : 4, dur = e.phase === 3 ? 3.4 : 2.8;
      if (e.st > 0.5 && e.st < 0.5 + dur) {
        e.spinA += dt * (e.phase === 3 ? -2.6 : 2.1);
        e.shotT = (e.shotT || 0) - dt;
        if (e.shotT <= 0) {
          e.shotT = 0.11;
          for (let j = 0; j < arms; j++) {
            const a = e.spinA + (j / arms) * TAU;
            shoot({ x: e.x + Math.sin(a) * 1.3, z: e.z + Math.cos(a) * 1.3, y: 1.4, vx: Math.sin(a) * 7.5, vz: Math.cos(a) * 7.5, dmg: 9, team: 'foe', r: 0.28, life: 3, kind: 'purple', src: e, overVoid: true });
          }
          SFX.play('shoot', 90, e.x, e.z);
        }
      }
      if (e.st > dur + 1.1) { e.state = 'idle'; e.st = 0; }
    } else if (e.state === 'wail') {
      const n = e.phase === 3 ? 5 : e.phase === 2 ? 4 : 3;
      const k = Math.floor((e.st - 0.4) / 0.6);
      if (e.st > 0.4 && k < n && e.st - 0.4 - k * 0.6 < dt) {
        FX.kick(0.25);
        G.flashLight(e.x, e.z, [0.7, 0.3, 1], 8, 0.3);
        e.rings.push({ x: e.x, z: e.z, r: 1, v: e.phase === 3 ? 8 : 7, gap: angTo(e.x, e.z, P.x, P.z) + rnd(-1.8, 1.8) });
      }
      if (e.st > 0.4 + n * 0.6 + 0.7) { e.state = 'idle'; e.st = 0; }
    } else if (e.state === 'blink') {
      // she sinks into the floor and rises somewhere else
      if (e.st < 0.6) e.sink = e.st / 0.6;
      else if (!e.moved2) {
        e.moved2 = true;
        for (let t = 0; t < 30; t++) {
          const p = WORLD.room.free();
          if (p && Math.hypot(p[0] - P.x, p[1] - P.z) > 5 && Math.hypot(p[0] - P.x, p[1] - P.z) < 10) { if (e.phase >= 2) e.pools.push({ x: e.x, z: e.z, r: 2.4, t: 0, life: 9 }); e.x = p[0]; e.z = p[1]; break; }
        }
        FX.burst(e.x, 0.3, e.z, 30, { col: [35, 46, 37, 38], speed: 6, up: 2 });
        SFX.play('dash');
      } else e.sink = Math.max(0, 1 - (e.st - 0.6) / 0.5);
      if (e.st > 1.4) { e.state = 'idle'; e.st = 0; e.sink = 0; e.moved2 = false; }
    }
  },
  draw(e) {
    const o = flashOpts(e);
    if (e.dead) { const k = e.deathT / 3; if (k > 1) return; o.fade = 1 - k; o.flash = [0.4, 0.2, 0.6]; }
    else if (e.fadeIn !== undefined && e.fadeIn < 1) o.fade = e.fadeIn;
    const Pz = e.pose;
    const t = G.time;
    const raise = e.state === 'grasp' ? Math.min(1, e.st / 0.3) : e.state === 'wail' ? 0.6 : e.state === 'spiral' ? 0.4 : 0;
    Pz.body = [0, 0, Math.sin(t * 0.8) * 0.03];
    Pz.armL = [-raise * 1.4 + Math.sin(t * 1.3) * 0.08, 0, 0.15 + raise * 0.6];
    Pz.armR = [-raise * 1.4 + Math.sin(t * 1.3 + 1) * 0.08, 0, -0.15 - raise * 0.6];
    Pz.head = [e.state === 'wail' ? -0.35 : 0.05, Math.sin(t * 0.6) * 0.15, Math.sin(t * 0.9) * 0.06];
    Pz.hair = [Math.sin(t * 1.1) * 0.06 + (e.state === 'wail' ? -0.2 : 0), Math.sin(t * 0.7) * 0.1, Math.sin(t * 0.9) * 0.05];
    Pz.crown = Pz.head;
    const y = 0.25 + Math.sin(t * 1.4) * 0.12 - (e.sink || 0) * 4.2;
    drawModel('izanami', e.x, y, e.z, e.yaw + (e.state === 'spiral' ? Math.sin(e.st * 6) * 0.1 : 0), 1, Pz, o);
    FX.shadow(e.x, e.z, 1.8 * (1 - (e.sink || 0) * 0.5));
    if (!e.dead && Math.random() < 0.6) {
      const a = Math.random() * TAU, r = rnd(0.6, 1.4);
      FX.spawn({ x: e.x + Math.cos(a) * r, y: rnd(0.1, 0.5), z: e.z + Math.sin(a) * r, vy: rnd(1, 2.2), g: 0, life: 0.8, size: rnd(0.04, 0.08), col: pickr([35, 46, 37, 47]), em: true, floor: false });
    }
  }
};

