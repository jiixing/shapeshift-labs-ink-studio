// ---- player.js
// Nagi: movement, the three-strike combo, the spinning Special, the ofuda Cast, the Dash, and what the kami add to each.
const PLAYER = (() => {
  const ATK = [
    { dmg: 20, range: 2.2, arc: 1.25, wind: 0.07, act: 0.09, rec: 0.2, lunge: 4, knock: 4 },
    { dmg: 22, range: 2.2, arc: 1.25, wind: 0.07, act: 0.09, rec: 0.2, lunge: 4, knock: 4 },
    { dmg: 32, range: 2.7, arc: 1.5, wind: 0.12, act: 0.1, rec: 0.32, lunge: 7, knock: 9 }
  ];
  // the sacred bow: quick spirit arrows, every third a heavy one; damage grows with the distance flown
  const BOW = [
    { dmg: 15, wind: 0.07, act: 0.03, rec: 0.15, lunge: 0, knock: 3 },
    { dmg: 15, wind: 0.07, act: 0.03, rec: 0.15, lunge: 0, knock: 3 },
    { dmg: 26, wind: 0.15, act: 0.04, rec: 0.24, lunge: 0, knock: 7, power: true }
  ];
  const isBow = () => G.player && G.player.weapon === 'bow';
  // the kami whose blessings you carry, in the order they came: each lends one shard to the arrow's burst
  function shardGods() {
    const out = [];
    for (const b of G.run.boons) { const d = BOON_BY_ID[b.id]; for (const g of d.gods || [d.god]) if (g && !out.includes(g)) out.push(g); }
    return out.slice(0, 5);
  }
  const SHARD = {
    raijin: (e, d) => { e.jolt = Math.max(e.jolt || 0, 3); later(() => !e.dead && bolt(e.x, e.z, Math.round(d * 0.6), 0.7), 60); },
    fujin: (e, d, dx, dz) => { e.vx += dx * 10 / (e.mass || 1); e.vz += dz * 10 / (e.mass || 1); },
    amaterasu: e => addBurn(e, 1),
    tsukuyomi: e => { e.weak = Math.max(e.weak || 0, 3); },
    susanoo: (e, d, dx, dz) => { e.drench = Math.max(e.drench || 0, 3); e.vx += dx * 5 / (e.mass || 1); e.vz += dz * 5 / (e.mass || 1); },
    inari: () => {},
    hachiman: (e, d) => { if (e.armor > 0) e.armor = Math.max(0, e.armor - d); },
    benzaiten: (e, d) => { e.drench = Math.max(e.drench || 0, 2); resonate(e, Math.round(d * 0.5)); },
    uzume: e => { e.root = Math.max(e.root || 0, 0.5); }
  };
  const SHARD_COL = { spirit: [8, 44, 7, 6], raijin: [8, 20, 19, 18], fujin: [8, 26, 25, 44], amaterasu: [20, 19, 43, 13], tsukuyomi: [8, 38, 37, 46], susanoo: [26, 25, 44, 24], inari: [20, 14, 13, 42], hachiman: [20, 8, 19, 7], benzaiten: [26, 42, 14, 25], uzume: [19, 45, 30, 42] };
  // where a spirit arrow lands it breaks into one to five shards, one per kami, each carrying that kami's touch
  function arrowBurst(x, z, a, base, big) {
    const gods = shardGods();
    const list = gods.length ? gods : ['spirit'];
    const n = list.length;
    FX.burst(x, 1, z, big ? 26 : 12, { col: [8, 44, 7, 20], speed: big ? 7 : 4, size: 0.07 });
    FX.wave(x, z, 0.1, big ? 1.6 : 0.9, 0.22, [8, 44, 7], { width: 0.06 });
    SFX.play('shoot', 40, x, z);
    list.forEach((g, i) => {
      const ang = a + (n === 1 ? 0 : (i - (n - 1) / 2) * (big ? 0.55 : 0.42));
      const cols = SHARD_COL[g];
      const pr = shoot({ x, z, y: 1, vx: Math.sin(ang) * 11, vz: Math.cos(ang) * 11, dmg: Math.round(base * (big ? 0.55 : 0.4)), team: 'player', r: 0.35, life: big ? 0.36 : 0.26, kind: 'shard', cols, src: 'shard', overVoid: true, pierce: big });
      pr.onHit = (e, p) => {
        const crit = g === 'inari' && Math.random() < 0.4;
        damageFoe(e, p.dmg, { src: 'shard', crit, color: '#' + PALETTE[cols[1]].toString(16).padStart(6, '0'), knock: [Math.sin(ang), Math.cos(ang), 2] });
        if (!e.dead || e.boss) SHARD[g] && SHARD[g](e, p.dmg, Math.sin(ang), Math.cos(ang));
      };
    });
  }
  function fireArrow(a, A, crit, split) {
    const P = G.player;
    const power = !!A.power;
    let dmg = A.dmg;
    if (P.dashShot && whet('w_dstr')) dmg *= 2;
    P.dashShot = false;
    const angs = split ? [a - 0.2, a, a + 0.2] : [a];
    for (const aa of angs) {
      const sp = power ? 30 : 26;
      const pr = shoot({ x: P.x + Math.sin(aa) * 0.6, z: P.z + Math.cos(aa) * 0.6, y: 1.15, vx: Math.sin(aa) * sp, vz: Math.cos(aa) * sp, dmg, team: 'player', r: power ? 0.42 : 0.32, life: 0.62, kind: 'arrow', model: 'ya', mscale: power ? 1.9 : 1.5, src: 'attack', overVoid: true, pierce: power });
      pr.ox = pr.x; pr.oz = pr.z;
      if (attackGod()) pr.cols = slashCols('attack');
      pr.onHit = (e, p) => {
        // the further it has flown, the harder it lands
        const far = Math.hypot(p.x - p.ox, p.z - p.oz);
        const mult = 0.7 + Math.min(1, far / 8) * (0.5 + 0.15 * (G.meta.eye || 0));
        damageFoe(e, p.dmg * mult, { src: 'attack', crit, knock: [Math.sin(aa), Math.cos(aa), A.knock], at: { x: p.x, z: p.z } });
        onStrike(e, 'attack', aa);
        if (hasBoon('d_hr')) later(() => !e.dead && bolt(e.x, e.z, bv('d_hr'), 0.8), 60);
        if (!p.burst) { p.burst = true; arrowBurst(p.x, p.z, aa, p.dmg * mult, power); }
      };
      pr.onEnd = p => { if (!p.burst) { p.burst = true; arrowBurst(p.x, p.z, aa, p.dmg * 0.9, power); } };
    }
    SFX.play(power ? 'swing2' : 'swing');
    FX.burst(P.x + Math.sin(a) * 0.8, 1.15, P.z + Math.cos(a) * 0.8, power ? 10 : 5, { col: [8, 44, 7], speed: 3, size: 0.05 });
    P.reload = P.reloadMax = reloadTime() * (power ? 1.3 : 1);
  }
  // nocking the next arrow: slow on a new bow, quick once the shrine and the kami have taught her
  function reloadTime() {
    const r = Math.max(0.22, 0.62 - 0.08 * (G.meta.draw || 0));
    return Math.max(0.2, r / atkSpeed());
  }
  // the bow's Special: a fan of arrows
  function volley(a, dmg) {
    const P = G.player;
    const n = whet('w_spc') ? 11 : 7, spread = whet('w_spc') ? 1.3 : 0.95;
    for (let i = 0; i < n; i++) {
      const aa = a + (i - (n - 1) / 2) * (spread / (n - 1)) * 2;
      const pr = shoot({ x: P.x + Math.sin(aa) * 0.6, z: P.z + Math.cos(aa) * 0.6, y: 1.1, vx: Math.sin(aa) * 24, vz: Math.cos(aa) * 24, dmg, team: 'player', r: 0.34, life: 0.5, kind: 'arrow', model: 'ya', mscale: 1.4, src: 'special', overVoid: true });
      pr.onHit = (e, p) => { damageFoe(e, p.dmg, { src: 'special', knock: [Math.sin(aa), Math.cos(aa), 4], at: { x: p.x, z: p.z } }); onStrike(e, 'special', aa); };
    }
    SFX.play('swing2');
    FX.kick(0.12);
  }
  const GOD_SLASH = {
    raijin: [8, 20, 19, 18], fujin: [8, 26, 25, 44], amaterasu: [20, 19, 43, 13], tsukuyomi: [8, 38, 37, 46],
    susanoo: [26, 25, 44, 24], inari: [20, 14, 13, 42], hachiman: [20, 8, 19, 7], benzaiten: [26, 42, 14, 25], uzume: [19, 45, 30, 42]
  };
  // ---- Hachiman's war arrow: a shaft of light at the nearest foe
  function warArrow() {
    const P = G.player;
    const f = G.foes.filter(e => !e.dead && dist(e, P) < 11 && !(e.spawning > 0)).sort((a, b) => dist(a, P) - dist(b, P))[0];
    const a = f ? angTo(P.x, P.z, f.x, f.z) : P.yaw;
    const pr = shoot({ x: P.x + Math.sin(a) * 0.5, z: P.z + Math.cos(a) * 0.5, y: 1.3, vx: Math.sin(a) * 28, vz: Math.cos(a) * 28, dmg: bv('h_atk'), team: 'player', r: 0.3, life: 0.5, kind: 'arrow', cols: [20, 19, 8, 7], model: 'ya', mscale: 1.3, src: 'boon', overVoid: true });
    pr.onHit = (e, p) => { damageFoe(e, p.dmg, { src: 'boon', color: '#e8d39a', knock: [Math.sin(a), Math.cos(a), 2], at: { x: p.x, z: p.z } }); if (hasBoon('d_hr')) later(() => !e.dead && bolt(e.x, e.z, bv('d_hr'), 0.8), 60); };
  }
  // Benzaiten's resonance: a note that rings out a moment after the blow
  function resonate(e, v) {
    later(() => {
      if (e.dead) return;
      FX.wave(e.x, e.z, 0.2, 1.1, 0.3, [42, 14, 26], { width: 0.06 });
      for (let i = 0; i < 6; i++) FX.spawn({ x: e.x + rnd(-0.3, 0.3), y: rnd(0.8, 1.6), z: e.z + rnd(-0.3, 0.3), vy: 1.2, life: 0.5, size: 0.05, col: [42, 14, 26], em: true, sway: i });
      SFX.play('ui', 40, e.x, e.z);
      damageFoe(e, v * (hasBoon('d_bs') ? 1 + bv('d_bs') / 100 : 1), { src: 'note', color: '#ff8fc8' });
      if (hasBoon('d_bs')) e.drench = Math.max(e.drench, 3);
    }, 450);
  }
  // the slash takes the colour of the kami blessing that move
  function slashCols(slot) {
    const b = boonOf(slot);
    const god = b && BOON_BY_ID[b.id].god;
    return GOD_SLASH[god] || [8, 20, 19, 7];
  }
  function atkSpeed() {
    let s = 1;
    if (whet('w_spd')) s *= 1.2;
    if (hasBoon('f_atk')) s *= 1.1;
    if (hasBoon('f_pas')) s *= 1 + bv('f_pas') / 200;
    return s;
  }
  // pick an attack direction: aim, else movement, else facing; then lean onto the nearest foe in front
  function aimDir(inp) {
    const P = G.player;
    let a = P.yaw;
    // with the mouse, the blow goes exactly where Nagi faces: the cursor
    if (inp.aim) return Math.atan2(inp.aim[0], inp.aim[1]);
    if (inp.move[0] || inp.move[1]) a = Math.atan2(inp.move[0], inp.move[1]);
    let best = null, bs = 1e9;
    for (const e of G.foes) {
      if (e.dead || e.spawning > 0) continue;
      const d = dist(P, e);
      const da = Math.abs(angDiff(a, angTo(P.x, P.z, e.x, e.z)));
      if (d < (isBow() ? 9 + 2 * (G.meta.eye || 0) : 5.5) && da < (inp.aim ? 0.45 : 0.9)) {
        const s = d + da * 3;
        if (s < bs) { bs = s; best = e; }
      }
    }
    if (best) a = angTo(P.x, P.z, best.x, best.z);
    return a;
  }
  function swingHits(a, range, arc, dmg, src, knock, crit, full) {
    const P = G.player;
    let any = false;
    for (const e of G.foes) {
      if (e.dead || e.spawning > 0 || P.hitSet.has(e)) continue;
      const hb = e.hitboxes ? e.hitboxes() : [{ x: e.x, z: e.z, r: e.r }];
      for (const h of hb) {
        const d = Math.hypot(h.x - P.x, h.z - P.z);
        if (d > range + h.r) continue;
        if (!full && Math.abs(angDiff(a, angTo(P.x, P.z, h.x, h.z))) > arc && d > h.r + 0.3) continue;
        P.hitSet.add(e);
        any = true;
        const kx = Math.sin(a), kz = Math.cos(a);
        damageFoe(e, dmg, { src, knock: [kx, kz, knock], crit, at: e.hitboxes ? h : null });
        onStrike(e, src, a);
        FX.burst(h.x, 1, h.z, 6, { col: [8, 20, 19], speed: 5, size: 0.06, life: 0.25 });
        break;
      }
    }
    for (const u of G.urns) {
      const d = Math.hypot(u.x - P.x, u.z - P.z);
      if (d < range + 0.4 && (full || Math.abs(angDiff(a, angTo(P.x, P.z, u.x, u.z))) < arc)) { u.hp -= dmg; u.flash = 0.1; }
    }
    if (any) {
      G.hitstop = Math.max(G.hitstop, src === 'special' ? 0.05 : 0.035);
      FX.kick(0.08);
    }
    return any;
  }
  // what the kami add when an Attack or Special lands
  function onStrike(e, src, a) {
    if (e.dead && !e.boss) return;
    if (src === 'attack') {
      if (hasBoon('r_atk')) later(() => !e.dead && bolt(e.x, e.z, bv('r_atk'), 0.8), 90);
      if (hasBoon('a_atk')) addBurn(e, 1);
      if (hasBoon('t_atk')) e.weak = 4;
      if (hasBoon('s_atk')) e.drench = 3;
      if (hasBoon('b_atk')) resonate(e, bv('b_atk'));
      if (hasBoon('u_atk')) {
        // Rhythm: keep hitting to keep the dance going
        const P = G.player;
        P.rhythm = G.time - (P.rhythmT || -9) < 2 ? Math.min(5, (P.rhythm || 0) + 1) : 1;
        P.rhythmT = G.time;
        if (hasBoon('d_ua')) addBurn(e, 1);
      }
    }
    if (src === 'special') {
      if (hasBoon('a_spc')) addBurn(e, 3);
      if (hasBoon('u_spc')) { e.root = Math.max(e.root || 0, bv('u_spc')); FX.text(e.x, (e.h || 1.5) + 0.6, e.z, 'HA HA', '#9cf06b'); }
    }
  }
  function startAttack(inp) {
    const P = G.player;
    const dashStrike = P.state === 'dash' || P.postDash > 0;
    P.swingDir = aimDir(inp);
    P.yaw = P.swingDir;
    P.hitSet = new Set();
    if (isBow()) {
      // after a dash the next arrow is a heavy one
      if (dashStrike) { P.combo = 2; P.dashShot = true; } else if (P.comboT <= 0) P.combo = 0;
      P.state = 'attack';
      P.st = 0;
      P.atk = BOW[P.combo];
      P.struck = false;
      return;
    }
    if (dashStrike) {
      P.state = 'dstrike';
      P.st = 0;
      P.combo = 0;
      SFX.play('swing2');
      return;
    }
    if (P.comboT <= 0) P.combo = 0;
    P.state = 'attack';
    P.st = 0;
    P.atk = ATK[P.combo];
    P.struck = false;
    SFX.play(P.combo === 2 ? 'swing2' : 'swing');
  }
  function startSpecial(inp) {
    const P = G.player;
    P.swingDir = aimDir(inp);
    P.yaw = P.swingDir;
    P.state = 'special';
    P.st = 0;
    // the Special must recover before it can be used again
    P.specialCdMax = 1.5 * (hasBoon('f_pas') ? 0.85 : 1);
    P.specialCd = P.specialCdMax;
    P.hitSet = new Set();
    P.struck = false;
    SFX.play('swing2');
  }
  function startCast(inp) {
    const P = G.player;
    if (P.casts <= 0) { SFX.play('deny', 200); return; }
    P.casts--;
    if (P.castCd <= 0) P.castCd = P.castCdMax = castTime();
    P.swingDir = aimDir(inp);
    P.yaw = P.swingDir;
    P.state = 'cast';
    P.st = 0;
    SFX.play('cast');
    const n = hasBoon('i_cst') ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const a = P.swingDir + (i - (n - 1) / 2) * 0.28;
      throwOfuda(a);
    }
  }
  function castTime() {
    return 3.2 * (1 - 0.25 * (G.meta.brush || 0));
  }
  function throwOfuda(a) {
    const P = G.player;
    const far = hasBoon('f_far') ? 1 + bv('f_far') / 100 : 1;
    const sp = 18 * far;
    const base = hasBoon('i_cst') ? bv('i_cst') : 40;
    const pr = shoot({ x: P.x + Math.sin(a) * 0.5, z: P.z + Math.cos(a) * 0.5, y: 1, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, dmg: base, team: 'player', r: 0.4, life: 0.55 * Math.sqrt(far), kind: null, model: 'ofuda', mscale: 1.6, src: 'cast', ghost: false, overVoid: true, pierce: far > 1 });
    pr.onHit = (e, p) => {
      damageFoe(e, p.dmg, { src: 'cast', knock: [Math.sin(a), Math.cos(a), 3] });
      if (hasBoon('t_cst')) { e.root = bv('t_cst'); FX.ring(e.x, e.z, 0.8, 37, 1); }
      // Mirror of Dawn: the light leaps on to the next foe
      if (hasBoon('u_cst') && (p.bounces ?? bv('u_cst')) > 0) {
        const left = (p.bounces ?? bv('u_cst')) - 1;
        const nx = G.foes.filter(f => !f.dead && f !== e && !p.hit.has(f) && dist(f, e) < 7).sort((q, r) => dist(q, e) - dist(r, e))[0];
        if (nx) {
          const b = angTo(e.x, e.z, nx.x, nx.z);
          const q = shoot({ x: e.x, z: e.z, y: 1, vx: Math.sin(b) * 22, vz: Math.cos(b) * 22, dmg: p.dmg, team: 'player', r: 0.4, life: 0.45, model: 'ofuda', mscale: 1.6, src: 'cast', overVoid: true });
          q.bounces = left; q.hit = new Set(p.hit); q.onHit = pr.onHit; q.onEnd = () => {};
          for (let k = 0; k < 8; k++) FX.spawn({ x: lerp(e.x, nx.x, k / 8), y: 1, z: lerp(e.z, nx.z, k / 8), life: 0.2, size: 0.05, col: [19, 45, 8], em: true });
        }
      }
    };
    pr.onEnd = p => {
      FX.burst(p.x, 1, p.z, 16, { col: [8, 20, 12, 13], speed: 5, size: 0.06 });
      FX.wave(p.x, p.z, 0.1, 1.2, 0.25, [12, 13, 8], { width: 0.08 });
      if (hasBoon('r_cst')) {
        const v = bv('r_cst');
        for (let i = 0; i < 5; i++) later(() => bolt(p.x + rnd(-1.6, 1.6), p.z + rnd(-1.6, 1.6), v, 1.1), i * 140);
      }
      if (hasBoon('a_cst')) {
        const v = bv('a_cst');
        // a solar flare: a ball of white fire that blooms, a ring of flame, rising tongues, embers
        FX.burst(p.x, 0.6, p.z, 36, { col: FX.FIRE, speed: 8, size: 0.1, up: 1.5 });
        for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = rnd(0.3, 2.6); FX.flame(p.x + Math.cos(a) * r, 0.05, p.z + Math.sin(a) * r, 0.16, { smoke: 0.25 }); }
        FX.wave(p.x, p.z, 0.3, 2.8, 0.45, [20, 19, 43, 13], { width: 0.14, thick: true });
        FX.ring(p.x, p.z, 2.8, 43, 1, true);
        SFX.play('boom');
        G.flashLight(p.x, p.z, [1, 0.6, 0.2], 6, 0.3);
        FX.kick(0.2);
        for (const e of G.foes) if (!e.dead && Math.hypot(e.x - p.x, e.z - p.z) < 2.8 + e.r) { damageFoe(e, v, { src: 'boon', color: '#ff9a7a' }); addBurn(e, 2); }
      }
      if (hasBoon('s_cst')) {
        const v = bv('s_cst');
        // a breaking wave: a tall spray, rings of foam spreading out, mist
        FX.splash(p.x, 0.3, p.z, 46, { speed: 6, up: 5, size: 0.06, ringR: 2.7 });
        FX.wave(p.x, p.z, 0.4, 2.6, 0.5, [26, 25, 44], { width: 0.1, thick: true });
        FX.wave(p.x, p.z, 0.2, 1.8, 0.7, [24, 23], { width: 0.08 });
        SFX.play('boom');
        for (const e of G.foes) if (!e.dead && Math.hypot(e.x - p.x, e.z - p.z) < 2.6 + e.r) {
          const d = Math.hypot(e.x - p.x, e.z - p.z) || 1;
          damageFoe(e, v, { src: 'boon', color: '#36a9c4', knock: [(e.x - p.x) / d, (e.z - p.z) / d, 12] });
          e.drench = 3;
        }
      }
      if (hasBoon('f_cst')) G.vortices.push({ x: p.x, z: p.z, t: 0, life: 3, dmg: bv('f_cst'), tick: 0 });
      if (hasBoon('h_cst')) { G.banners = G.banners.filter(b => b.t < b.life - 0.01).slice(-1); G.banners.push({ x: p.x, z: p.z, t: 0, life: 6, v: bv('h_cst') }); SFX.play('door', 400); }
      if (hasBoon('b_cst')) G.pools.push({ x: p.x, z: p.z, t: 0, life: 5, r: 1.8, heal: bv('b_cst') });
    };
  }
  function startDash(inp) {
    const P = G.player;
    if (P.dashes <= 0) return;
    P.dashes--;
    P.dashCd = P.dashCdMax = 0.55 * (hasBoon('t_path') ? 0.6 : 1);
    let a = P.yaw;
    if (inp.move[0] || inp.move[1]) a = Math.atan2(inp.move[0], inp.move[1]);
    P.yaw = a;
    P.dashDir = [Math.sin(a), Math.cos(a)];
    P.state = 'dash';
    P.st = 0;
    P.inv = Math.max(P.inv, 0.2);
    P.hitSet = new Set();
    SFX.play('dash');
    FX.burst(P.x, 0.3, P.z, 8, { col: [2, 3, 36], speed: 3, size: 0.08, em: false });
    if (hasBoon('r_dsh')) { const x = P.x, z = P.z; later(() => bolt(x, z, bv('r_dsh'), 1.3), 120); }
    if (hasBoon('f_dsh')) for (const e of G.foes) if (!e.dead && dist(e, P) < 2.5) { const d = dist(e, P) || 1; e.vx += ((e.x - P.x) / d) * 14 / (e.mass || 1); e.vz += ((e.z - P.z) / d) * 14 / (e.mass || 1); FX.burst(P.x, 0.5, P.z, 14, { col: [25, 26, 8], speed: 8, size: 0.06 }); }
    if (hasBoon('t_dsh')) P.decoy = { x: P.x, z: P.z, t: bv('t_dsh'), yaw: P.yaw };
    if (hasBoon('i_dsh')) P.foxCrit = true;
    if (hasBoon('h_dsh')) P.guardT = 1.5 + 0.17;
    P.dashLen = hasBoon('u_dsh') ? 1 + bv('u_dsh') / 100 : 1;
  }

  function update(dt, inp) {
    const P = G.player;
    P.flash = Math.max(0, P.flash - dt);
    P.inv = Math.max(0, P.inv - dt);
    if (P.hitJ) P.hitJ.t += dt;
    // knockback from a hit: a short slide that dies away fast
    if (P.kx || P.kz) {
      if (P.state !== 'dash') WORLD.move(P, P.kx * dt, P.kz * dt);
      const f = Math.exp(-dt * 11);
      P.kx *= f; P.kz *= f;
      if (Math.abs(P.kx) + Math.abs(P.kz) < 0.05) P.kx = P.kz = 0;
    }
    P.comboT -= dt;
    P.postDash -= dt;
    P.specialCd -= dt;
    P.specialDenied = Math.max(0, (P.specialDenied || 0) - dt);
    if (P.decoy) { P.decoy.t -= dt; if (P.decoy.t <= 0) P.decoy = null; }
    // recharge
    if (P.reload > 0) P.reload -= dt;
    if (P.dashes < P.dashMax) { P.dashCd -= dt; if (P.dashCd <= 0) { P.dashes = P.dashMax; } }
    if (P.casts < P.castMax) { P.castCd -= dt; if (P.castCd <= 0) { P.casts++; if (P.casts < P.castMax) P.castCd = P.castCdMax = castTime(); } }
    P.pathT = Math.max(0, (P.pathT || 0) - dt);
    P.slowT = Math.max(0, (P.slowT || 0) - dt);
    if (P.state === 'dead') { P.st += dt; return; }
    // input buffering
    for (const k of ['attack', 'special', 'cast', 'dash']) if (inp.pressed[k]) { P.buffer = k; P.bufferT = 0.22; }
    P.bufferT -= dt;
    if (P.bufferT <= 0) P.buffer = null;
    const sp = atkSpeed();
    P.st += dt * (P.state === 'attack' || P.state === 'dstrike' ? sp : 1);
    const free = P.state === 'idle' || P.state === 'run';
    const mv = inp.move;
    const mlen = Math.hypot(mv[0], mv[1]);
    const canAct = free || (P.state === 'attack' && P.st > P.atk.wind + P.atk.act + P.atk.rec * 0.45) || (P.state === 'special' && P.st > 0.48) || (P.state === 'cast' && P.st > 0.16) || (P.state === 'dstrike' && P.st > 0.3);
    if (P.buffer === 'dash' && (canAct || P.state === 'attack' || P.state === 'cast') && P.dashes > 0) { P.buffer = null; startDash(inp); }
    else if (P.buffer === 'attack' && (canAct || (P.state === 'dash' && P.st > 0.06)) && !(isBow() && P.reload > 0)) { P.buffer = null; startAttack(inp); }
    else if (P.buffer === 'special' && canAct) {
      P.buffer = null;
      if (P.specialCd > 0) { SFX.play('deny', 250); P.specialDenied = 0.25; }
      else startSpecial(inp);
    }
    else if (P.buffer === 'cast' && canAct) { P.buffer = null; startCast(inp); }

    let speed = P.speed * (hasBoon('f_pas') ? 1 + bv('f_pas') / 100 : 1) * (P.slowT > 0 ? 0.55 : 1) * (WORLD.wet(P.x, P.z) ? 0.82 : 1);
    G.aimOn = !!inp.aim;
    const aimYaw = inp.aim ? Math.atan2(inp.aim[0], inp.aim[1]) : null;
    if (P.state === 'idle' || P.state === 'run') {
      if (aimYaw !== null) P.yaw += clamp(angDiff(P.yaw, aimYaw), -22 * dt, 22 * dt);
      if (mlen > 0.1) {
        P.state = 'run';
        const mvYaw = Math.atan2(mv[0], mv[1]);
        if (aimYaw === null) P.yaw += clamp(angDiff(P.yaw, mvYaw), -16 * dt, 16 * dt);
        // how the motion lines up with where she faces: forward, back, or sideways
        const rel = angDiff(P.yaw, mvYaw);
        P.fwd = Math.cos(rel);
        P.side = Math.sin(rel);
        WORLD.move(P, (mv[0] / Math.max(1, mlen)) * speed * dt, (mv[1] / Math.max(1, mlen)) * speed * dt);
        P.walk += dt * 11 * Math.min(1, mlen);
      } else P.state = 'idle';
    } else if (P.state === 'dash') {
      const T = 0.17;
      const k = 22 * (P.dashLen || 1) * (P.st < T ? 1 : 0);
      WORLD.move(P, P.dashDir[0] * k * dt, P.dashDir[1] * k * dt);
      P.ghostT = (P.ghostT || 0) + dt;
      if (P.ghostT > 0.035) {
        P.ghostT = 0;
        const pose = {};
        for (const n in P.pose) pose[n] = P.pose[n].slice();
        (P.ghosts || (P.ghosts = [])).push({ x: P.x, z: P.z, yaw: P.yaw, pose, t: 0 });
      }
      P.trail += dt;
      if (P.trail > 0.012) {
        P.trail = 0;
        FX.spawn({ x: P.x + rnd(-0.2, 0.2), y: rnd(0.3, 1.5), z: P.z + rnd(-0.2, 0.2), life: 0.25, size: 0.1, col: [36, 35, 2], em: true });
        if (hasBoon('a_dsh')) G.fires.push({ x: P.x, z: P.z, t: 0, life: 2.5 });
        if (hasBoon('b_dsh')) G.streams.push({ x: P.x, z: P.z, t: 0, life: 2.2, v: bv('b_dsh') });
        if (hasBoon('u_dsh')) { FX.spawn({ x: P.x, y: 0.5, z: P.z, vy: 0.5, g: 1.5, life: 0.8, size: 0.05, col: pickr([[42, 14], [45, 30], [19, 18]]), em: true, sway: Math.random() * 6 }); for (const e of G.foes) if (!e.dead && dist(e, P) < e.r + 0.8 && !(e.dazeCd > G.time)) { e.root = Math.max(e.root || 0, 0.6); e.dazeCd = G.time + 2; } }
      }
      if (hasBoon('s_dsh')) for (const e of G.foes) if (!e.dead && !P.hitSet.has(e) && dist(e, P) < e.r + 0.9) { P.hitSet.add(e); damageFoe(e, bv('s_dsh'), { src: 'dash', color: '#36a9c4' }); e.drench = 2; }
      if (P.st >= T) { P.state = 'idle'; P.postDash = 0.18; if (hasBoon('t_path')) P.pathT = 1.0; }
    } else if (P.state === 'attack') {
      const A = P.atk;
      if (P.st < A.wind + A.act) WORLD.move(P, Math.sin(P.yaw) * A.lunge * dt, Math.cos(P.yaw) * A.lunge * dt);
      if (!P.struck && P.st >= A.wind) {
        P.struck = true;
        const full = P.combo === 2 && whet('w_third');
        const crit = P.foxCrit;
        P.foxCrit = false;
        const dmg = A.dmg;
        const range = A.range;
        const arcs = P.combo === 0 ? [-1.1, 1.1] : P.combo === 1 ? [1.1, -1.1] : [-1.5, 1.5];
        if (full && !isBow()) { FX.arc(P.x, 0.9, P.z, P.yaw, 1.2, range, -Math.PI, Math.PI, slashCols('attack'), 0.2); FX.wave(P.x, P.z, 0.6, range + 0.3, 0.28, slashCols('attack'), { width: 0.08 }); }
        if (P.combo === 2 && !isBow()) { FX.wave(P.x + Math.sin(P.yaw) * 1.6, P.z + Math.cos(P.yaw) * 1.6, 0.2, 1.3, 0.3, slashCols('attack'), { width: 0.09, dust: 4 }); FX.kick(0.12); FX.stain(P.x + Math.sin(P.yaw) * 1.7, P.z + Math.cos(P.yaw) * 1.7, 0.4, 2, 2.5); }
        if (isBow()) fireArrow(P.yaw, A, crit, full);
        else swingHits(P.yaw, range, A.arc, dmg, 'attack', A.knock, crit, full);
        if (hasBoon('h_atk')) warArrow();
        if (P.combo === 2 && hasBoon('s_kusa')) {
          const v = bv('s_kusa');
          shoot({ x: P.x, z: P.z, y: 0.6, vx: Math.sin(P.yaw) * 12, vz: Math.cos(P.yaw) * 12, dmg: v, team: 'player', r: 0.9, life: 0.6, kind: 'wave', scale: 2.4, pierce: true, src: 'boon', knock: 8, overVoid: true });
          FX.burst(P.x + Math.sin(P.yaw), 0.3, P.z + Math.cos(P.yaw), 20, { col: [23, 24, 25, 26], speed: 6, size: 0.08, up: 0.6 });
        }
        if (hasBoon('f_atk')) {
          const v = bv('f_atk');
          const pr = shoot({ x: P.x, z: P.z, y: 0.9, vx: Math.sin(P.yaw) * 16, vz: Math.cos(P.yaw) * 16, dmg: v, team: 'player', r: 0.5, life: 0.38, kind: 'blade', pierce: true, src: 'boon', knock: 6, overVoid: true });
          if (hasBoon('d_rf')) pr.onHit = e => { damageFoe(e, pr.dmg, { src: 'boon' }); bolt(e.x, e.z, bv('d_rf'), 0.6); };
        }
      }
      if (P.st >= A.wind + A.act + A.rec) {
        P.state = 'idle';
        P.combo = (P.combo + 1) % 3;
        P.comboT = 0.35;
      }
    } else if (P.state === 'dstrike') {
      if (P.st < 0.14) WORLD.move(P, Math.sin(P.yaw) * 12 * dt, Math.cos(P.yaw) * 12 * dt);
      if (!P.struck && P.st > 0.05) {
        P.struck = true;
        const crit = P.foxCrit;
        P.foxCrit = false;
        const sc = slashCols('attack');
        for (let i = 0; i < 18; i++) FX.spawn({ x: P.x + Math.sin(P.yaw) * i * 0.16, y: 0.95 + rnd(-0.04, 0.04), z: P.z + Math.cos(P.yaw) * i * 0.16, vx: Math.sin(P.yaw) * 6, vz: Math.cos(P.yaw) * 6, drag: 8, life: 0.12 + i * 0.008, size: 0.1 - i * 0.003, col: sc, em: true });
        FX.wave(P.x + Math.sin(P.yaw) * 2.4, P.z + Math.cos(P.yaw) * 2.4, 0.1, 0.9, 0.2, sc, { width: 0.07 });
        swingHits(P.yaw, 2.6, 0.5, 30 * (whet('w_dstr') ? 2 : 1), 'attack', 7, crit);
      }
      if (P.st > 0.38) P.state = 'idle';
    } else if (P.state === 'special') {
      const R = 2.6 * (whet('w_spc') ? 1.4 : 1);
      if (P.st < 0.12) {
        if (hasBoon('f_spc')) for (const e of G.foes) if (!e.dead && dist(e, P) < R + 2.5) { const d = dist(e, P) || 1; WORLD.move(e, ((P.x - e.x) / d) * 9 * dt, ((P.z - e.z) / d) * 9 * dt, e.fly); }
      }
      if (!P.struck && P.st > 0.12) {
        P.struck = true;
        let dmg = 30 + (hasBoon('f_spc') ? bv('f_spc') : 0);
        const sc = slashCols('special');
        if (isBow()) volley(P.yaw, Math.round(dmg * 0.55));
        else {
        FX.arc(P.x, 0.85, P.z, P.yaw, R * 0.55, R, 0, TAU, sc, 0.26);
        FX.wave(P.x, P.z, 0.5, R + 0.6, 0.38, sc, { width: 0.13, thick: true, dust: 4 });
        FX.wave(P.x, P.z, 0.3, R * 0.7, 0.3, [8, 20], { width: 0.07 });
        // wind streaks spiralling outward
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * TAU, r0 = 0.6 + Math.random() * 0.6;
          FX.spawn({ x: P.x + Math.cos(a) * r0, y: rnd(0.3, 1.3), z: P.z + Math.sin(a) * r0, vx: Math.cos(a) * 7 - Math.sin(a) * 9, vz: Math.sin(a) * 7 + Math.cos(a) * 9, drag: 4, life: rnd(0.25, 0.45), size: rnd(0.04, 0.07), col: pickr(sc), em: true });
        }
        for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; FX.stain(P.x + Math.cos(a) * (R - 0.3), P.z + Math.sin(a) * (R - 0.3), 0.18, 2, 1.6); }
        G.flashLight(P.x, P.z, [1, 0.9, 0.7], R + 2, 0.18);
        FX.kick(0.15);
        swingHits(P.yaw, R, 9, dmg, 'special', 8, false, true);
        }
        if (hasBoon('r_spc')) {
          let near = null, nd = R + 3;
          for (const e of G.foes) if (!e.dead && dist(e, P) < nd) { nd = dist(e, P); near = e; }
          if (near) { damageFoe(near, bv('r_spc'), { src: 'boon', color: '#ffe08a' }); chainLightning(near, bv('r_spc'), 3); }
        }
        if (hasBoon('t_spc')) {
          shoot({ x: P.x, z: P.z, y: 0.9, vx: Math.sin(P.yaw) * 13, vz: Math.cos(P.yaw) * 13, dmg: bv('t_spc'), team: 'player', r: 0.8, life: 0.75, kind: 'crescent', scale: 2, pierce: true, src: 'boon', knock: 5, overVoid: true });
        }
        if (hasBoon('s_spc')) {
          for (const e of G.foes) if (!e.dead && dist(e, P) < R + 1.5) { const d = dist(e, P) || 1; e.vx += ((e.x - P.x) / d) * 16 / (e.mass || 1); e.vz += ((e.z - P.z) / d) * 16 / (e.mass || 1); e.riptide = bv('s_spc'); }
          FX.splash(P.x, 0.3, P.z, 34, { speed: 8, up: 2.5, size: 0.055, ringR: R + 1 });
        }
        if (hasBoon('h_spc')) { P.barrier = bv('h_spc'); P.barrierT = 4; FX.wave(P.x, P.z, 0.3, 1.6, 0.3, [20, 19, 8], { width: 0.08, thick: true }); }
        if (hasBoon('b_spc')) {
          const v = bv('b_spc');
          FX.splash(P.x, 0.3, P.z, 40, { speed: 7, up: 3, ringR: 3.4 });
          FX.wave(P.x, P.z, 0.4, 3.4, 0.45, [26, 42, 25], { width: 0.1, thick: true });
          for (const e of G.foes) if (!e.dead && dist(e, P) < 3.4 + e.r) { damageFoe(e, v, { src: 'boon', color: '#ff8fc8' }); e.drench = Math.max(e.drench, 3); }
        }
        if (hasBoon('f_vortex')) G.vortices.push({ x: P.x + Math.sin(P.yaw) * 1.5, z: P.z + Math.cos(P.yaw) * 1.5, t: 0, life: 2.5, dmg: bv('f_vortex'), tick: 0 });
        if (hasBoon('i_spc')) {
          G.foxfires = [{ a: 0, t: 6 }, { a: Math.PI, t: 6 }];
        }
      }
      if (P.st > 0.55) P.state = 'idle';
    } else if (P.state === 'cast') {
      if (P.st > 0.25) P.state = 'idle';
    }
  }

  // target pose for this frame; [rx, ry, rz, dx, dy, dz]. The blade's angles are relative to the arm.
  function pose() {
    const P = G.player;
    const p = {};
    const w = Math.sin(P.walk);
    const t = G.time;
    const sway = [Math.sin(t * 2.3) * 0.12, Math.sin(t * 1.7) * 0.15, 0];
    p.scarf = sway;
    if (P.state === 'run') {
      const b = Math.abs(Math.cos(P.walk)) * 0.05;
      const f = P.fwd ?? 1, sd = P.side ?? 0;
      // legs step forward, backward or across depending on the direction of travel
      const stride = 0.75 * (f >= 0 ? 1 : -1) * (0.45 + 0.55 * Math.abs(f));
      p.legL = [w * stride, 0, sd * w * 0.35 + 0.05 * sd];
      p.legR = [-w * stride, 0, -sd * w * 0.35 + 0.05 * sd];
      p.body = [0.2 * f, -w * 0.08, -0.12 * sd, 0, b, 0];
      p.head = [-0.05, w * 0.05, 0, 0, b, 0];
      if (G.aimOn) {
        // sword held in guard toward the cursor while moving
        p.arm = [-0.05 + w * 0.04, 0, 0, 0, b, 0];
        p.blade = [0.15, 0, 0];
      } else {
        p.arm = [0.55 + w * 0.12, 0.1, 0, 0, b, 0];
        p.blade = [2.55, 0, 0];
      }
      p.scarf = [-0.45 + Math.sin(t * 9) * 0.12, Math.sin(t * 7) * 0.25, 0, 0, b, 0];
    } else if (P.state === 'attack' && isBow()) {
      // draw and loose: the bow arm straight out toward the target, the body side-on
      const A = P.atk;
      const k = clamp(P.st / (A.wind + A.act), 0, 1);
      p.arm = [-1.5, -0.25, 0];
      p.body = [0.08, -0.55 + k * 0.1, 0];
      p.head = [0, 0.45, 0];
      p.legL = [0.35, 0, 0.1];
      p.legR = [-0.3, 0, -0.1];
      p.scarf = [-0.25, 0.5, 0];
    } else if (P.state === 'special' && isBow()) {
      p.arm = [-1.55, 0, 0];
      p.body = [0.15, -0.5, 0];
      p.head = [0, 0.4, 0];
      p.legL = [0.5, 0, 0];
      p.legR = [-0.4, 0, 0];
    } else if (P.state === 'attack') {
      const A = P.atk;
      const k = clamp((P.st - A.wind) / (A.act + 0.02), 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      const pre = clamp(P.st / A.wind, 0, 1);
      if (P.combo === 0) { p.arm = [-0.55, lerp(1.0 + 0.5 * pre, -1.7, e), 0]; p.blade = [1.25, 0, 0]; }
      else if (P.combo === 1) { p.arm = [-0.55, lerp(-1.4 - 0.4 * pre, 1.5, e), 0]; p.blade = [1.25, 0, 0]; }
      else { p.arm = [lerp(-2.5 * pre - 0.1, 0.55, e), 0, 0]; p.blade = [0.3, 0, 0]; }
      const twist = P.combo === 0 ? lerp(0.45, -0.5, e) : P.combo === 1 ? lerp(-0.45, 0.5, e) : 0;
      p.body = [0.22 + (P.combo === 2 ? e * 0.25 : 0), twist, 0];
      p.head = [0, twist * 0.5, 0];
      p.legL = [0.45, 0, 0];
      p.legR = [-0.35, 0, 0];
      p.scarf = [-0.3, -twist, 0];
    } else if (P.state === 'dstrike') {
      p.arm = [-0.75, -0.15, 0];
      p.blade = [1.4, 0, 0];
      p.body = [0.45, 0.2, 0];
      p.legL = [0.9, 0, 0];
      p.legR = [-0.8, 0, 0];
      p.scarf = [-0.7, 0, 0];
    } else if (P.state === 'special') {
      const k = clamp(P.st / 0.45, 0, 1);
      const spin = k * TAU;
      p.arm = [-0.6, -1.2, 0];
      p.blade = [1.3, 0, 0];
      for (const n of ['body', 'head', 'legL', 'legR', 'scarf']) p[n] = [n === 'body' ? 0.15 : 0, spin, 0];
      p.arm[1] += spin;
      p.scarf[0] = -0.6;
    } else if (P.state === 'cast') {
      p.arm = [-1.5, 0.4, 0];
      p.blade = [1.0, 0, 0];
      p.body = [0.1, -0.35, 0];
    } else if (P.state === 'dash') {
      p.body = [0.55, 0, 0];
      p.head = [0.25, 0, 0];
      p.arm = [0.7, 0, 0];
      p.blade = [2.5, 0, 0];
      p.legL = [-0.7, 0, 0];
      p.legR = [-0.9, 0, 0];
      p.scarf = [-0.9, 0, 0];
    } else if (P.state === 'dead') {
      const k = Math.min(1.35, P.st * 3);
      const dy = -Math.min(0.55, P.st);
      for (const n of ['body', 'head', 'arm', 'scarf']) p[n] = [k, 0, 0, 0, dy, 0];
      p.blade = [1.5, 0, 0];
      p.legL = [0.3, 0, 0];
      p.legR = [-0.2, 0, 0];
    } else {
      const b = Math.sin(t * 2.4) * 0.025;
      p.body = [0.04, 0, 0, 0, b, 0];
      p.head = [0, Math.sin(t * 0.6) * 0.1, 0, 0, b, 0];
      p.arm = [0.02, 0, 0, 0, b, 0];
      p.blade = [Math.sin(t * 2.4) * 0.04, 0, 0];
    }
    // ease from the shown pose towards the target; attacks snap harder
    const S = P.poseShown || (P.poseShown = {});
    const f = P.state === 'attack' || P.state === 'dstrike' ? 0.75 : P.state === 'special' ? 1 : 0.35;
    for (const n of ['legL', 'legR', 'body', 'head', 'scarf', 'arm', 'blade']) {
      const tg = p[n] || [0, 0, 0, 0, 0, 0];
      const cur = S[n] || (S[n] = [0, 0, 0, 0, 0, 0]);
      for (let i = 0; i < 6; i++) {
        const v = tg[i] || 0;
        cur[i] = i < 3 ? cur[i] + angDiff(cur[i], v) * f : cur[i] + (v - cur[i]) * f;
      }
      P.pose[n] = cur;
    }
  }
  // the blade's base and tip in the world, from the matrices of the last draw
  const BL = [0, Math.sin(0.7), Math.cos(0.7)];
  function bladePoint(k) {
    const L = _L.blade;
    if (!L) return null;
    const lx = BL[0] * k, ly = BL[1] * k, lz = BL[2] * k;
    const x = L[0] * lx + L[4] * ly + L[8] * lz + L[12], y = L[1] * lx + L[5] * ly + L[9] * lz + L[13], z = L[2] * lx + L[6] * ly + L[10] * lz + L[14];
    return [_m[0] * x + _m[4] * y + _m[8] * z + _m[12], _m[1] * x + _m[5] * y + _m[9] * z + _m[13], _m[2] * x + _m[6] * y + _m[10] * z + _m[14]];
  }
  // ---- the weapon takes on the look of the kami whose blessing is on the Attack
  const STYLE = {
    raijin: { tint: [1, 0.85, 0.35, 0.65], glow: [0.5, 0.42, 0.1] },
    fujin: { tint: [0.6, 0.98, 1, 0.5], glow: [0.12, 0.25, 0.28] },
    amaterasu: { tint: [1, 0.45, 0.15, 0.7], glow: [0.6, 0.22, 0.03] },
    tsukuyomi: { tint: [0.75, 0.6, 1, 0.55], glow: [0.18, 0.12, 0.35] },
    susanoo: { tint: [0.25, 0.65, 1, 0.7], glow: [0.06, 0.24, 0.45] },
    inari: { tint: [1, 0.35, 0.3, 0.55], glow: [0.3, 0.06, 0.04] },
    hachiman: { tint: [1, 0.95, 0.75, 0.5], glow: [0.3, 0.26, 0.12] },
    benzaiten: { tint: [1, 0.55, 0.85, 0.5], glow: [0.3, 0.1, 0.22] },
    uzume: { tint: [0.65, 1, 0.45, 0.5], glow: [0.15, 0.3, 0.06] }
  };
  function attackGod() {
    for (const b of G.run.boons) { const d = BON(b.id); if (d && d.slot === 'attack') return d.god; }
    return null;
  }
  const BON = id => BOON_BY_ID[id];
  // what streams off the blade (or bow) for each kami, a few times a frame
  function weaponAura(g, pt, dir) {
    const [x, y, z] = pt;
    // all small and fleeting: the blade's colour carries the look, these only hint at the element
    if (g === 'amaterasu') { for (let i = 0; i < 3; i++) FX.spawn({ x: x + rnd(-0.02, 0.02), y, z: z + rnd(-0.02, 0.02), vx: rnd(-0.15, 0.15), vy: rnd(0.6, 1.1), vz: rnd(-0.15, 0.15), life: rnd(0.15, 0.25), size: 0.01, col: [20, 19, 43, 13], em: true, shrink: true, streak: 0.03 }); }
    else if (g === 'susanoo') { if (Math.random() < 0.4) FX.drip(x, y, z); else FX.spawn({ x, y, z, vy: -0.1, life: 0.3, size: 0.012, col: [26, 25, 44], em: true, alpha: 0.8, fade: true }); }
    else if (g === 'raijin') { FX.spawn({ x, y, z, vx: rnd(-2.5, 2.5), vy: rnd(-1.5, 2.5), vz: rnd(-2.5, 2.5), drag: 8, life: 0.08, size: 0.01, col: [20, 19, 8], em: true, streak: 0.03 }); if (Math.random() < 0.04) jagSmall(x, y, z); }
    else if (g === 'fujin') FX.spawn({ x, y, z, vx: dir[0] * 1.2 + rnd(-0.4, 0.4), vy: rnd(0, 0.4), vz: dir[1] * 1.2 + rnd(-0.4, 0.4), drag: 2, life: 0.3, size: 0.012, col: [26, 25, 8], em: true, streak: 0.1, alpha: 0.7, fade: true });
    else if (g === 'tsukuyomi') FX.spawn({ x, y, z, vy: -0.2, life: 0.5, size: 0.014, col: [8, 38, 37], em: true, alpha: 0.8, fade: true });
    else if (g === 'inari') FX.spawn({ x, y, z, vy: 0.7, life: 0.3, size: 0.016, col: [20, 14, 13, 42], em: true, alpha: 0.85, fade: true, shrink: true });
    else if (g === 'hachiman') FX.spawn({ x, y, z, life: 0.12, size: 0.016, col: [20, 19, 8], em: true });
    else if (g === 'benzaiten') FX.spawn({ x, y, z, vy: 0.4, life: 0.45, size: 0.013, col: [42, 14, 26], em: true, alpha: 0.85, fade: true });
    else if (g === 'uzume') FX.spawn({ x, y, z, vx: rnd(-0.4, 0.4), vy: rnd(0.2, 0.8), vz: rnd(-0.4, 0.4), g: 2, life: 0.45, size: 0.014, col: pickr([[45, 30], [42, 14], [19, 18], [25, 44]]), em: true });
  }
  // a tiny crackle of lightning hopping along the steel
  function jagSmall(x, y, z) {
    let px = x, py = y, pz = z;
    for (let i = 0; i < 4; i++) {
      const nx = px + rnd(-0.12, 0.12), ny = py + rnd(-0.12, 0.12), nz = pz + rnd(-0.12, 0.12);
      for (let k = 0; k < 3; k++) FX.spawn({ x: lerp(px, nx, k / 3), y: lerp(py, ny, k / 3), z: lerp(pz, nz, k / 3), life: 0.06, size: 0.022, col: 20, em: true });
      px = nx; py = ny; pz = nz;
    }
  }
  function trail() {
    const P = G.player;
    if (isBow()) return;
    const base = bladePoint(0.3), tip = bladePoint(1.15);
    if (!base) return;
    const cutting = (P.state === 'attack' && P.st > P.atk.wind * 0.6 && P.st < P.atk.wind + P.atk.act + 0.06) || (P.state === 'dstrike' && P.st < 0.2) || (P.state === 'special' && P.st > 0.05 && P.st < 0.48);
    const prev = P.bladePrev;
    P.bladePrev = { base, tip };
    if (!cutting || !prev) return;
    const cols = slashCols(P.state === 'special' ? 'special' : 'attack');
    const d = Math.hypot(tip[0] - prev.tip[0], tip[1] - prev.tip[1], tip[2] - prev.tip[2]);
    const n = Math.min(24, Math.ceil(d / 0.06));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const b = [lerp(prev.base[0], base[0], u), lerp(prev.base[1], base[1], u), lerp(prev.base[2], base[2], u)];
      const t2 = [lerp(prev.tip[0], tip[0], u), lerp(prev.tip[1], tip[1], u), lerp(prev.tip[2], tip[2], u)];
      for (let j = 0; j < 6; j++) {
        const v = j / 5;
        // white at the cutting edge, the kami's colours toward the hilt
        const c = cols[Math.min(cols.length - 1, Math.floor((1 - v) * cols.length))];
        FX.spawn({ x: lerp(b[0], t2[0], v), y: lerp(b[1], t2[1], v), z: lerp(b[2], t2[2], v), life: 0.1 + 0.08 * v + 0.05 * u, size: 0.05 + 0.04 * v, col: c, em: true, shrink: true, floor: false });
      }
    }
    if (Math.random() < 0.6) FX.spawn({ x: tip[0], y: tip[1], z: tip[2], vx: rnd(-2, 2), vy: rnd(0, 2), vz: rnd(-2, 2), life: 0.25, size: 0.04, col: cols[1], em: true, g: 6 });
  }
  function draw() {
    const P = G.player;
    pose();
    if (P.ghosts) for (let i = P.ghosts.length - 1; i >= 0; i--) {
      const g = P.ghosts[i];
      g.t += G.frameDt || 0.016;
      if (g.t > 0.28) { P.ghosts.splice(i, 1); continue; }
      drawModel('hero', g.x, 0, g.z, g.yaw, 1, g.pose, { tint: [0.42, 0.25, 0.95, 0.8], fade: 0.55 * (1 - g.t / 0.28) });
    }
    const o = {};
    const pj = joltOf(P.hitJ);
    if (pj) o.jolt = pj;
    if (P.flash > 0) o.flash = [0.8, 0.3, 0.3];
    if (P.inv > 0 && P.state !== 'dash' && Math.floor(G.time * 20) % 2) o.fade = 0.55;
    if (P.state === 'dash') o.tint = [0.3, 0.2, 0.6, 0.35];
    const s = P.state === 'dead' ? 1 : 1;
    // wading: knee-deep in the river shallows, with ripples and splashes as you move
    const wet = WORLD.wet(P.x, P.z);
    P.wade = lerp(P.wade || 0, wet ? 1 : 0, 0.25);
    const mv = Math.hypot(P.x - (P.wx ?? P.x), P.z - (P.wz ?? P.z));
    P.wx = P.x; P.wz = P.z;
    if (wet && mv > 0.01) {
      P.rippleT = (P.rippleT || 0) - (G.frameDt || 0.016);
      if (P.rippleT <= 0) {
        P.rippleT = P.state === 'dash' ? 0.05 : 0.2;
        FX.wave(P.x, P.z, 0.15, 0.9, 0.55, [23, 24, 25, 7], { width: 0.05 });
        FX.burst(P.x, 0.05, P.z, P.state === 'dash' ? 8 : 4, { col: [23, 24, 25, 7], speed: 2.2, up: 2.2, size: 0.04, em: false });
        if (P.state === 'dash') SFX.play('shoot', 200, P.x, P.z);
      }
    }
    if (isBow()) {
      drawModel('hero', P.x, -0.16 * P.wade, P.z, P.yaw, s, Object.assign({}, P.pose, { blade: { hide: true } }), o);
      // the bow in her hand: the hand is where the sword's grip would be
      const md = ASSETS.models.hero, ap = md.parts.arm.pivot, bp = md.parts.blade.pivot;
      const h = partPoint('arm', bp[0] - ap[0], bp[1] - ap[1], bp[2] - ap[2]);
      const aiming = P.state === 'attack' || P.state === 'special';
      const g = attackGod(), st = g && STYLE[g];
      drawPart('yumi', 'bow', h[0], h[1] + (aiming ? 0.05 : -0.1), h[2], P.yaw + Math.PI + (aiming ? 0 : 0.6), 1.15, aiming ? 0 : -0.25, aiming ? -0.2 : 0.15, st ? Object.assign({}, o, { tint: st.tint, flash: st.glow }) : o);
      if (st && Math.random() < (aiming ? 0.4 : 0.12)) weaponAura(g, [h[0] + rnd(-0.1, 0.1), h[1] + rnd(-0.6, 1.2), h[2] + rnd(-0.1, 0.1)], [Math.sin(P.yaw), Math.cos(P.yaw)]);
      if (P.state === 'attack' && P.st < P.atk.wind + 0.02) drawModel('ya', h[0] + Math.sin(P.yaw) * 0.15, h[1] + 0.12, h[2] + Math.cos(P.yaw) * 0.15, P.yaw, P.atk.power ? 1.9 : 1.5, null, {});
    } else {
      // the katana takes the colour of the Attack's kami, and something of its nature streams off the steel
      const g = attackGod(), st = g && STYLE[g];
      if (st) o.parts = { blade: { tint: st.tint, flash: st.glow } };
      drawModel('hero', P.x, -0.16 * P.wade, P.z, P.yaw, s, P.pose, o);
      if (st) {
        // a faint hint at rest, a little more while swinging
        const swinging = P.state === 'attack' || P.state === 'special';
        if (Math.random() < (swinging ? 0.5 : 0.15)) { const pt = bladePoint(rnd(0.45, 1.1)); if (pt) weaponAura(g, pt, [Math.sin(P.yaw), Math.cos(P.yaw)]); }
      }
    }
    trail();
    if (G.aimOn && P.state !== 'dead' && G.state === 'play') {
      // a small chevron on the floor where the next blow will land
      const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), sx = fz, sz = -fx;
      for (let i = -3; i <= 3; i++) {
        const back = Math.abs(i) * 0.12, r = 1.55 - back;
        FX.decal(P.x + fx * r + sx * i * 0.13, P.z + fz * r + sz * i * 0.13, 0.055, i === 0 ? 20 : 18, 0.85);
      }
    }
    FX.shadow(P.x, P.z, 0.55);
    if (P.decoy) {
      drawModel('hero', P.decoy.x, 0, P.decoy.z, P.decoy.yaw, 1, null, { tint: [0.5, 0.35, 0.9, 0.7], fade: 0.6 + 0.3 * Math.sin(G.time * 10) });
    }
    if (P.shield > 0 && Math.random() < 0.3) FX.spawn({ x: P.x + rnd(-0.6, 0.6), y: rnd(0.2, 1.8), z: P.z + rnd(-0.6, 0.6), life: 0.4, size: 0.04, col: 38, em: true, vy: 0.5 });
  }
  return { update, draw };
})();

