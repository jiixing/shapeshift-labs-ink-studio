// ---- entities.js
// Everything that moves: Nagi, the foes of Yomi, the three great foes, projectiles and pickups.
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const angTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az); // yaw facing +z
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pickr = arr => arr[(Math.random() * arr.length) | 0];

// ---- model drawing with a pose: { part: [rx, ry, rz, dx, dy, dz, s] }
const _m = new Float32Array(16), _p = new Float32Array(16), _o = new Float32Array(16);
// parts that ride on another part (the katana in Nagi's hand)
const PART_PARENT = { hero: { blade: 'arm' }, oni: { club: 'armR' }, skel: { spear: 'arm' }, gasha: {} };
const _L = {};
function drawModel(id, x, y, z, yaw, scale, pose, o) {
  const md = ASSETS.models[id];
  if (!md) return;
  if (o && o.jolt) { x += o.jolt[0]; z += o.jolt[1]; y += o.jolt[2] || 0; }
  MX.trs(_m, x, y, z, yaw, scale);
  const par = PART_PARENT[id];
  for (const p of md.list) {
    const q = pose && pose[p.name];
    if (q && q.hide && !par) continue;
    const pp = par && par[p.name] && md.parts[par[p.name]];
    const bx = pp ? p.pivot[0] - pp.pivot[0] : p.pivot[0], by = pp ? p.pivot[1] - pp.pivot[1] : p.pivot[1], bz = pp ? p.pivot[2] - pp.pivot[2] : p.pivot[2];
    MX.rotAbout(_p, bx + (q ? q[3] || 0 : 0), by + (q ? q[4] || 0 : 0), bz + (q ? q[5] || 0 : 0), q ? q[0] || 0 : 0, q ? q[1] || 0 : 0, q ? q[2] || 0 : 0);
    if (q && q[6]) for (let k = 0; k < 11; k++) if (k % 4 !== 3) _p[k] *= q[6];
    if (pp && _L[pp.name]) MX.mul(_p, _L[pp.name], _p);
    if (par) (_L[p.name] || (_L[p.name] = new Float32Array(16))).set(_p);
    if (q && q.hide) continue; // hidden parts still place their children
    MX.mul(_o, _m, _p);
    // a part can be drawn with its own look (a blade glowing with a kami's power)
    GFX.draw(p.buf, Object.assign({ model: _o }, o, o && o.parts && o.parts[p.name]));
  }
}
// a part stretched between two points: its local z (one unit long) runs from A to B, its girth scaled by th
const _bm = new Float32Array(16);
function drawBone(id, part, A, B, th, o) {
  const p = ASSETS.models[id].parts[part];
  if (o && o.jolt) { A = [A[0] + o.jolt[0], A[1], A[2] + o.jolt[1]]; B = [B[0] + o.jolt[0], B[1], B[2] + o.jolt[1]]; }
  let fx = B[0] - A[0], fy = B[1] - A[1], fz = B[2] - A[2];
  const L = Math.hypot(fx, fy, fz) || 1e-4;
  fx /= L; fy /= L; fz /= L;
  let ux = 0, uy = 1, uz = 0;
  if (Math.abs(fy) > 0.95) { ux = 1; uy = 0; }
  // right = up x f, up' = f x right
  let rx = uy * fz - uz * fy, ry = uz * fx - ux * fz, rz = ux * fy - uy * fx;
  const rl = Math.hypot(rx, ry, rz); rx /= rl; ry /= rl; rz /= rl;
  const vx = fy * rz - fz * ry, vy = fz * rx - fx * rz, vz = fx * ry - fy * rx;
  _bm.set([rx * th, ry * th, rz * th, 0, vx * th, vy * th, vz * th, 0, fx * L, fy * L, fz * L, 0, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2, 1]);
  GFX.draw(p.buf, Object.assign({ model: _bm }, o));
}
// a point given in a drawn model's part space, in the world (the model must be listed in PART_PARENT so its part matrices are kept)
function partPoint(part, lx, ly, lz) {
  const L = _L[part];
  const x = L[0] * lx + L[4] * ly + L[8] * lz + L[12], y = L[1] * lx + L[5] * ly + L[9] * lz + L[13], z = L[2] * lx + L[6] * ly + L[10] * lz + L[14];
  return [_m[0] * x + _m[4] * y + _m[8] * z + _m[12], _m[1] * x + _m[5] * y + _m[9] * z + _m[13], _m[2] * x + _m[6] * y + _m[10] * z + _m[14]];
}
// a single part placed with its own world transform (boss hands, serpent necks)
function drawPart(id, part, x, y, z, yaw, scale, rx, rz, o) {
  const p = ASSETS.models[id].parts[part];
  if (o && o.jolt) { x += o.jolt[0]; z += o.jolt[1]; }
  MX.trs(_m, x, y, z, yaw, scale);
  MX.rotAbout(_p, 0, 0, 0, rx || 0, 0, rz || 0);
  MX.mul(_o, _m, _p);
  GFX.draw(p.buf, Object.assign({ model: _o }, o));
}
// the snap of a blow landing: a quick shove away from the hit that springs back
function joltOf(J) {
  if (!J || J.t >= J.d) return null;
  const k = J.t / J.d, s = (k < 0.18 ? k / 0.18 : Math.pow(1 - (k - 0.18) / 0.82, 2)) * J.a;
  return [J.x * s, J.z * s, -s * 0.15];
}
function flashOpts(e) {
  const o = {};
  const j = joltOf(e.hitJ);
  if (j) o.jolt = j;
  if (e.flash > 0) { const f = Math.min(e.boss ? 0.22 : 0.55, e.flash * 5); o.flash = [f, f * 0.9, f * 0.8]; }
  const TT = e.tier ? TIERS[e.tier] : null;
  if (TT) { o.mul = TT.mul; o.tint = TT.tint; }
  if (e.tint) o.tint = e.tint;
  if (e.fade !== undefined) o.fade = e.fade;
  return o;
}

// ================================================================== the player
function makePlayer(meta) {
  const P = {
    x: 0, z: 0, y: 0, r: 0.42, yaw: 0, vx: 0, vz: 0, team: 'player',
    maxhp: 50 + 5 * (meta.vit || 0), hp: 0, state: 'idle', st: 0, combo: 0, comboT: 0,
    dashes: 1 + (meta.dash || 0), dashMax: 1 + (meta.dash || 0), dashCd: 0, dashT: 0, dashDir: [0, 1], postDash: 0,
    casts: 1, castMax: 1, castCd: 0, inv: 0, flash: 0, walk: 0, speed: 6.2, hitSet: null,
    swingDir: 0, specialCd: 0, buffer: null, bufferT: 0, foxCrit: false, shield: 0, defy: meta.defy || 0,
    pose: {}, trail: 0, decoy: null
  };
  P.hp = P.maxhp;
  return P;
}

// ================================================================== damage and statuses
function boonOf(slot) {
  return G.run.boons.find(b => BOON_BY_ID[b.id].slot === slot);
}
function hasBoon(id) {
  return G.run.boons.find(b => b.id === id);
}
function bv(id) {
  const b = hasBoon(id);
  return b ? boonValue(b) : 0;
}
function whet(id) {
  return G.run.whets.includes(id);
}
function critChance(kind) {
  let c = whet('w_crit') ? 0.08 : 0;
  if (kind === 'attack') c += (bv('i_atk') + bv('t_atk')) / 100;
  c += bv('i_tails') / 100;
  return c;
}
// src: 'attack' | 'special' | 'cast' | 'dash' | 'boon' | 'foe'
function damageFoe(e, amt, o) {
  if (e.dead || e.inv > 0 || e.spawning > 0) return 0;
  o = o || {};
  let a = amt;
  if (o.src !== 'foe') {
    if (G.meta.strike && e.hp >= e.maxhp && !e.boss) a *= 1 + 0.15 * G.meta.strike;
    if ((o.src === 'attack' || o.src === 'special') && whet('w_dmg')) a *= 1.25;
    if ((o.src === 'attack' || o.src === 'special') && G.meta.blade) a *= 1 + 0.08 * G.meta.blade;
    if (e.jolt > 0 && hasBoon('r_charge')) a *= 1 + bv('r_charge') / 100;
    if (e.weak > 0 && hasBoon('t_wax')) a *= 1 + bv('t_wax') / 100;
    if (e.drench > 0 && hasBoon('s_mael')) a *= 1 + bv('s_mael') / 100;
    if (G.player.pathT > 0 && hasBoon('t_path')) a *= 1 + bv('t_path') / 100;
    if ((e.tier > 0 || e.boss) && hasBoon('h_vet')) a *= 1 + bv('h_vet') / 100;
    if (o.src === 'attack' && hasBoon('u_atk') && G.time - (G.player.rhythmT || -9) < 2) a *= 1 + (bv('u_atk') * (G.player.rhythm || 0)) / 100;
    if (hasBoon('u_grace') && G.time - (G.player.lastHurt || -99) > 4) a *= 1 + bv('u_grace') / 100;
    // standing by Hachiman's war banner
    for (const b of G.banners || []) if (Math.hypot(G.player.x - b.x, G.player.z - b.z) < 3.5) { a *= 1 + b.v / 100; break; }
    if (o.src === 'attack' && hasBoon('s_atk')) a *= 1 + bv('s_atk') / 100;
    if (o.src === 'special' && hasBoon('a_spc')) a *= 1 + bv('a_spc') / 100;
    if (hasBoon('s_pas') && (e.armor > 0 || e.boss)) a *= 1 + bv('s_pas') / 100;
    let cc = o.crit ? 1 : critChance(o.src);
    if (e.drench > 0 && hasBoon('d_si')) cc += bv('d_si') / 100;
    if (Math.random() < cc) {
      let mult = 3;
      if (e.burn && e.burn.n > 0 && hasBoon('d_at')) mult *= 1 + bv('d_at') / 100;
      a *= mult;
      o.isCrit = true;
      if (hasBoon('t_drink') && !(G.drinkCd > G.time)) { G.drinkCd = G.time + 0.25; healPlayer(bv('t_drink')); }
    }
  }
  a = Math.round(a);
  // where it landed: a hit on one part of a many-part foe (a serpent's head) shows there, and that part takes it
  const hx = o.at ? o.at.x : e.x, hz = o.at ? o.at.z : e.z;
  // a nurikabe shrugs off blows to its face: strike it from the side or behind
  if (e.front && o.src !== 'boon' && o.src !== 'note' && o.src !== 'echo') {
    const fx = o.knock ? -o.knock[0] : G.player.x - e.x, fz = o.knock ? -o.knock[1] : G.player.z - e.z;
    const L = Math.hypot(fx, fz) || 1;
    if ((fx / L) * Math.sin(e.yaw) + (fz / L) * Math.cos(e.yaw) > 0.5) {
      a = Math.round(a * 0.15);
      if (!(e.blockT > G.time)) { e.blockT = G.time + 0.3; FX.text(e.x, (e.h || 2) + 0.4, e.z, 'BLOCKED', '#b9b3c7'); FX.sparks(e.x + Math.sin(e.yaw) * 0.8, 1.3, e.z + Math.cos(e.yaw) * 0.8, fx, fz, 10, [7, 8, 20]); SFX.play('block', 120); }
    }
  }
  if (e.onPartHit) a = e.onPartHit(a, o.at && o.at.part, o);
  if (e.armor > 0) {
    const ab = Math.min(e.armor, a);
    e.armor -= ab;
    a -= ab;
    if (e.armor <= 0) {
      FX.burst(e.x, 1, e.z, 14, { col: [6, 7, 8], speed: 5, size: 0.08 });
      SFX.play('shield');
    }
    e.hp -= a;
    if (SETTINGS.numbers) FX.text(hx, (e.h || 1.5) + 0.3, hz, ab + a, '#b9b3c7', o.isCrit);
  } else {
    e.hp -= a;
    if (SETTINGS.numbers) FX.text(hx, (o.at && o.at.y) || (e.h || 1.5) + 0.3, hz, a, o.isCrit ? '#ffe08a' : o.color || '#e6e1ec', o.isCrit);
  }
  e.flash = 0.12;
  e.hurtT = 0.2;
  // Echo: a blow that strikes twice
  if (hasBoon('b_echo') && o.src !== 'echo' && o.src !== 'note' && Math.random() < bv('b_echo') / 100) {
    const v = Math.max(1, Math.round(a * 0.5)), ex = e;
    later(() => {
      if (ex.dead) return;
      FX.wave(ex.x, ex.z, 0.2, 0.9, 0.25, [42, 26], { width: 0.05 });
      damageFoe(ex, v * (hasBoon('d_bs') ? 1 + bv('d_bs') / 100 : 1), { src: 'echo', color: '#ff8fc8' });
      if (hasBoon('d_bs')) ex.drench = Math.max(ex.drench, 3);
    }, 220);
  }
  {
    // shove the model away from the blow; heavier things move less, crits snap harder
    let dx = o.knock ? o.knock[0] : hx - G.player.x, dz = o.knock ? o.knock[1] : hz - G.player.z;
    const L = Math.hypot(dx, dz) || 1;
    const amt = Math.min(0.42, (0.14 + Math.min(1, a / 40) * 0.18) * (o.isCrit ? 1.5 : 1) / Math.sqrt(e.boss ? 6 : Math.max(1, e.mass || 1)));
    e.hitJ = { x: dx / L, z: dz / L, a: amt, t: 0, d: o.isCrit ? 0.2 : 0.15 };
  }
  if (o.src === 'attack' || o.src === 'special' || o.src === 'cast' || o.src === 'dash') {
    const P = G.player, dx = hx - P.x, dz = hz - P.z;
    const hy = o.at && o.at.y ? o.at.y : Math.min(1.4, (e.h || 1.5) * 0.55);
    FX.sparks(hx - dx * 0.15, hy, hz - dz * 0.15, dx, dz, o.isCrit ? 18 : 9, o.isCrit ? [20, 19, 18, 14] : [20, 8, 19]);
    bleed(e, hx, hy, hz, dx, dz, a, o.isCrit);
    if (SETTINGS.flash !== 'reduced') FX.spawn({ x: hx - dx * 0.2, y: hy, z: hz - dz * 0.2, life: 0.07, size: o.isCrit ? 0.45 : 0.28, col: 20, em: true, shrink: true });
    if (o.isCrit) FX.wave(e.x, e.z, 0.2, 1.4, 0.25, [20, 19], { width: 0.08 });
  }
  if (o.isCrit) { SFX.play('crit', 40, e.x, e.z); G.hitstop = Math.max(G.hitstop, 0.06); }
  else SFX.play('hit', 30, e.x, e.z);
  if (o.knock && !e.boss) {
    const k = o.knock[2] / (e.mass || 1);
    e.vx += o.knock[0] * k;
    e.vz += o.knock[1] * k;
    if (e.stagger !== undefined && (e.mass || 1) < 2.5) e.stagger = Math.max(e.stagger, 0.15);
  }
  // Raijin's Static Charge
  if (o.src !== 'boon' && e.jolt > 0 && hasBoon('r_pas')) {
    e.jolt = 0;
    chainLightning(e, bv('r_pas'), 2, true);
  }
  if (o.src !== 'boon' && hasBoon('r_pas')) e.jolt = 4;
  if (e.hp <= 0) killFoe(e);
  return a;
}
function addBurn(e, n) {
  if (!e.burn) e.burn = { n: 0, t: 0 };
  e.burn.n = Math.min(5, e.burn.n + n);
  e.burn.t = 4;
}
// what comes out of each yokai when it is cut: blood for the fleshy ones, ichor, paper, bone chips, spirit-stuff
const BLOOD = { kappa: [27, 28, 29], kasa: [33, 34, 12, 8], skel: [6, 7, 8], wisp: [37, 38, 26], yurei: [37, 38, 26, 46], onibi: [13, 18, 19, 43], ittan: [7, 8, 33], gaki: [9, 10, 31], jorogumo: [46, 35, 9, 10] };
const SPIRIT = { wisp: 1, yurei: 1, onibi: 1 };
function bleed(e, x, y, z, dx, dz, amt, crit) {
  if (SETTINGS.gore === 'off') return;
  const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  const low = SETTINGS.gore === 'reduced';
  // reduced: no red, a little dark ink instead, and nothing left on the floor
  const cols = low ? [47, 35, 46] : BLOOD[e.type] || [9, 10, 11, 12], sp = SPIRIT[e.type] || low;
  const n = Math.round(Math.min(24, 6 + amt / 3) * (crit ? 1.6 : 1) * (low ? 0.4 : 1));
  const base = Math.atan2(dx, dz);
  for (let i = 0; i < n; i++) {
    // a spray thrown out of the far side of the wound, in the blow's direction
    const a = base + (Math.random() - 0.5) * 1.3, s = rnd(1.5, 5.5) * (crit ? 1.3 : 1);
    FX.spawn({ x: x + rnd(-0.05, 0.05), y: y + rnd(-0.1, 0.1), z: z + rnd(-0.05, 0.05), vx: Math.sin(a) * s, vy: rnd(0.5, 3.5), vz: Math.cos(a) * s, g: sp ? -0.5 : 15, drag: sp ? 2.5 : 0.6, life: sp ? rnd(0.4, 0.7) : rnd(0.7, 1.1), size: rnd(0.012, 0.03), col: pickr(cols), em: !!sp, streak: sp ? 0 : 0.008, fade: !!sp, alpha: sp ? 0.9 : undefined, stainOn: !sp, stainK: 2.6, stainLife: rnd(6, 9) });
  }
}
function killFoe(e) {
  if (e.dead) return;
  // the body breaks into its own splats, flung away from the killing blow
  if (!e.boss && !e.noGibs && SETTINGS.gore !== 'off') {
    const P = G.player, dx = e.x - P.x, dz = e.z - P.z, L = Math.hypot(dx, dz) || 1;
    try { GIBS.burst(e, [dx / L, dz / L], SPIRIT[e.type] || SETTINGS.gore === 'reduced'); e.gibbed = true; } catch (err) { console.warn(err); }
    // a pool spreading under the fleshy ones
    if (!SPIRIT[e.type] && SETTINGS.gore === 'full') { const c = BLOOD[e.type] || [9, 10, 11]; for (let i = 0; i < 7; i++) FX.stain(e.x + rnd(-0.35, 0.35) * e.scale + dx / L * 0.3, e.z + rnd(-0.35, 0.35) * e.scale + dz / L * 0.3, rnd(0.18, 0.32) * e.scale, c[Math.min(1, c.length - 1)], rnd(8, 11)); }
  }
  e.dead = true;
  e.deathT = 0;
  SFX.play('kill', 40, e.x, e.z);
  if (!e.gibbed) FX.burst(e.x, 0.8, e.z, 22, { col: e.boss ? [12, 13, 19, 20] : [1, 2, 3, 36, 37], speed: 6, size: 0.1, em: true, life: 0.7 });
  else FX.burst(e.x, (e.h || 1.4) * 0.5, e.z, 10, { col: [37, 38, 26], speed: 3, size: 0.025, em: true, life: 0.6, g: -2 });
  G.stats.kills++;
  if (e.type === 'onibi') onibiBurst(e, false);
  if (hasBoon('a_pas')) healPlayer(bv('a_pas'), true); // a flat 2 per kill, never boosted
  if (hasBoon('u_pas') && !e.boss) { const P = G.player; if (P.dashes < P.dashMax) { P.dashes++; FX.text(P.x, 2.2, P.z, '+DASH', '#9cf06b'); } }
  if (hasBoon('u_fest')) {
    // festival paper: a burst of coloured scraps that cuts the foes around
    const v = bv('u_fest'), x = e.x, z = e.z;
    for (let i = 0; i < 26; i++) FX.spawn({ x, y: 1, z, vx: rnd(-4, 4), vy: rnd(2, 6), vz: rnd(-4, 4), g: 6, drag: 2.5, life: 1.1, size: 0.05, col: pickr([[42], [45], [19], [25], [13], [8]]), em: true, sway: Math.random() * 6, floor: true });
    later(() => { for (const f of G.foes) if (!f.dead && f !== e && Math.hypot(f.x - x, f.z - z) < 2.4 + f.r) { damageFoe(f, v, { src: 'boon', color: '#9cf06b' }); if (hasBoon('d_ua')) addBurn(f, 1); } }, 80);
  }
  if (hasBoon('a_nova') && e.burn && e.burn.n > 0) {
    const v = bv('a_nova'), x = e.x, z = e.z;
    later(() => {
      FX.burst(x, 0.6, z, 40, { col: [13, 18, 19, 20], speed: 8, size: 0.1, up: 1.5 });
      FX.wave(x, z, 0.3, 2.6, 0.3, [13, 18, 19], { width: 0.12 });
      SFX.play('boom', 60, x, z);
      G.flashLight(x, z, [1, 0.6, 0.2], 5, 0.25);
      for (const f of G.foes) if (!f.dead && f !== e && Math.hypot(f.x - x, f.z - z) < 2.4 + f.r) { damageFoe(f, v, { src: 'boon', color: '#ff9a7a' }); addBurn(f, 1); }
    }, 60);
  }
  if (e.onDeath) e.onDeath();
  if (!e.minion && Math.random() < 0.18) dropMon(e.x, e.z, Math.round(rnd(3, 8)));
  if (e.tier) G.pickups.push({ kind: 'spirit', model: 'soul', x: e.x, z: e.z, t: 0, n: e.tier * 3, scale: 1.2, auto: true });
}
function healPlayer(n, flat) {
  const P = G.player;
  if (!flat && hasBoon('a_light')) n *= 1 + bv('a_light') / 100;
  const h = Math.min(n, P.maxhp - P.hp);
  if (h > 0) {
    P.hp += h;
    FX.text(P.x, 2.2, P.z, '+' + Math.round(h), '#73b252');
  }
}
function hurtPlayer(amt, src, proj) {
  const P = G.player;
  if (P.inv > 0 || P.state === 'dead' || G.state !== 'play') return;
  if (src && src.weak > 0) amt *= 0.7;
  if (src && src.dmgMul) amt *= src.dmgMul;
  // Hachiman: an iron guard that turns one blow aside, armour after a dash, a shield after the Special
  if (P.ironGuard) {
    P.ironGuard = false; P.ironT = 0; P.inv = 0.4;
    FX.text(P.x, 2.2, P.z, 'GUARDED', '#e8d39a');
    FX.wave(P.x, P.z, 0.3, 1.4, 0.25, [20, 19, 8], { width: 0.08 });
    SFX.play('block', 0);
    return;
  }
  if (P.guardT > 0 && hasBoon('h_dsh')) amt *= 1 - bv('h_dsh') / 100;
  if (P.barrier > 0) {
    const take = Math.min(P.barrier, amt);
    P.barrier -= take; amt -= take;
    FX.wave(P.x, P.z, 0.3, 1.2, 0.2, [20, 19], { width: 0.06 });
    if (amt <= 0.5) { P.inv = 0.4; return; }
  }
  P.lastHurt = G.time;
  if (G.meta.iron) amt *= 1 - 0.05 * G.meta.iron;
  if (proj && hasBoon('s_hide')) amt *= 1 - bv('s_hide') / 100;
  if (hasBoon('f_evade') && Math.random() < bv('f_evade') / 100) {
    P.inv = 0.35;
    FX.text(P.x, 2.2, P.z, 'EVADED', '#7fe0e8');
    FX.burst(P.x, 1, P.z, 14, { col: [25, 26, 8], speed: 5 });
    SFX.play('dash', 100);
    return;
  }
  if (P.shield > 0) {
    P.shield = 0;
    P.inv = 0.5;
    SFX.play('shield');
    FX.burst(P.x, 1, P.z, 18, { col: [36, 37, 38, 8], speed: 5 });
    FX.text(P.x, 2.2, P.z, 'BLOCKED', '#b99cf0');
    return;
  }
  amt = Math.round(amt);
  P.hp -= amt;
  P.inv = 0.7;
  P.flash = 0.15;
  {
    // knocked back from whatever hit us, with a visible snap
    let dx = src && src.x !== undefined ? P.x - src.x : -Math.sin(P.yaw), dz = src && src.z !== undefined ? P.z - src.z : -Math.cos(P.yaw);
    const L = Math.hypot(dx, dz) || 1;
    dx /= L; dz /= L;
    P.kx = dx * 9; P.kz = dz * 9;
    P.hitJ = { x: dx, z: dz, a: 0.32, t: 0, d: 0.22 };
    FX.sparks(P.x, 1.1, P.z, dx, dz, 14, [11, 12, 13, 20]);
    FX.wave(P.x, P.z, 0.2, 1.4, 0.25, [11, 12], { width: 0.08 });
  }
  G.hurtFlash = 0.35;
  G.hitstop = Math.max(G.hitstop, 0.08);
  FX.kick(0.35);
  FX.text(P.x, 2.2, P.z, '-' + amt, '#ec5a4c', true);
  FX.burst(P.x, 1, P.z, 12, { col: [11, 12, 13], speed: 4 });
  SFX.play('hurt');
  G.stats.dmgTaken += amt;
  if (hasBoon('r_wrath')) {
    const v = bv('r_wrath');
    const near = G.foes.filter(f => !f.dead && dist(f, P) < 7).sort((a, b) => dist(a, P) - dist(b, P)).slice(0, 3);
    for (let i = 0; i < 3; i++) {
      const f = near[i], a = Math.random() * TAU;
      const x = f ? f.x : P.x + Math.cos(a) * 2.2, z = f ? f.z : P.z + Math.sin(a) * 2.2;
      later(() => bolt(x, z, v, 1.1), 80 + i * 110);
    }
  }
  if (P.hp <= 0) {
    if (P.defy > 0) {
      P.defy--;
      P.hp = Math.round(P.maxhp * 0.5);
      P.inv = 2;
      FX.text(P.x, 2.6, P.z, 'SECOND BREATH', '#ffe08a', true);
      FX.burst(P.x, 1, P.z, 40, { col: [18, 19, 20], speed: 7, up: 2 });
      SFX.play('boon');
      return;
    }
    P.hp = 0;
    P.state = 'dead';
    P.st = 0;
    SFX.play('die');
    GAME.onDeath();
  }
}

// lightning column + damage
function jag(x0, y0, z0, x1, y1, z1, rough, cols, size, life) {
  const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.max(4, Math.ceil(L / 0.35));
  let px = x0, py = y0, pz = z0;
  for (let i = 1; i <= n; i++) {
    const t = i / n, j = i === n ? 0 : rough;
    const nx = lerp(x0, x1, t) + rnd(-j, j), ny = lerp(y0, y1, t), nz = lerp(z0, z1, t) + rnd(-j, j);
    const m = Math.ceil(Math.hypot(nx - px, ny - py, nz - pz) / 0.1);
    for (let k = 0; k < m; k++) {
      const u = k / m;
      FX.spawn({ x: lerp(px, nx, u), y: lerp(py, ny, u), z: lerp(pz, nz, u), life: life * (0.7 + Math.random() * 0.5), size, col: cols, em: true, shrink: true });
    }
    px = nx; py = ny; pz = nz;
  }
}
function bolt(x, z, dmg, r) {
  jag(x + rnd(-1, 1), 9, z + rnd(-1, 1), x, 0.1, z, 0.45, [8, 20, 19, 18], 0.1, 0.22);
  jag(x, 4 + rnd(0, 2), z, x + rnd(-1.6, 1.6), 1 + rnd(0, 1.5), z + rnd(-1.6, 1.6), 0.25, [20, 19, 18], 0.06, 0.16);
  FX.burst(x, 0.2, z, 16, { col: [19, 20, 18, 8], speed: 7, size: 0.06, life: 0.35 });
  FX.wave(x, z, 0.2, (r || 1.2) + 0.4, 0.3, [19, 20, 18], { width: 0.12 });
  FX.stain(x, z, 0.45, 2, 3);
  FX.kick(0.08);
  SFX.play('bolt', 60, x, z);
  G.flashLight(x, z, [1, 0.9, 0.5], 4, 0.15);
  if (dmg > 0) for (const e of G.foes) if (!e.dead && Math.hypot(e.x - x, e.z - z) < (r || 1.2) + e.r) { damageFoe(e, dmg, { src: 'boon', color: '#ffe08a' }); e.jolt = Math.max(e.jolt, 3); }
}
function chainLightning(from, dmg, n, small) {
  let cur = from;
  const hit = new Set([from]);
  for (let k = 0; k < n; k++) {
    let best = null, bd = 6;
    for (const e of G.foes) if (!e.dead && !hit.has(e)) { const d = dist(e, cur); if (d < bd) { bd = d; best = e; } }
    if (!best) break;
    hit.add(best);
    jag(cur.x, 1.1, cur.z, best.x, 1.1, best.z, 0.3, [8, 20, 19], 0.06, 0.18);
    FX.sparks(best.x, 1.1, best.z, best.x - cur.x, best.z - cur.z, 6, [20, 19, 8]);
    damageFoe(best, dmg, { src: 'boon', color: '#ffe08a' });
    cur = best;
  }
  if (!small) SFX.play('bolt', 60);
}

// ================================================================== projectiles
// o: x, z, y, vx, vz, dmg, team, r, life, kind, pierce, onHit
function shoot(o) {
  o.t = 0;
  o.y = o.y ?? 1;
  o.hit = new Set();
  G.projs.push(o);
  return o;
}
const PROJ_LOOK = {
  arrow: { cols: [44, 8, 7, 6], size: 0.07, light: [0.6, 0.9, 1], streak: true },
  shard: { cols: [8, 44, 7], size: 0.13 },
  orb: { cols: [24, 25, 26], size: 0.16, light: [0.3, 0.8, 1] },
  ghost: { cols: [25, 26, 8], size: 0.15, light: [0.4, 0.9, 1] },
  bone: { cols: [6, 7, 8], size: 0.12 },
  venom: { cols: [29, 30, 19], size: 0.2, light: [0.5, 1, 0.3] },
  fire: { cols: [12, 13, 18, 19], size: 0.2, light: [1, 0.5, 0.2] },
  blade: { cols: [25, 26, 8], size: 0.08, light: [0.5, 1, 1] },
  crescent: { cols: [37, 38, 8], size: 0.1, light: [0.6, 0.5, 1] },
  spark: { cols: [19, 20], size: 0.12, light: [1, 0.9, 0.4] },
  wave: { cols: [23, 24, 25, 26], size: 0.12, light: [0.3, 0.6, 1], water: true },
  web: { cols: [6, 7, 8], size: 0.22 },
  purple: { cols: [46, 37, 38, 8], size: 0.14, light: [0.6, 0.3, 1] }
};
function updateProjs(dt) {
  const P = G.player;
  for (let i = G.projs.length - 1; i >= 0; i--) {
    const p = G.projs[i];
    p.t += dt;
    if (p.home && p.team === 'foe') {
      const a = Math.atan2(P.x - p.x, P.z - p.z), cur = Math.atan2(p.vx, p.vz), sp = Math.hypot(p.vx, p.vz);
      const na = cur + clamp(angDiff(cur, a), -p.home * dt, p.home * dt);
      p.vx = Math.sin(na) * sp;
      p.vz = Math.cos(na) * sp;
    }
    if (p.accel) { p.vx *= 1 + p.accel * dt; p.vz *= 1 + p.accel * dt; }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    let dead = p.t > p.life;
    if (!p.ghost && (WORLD.solidAt(p.x, p.z) || (!WORLD.walkable(p.x, p.z, true) && p.t > 0.05 && !p.overVoid))) dead = true;
    if (p.team === 'foe') {
      if (!dead && Math.hypot(P.x - p.x, P.z - p.z) < p.r + P.r && P.inv <= 0 && P.state !== 'dash') {
        hurtPlayer(p.dmg, p.src, true);
        if (p.web) { P.slowT = 1.8; FX.burst(P.x, 0.8, P.z, 12, { col: [7, 8], speed: 3, em: false }); }
        if (p.drenchP) { P.slowT = Math.max(P.slowT || 0, 1); FX.splash(P.x, 1, P.z, 14, { speed: 3, up: 2, ringR: 0.9 }); }
        dead = true;
      }
    } else {
      for (const e of G.foes) {
        if (e.dead || p.hit.has(e) || e.spawning > 0) continue;
        const hb = e.hitboxes ? e.hitboxes().find(h => Math.hypot(h.x - p.x, h.z - p.z) < p.r + h.r) : Math.hypot(e.x - p.x, e.z - p.z) < p.r + e.r && Math.abs((e.y || 0) - 0) < 3 ? true : null;
        if (hb) {
          p.hit.add(e);
          if (p.onHit) p.onHit(e, p);
          else damageFoe(e, p.dmg, { src: p.src || 'cast', knock: p.knock ? [p.vx / 10, p.vz / 10, p.knock] : null, at: hb === true ? null : hb });
          if (!p.pierce) { dead = true; break; }
        }
      }
    }
    if (dead) {
      if (p.onEnd) p.onEnd(p);
      else FX.burst(p.x, p.y, p.z, 6, { col: (PROJ_LOOK[p.kind] || PROJ_LOOK.orb).cols, speed: 3, size: 0.06, life: 0.3 });
      G.projs.splice(i, 1);
      continue;
    }
    const L0 = PROJ_LOOK[p.kind];
    const L = L0 && p.cols ? Object.assign({}, L0, { cols: p.cols }) : L0;
    if (L && L.water) {
      // a breaking wave: a crest of foam across its path, spray thrown off the top, mist behind
      const sp = Math.hypot(p.vx, p.vz) || 1, ux = p.vx / sp, uz = p.vz / sp, px = -uz, pz = ux, w = 0.45 * (p.scale || 1);
      // the body of the wave: a curling sheet made of many small splats, deep blue below, foam along the lip
      for (let k = -8; k <= 8; k++) {
        const o = k / 8, h = (0.25 + (1 - o * o) * 0.4) * (p.scale || 1);
        for (let j = 0; j <= 4; j++) {
          const v = j / 4, curl = v * v * 0.18;
          FX.spawn({ x: p.x + px * o * w + ux * curl, y: v * h, z: p.z + pz * o * w + uz * curl, life: 0.045, size: 0.04, col: v > 0.85 ? 26 : v > 0.55 ? 25 : v > 0.25 ? 44 : 24, em: true, alpha: 0.9 });
        }
      }
      for (let k = 0; k < 4; k++) { const o = rnd(-1, 1); FX.spawn({ x: p.x + px * o * w, y: 0.5, z: p.z + pz * o * w, vx: p.vx * 0.3 + px * o * 2, vy: rnd(1.5, 3.5), vz: p.vz * 0.3 + pz * o * 2, g: 12, drag: 0.5, life: 0.4, size: 0.02, col: FX.WATER, em: true, streak: 0.04, splashOn: true }); }
    } else if (L && L.streak) {
      // a spirit arrow leaves a thin streak of light behind it
      const sp = Math.hypot(p.vx, p.vz) || 1;
      for (let k = 0; k < 4; k++) FX.spawn({ x: p.x - (p.vx / sp) * k * 0.18, y: p.y, z: p.z - (p.vz / sp) * k * 0.18, life: 0.09, size: L.size * (1 - k * 0.18) * (p.mscale || 1.4) / 1.4, col: L.cols[k % L.cols.length], em: true });
    } else if (L) {
      FX.spawn({ x: p.x, y: p.y, z: p.z, life: 0.03, size: L.size * (p.scale || 1), col: L.cols[1], em: true, shrink: false });
      FX.spawn({ x: p.x, y: p.y, z: p.z, life: 0.03, size: L.size * 0.55 * (p.scale || 1), col: L.cols[L.cols.length - 1], em: true, shrink: false });
      if (Math.random() < 0.7) FX.spawn({ x: p.x + rnd(-0.1, 0.1), y: p.y + rnd(-0.1, 0.1), z: p.z + rnd(-0.1, 0.1), vx: -p.vx * 0.1, vz: -p.vz * 0.1, life: 0.25, size: L.size * 0.5, col: pickr(L.cols), em: true });
    }
    if (p.team === 'foe') FX.decal(p.x, p.z, 0.12, 1, 1, false);
  }
}
function drawProjs() {
  for (const p of G.projs) if (p.model === 'ofuda' && Math.random() < 0.8) FX.spawn({ x: p.x, y: p.y, z: p.z, vx: rnd(-0.5, 0.5), vy: rnd(-0.2, 0.6), vz: rnd(-0.5, 0.5), life: 0.3, size: 0.05, col: pickr([8, 20, 12, 13]), em: true });
  for (const p of G.projs) if (p.model) drawModel(p.model, p.x, p.y - 0.05, p.z, Math.atan2(p.vx, p.vz) + (p.spin ? p.t * 20 : 0), p.mscale || 1.4, null, {});
}

// ================================================================== pickups
function dropMon(x, z, n) {
  if (hasBoon('i_pas')) n = Math.round(n * (1 + bv('i_pas') / 100));
  G.pickups.push({ kind: 'mon', model: 'coin', x: x + rnd(-0.3, 0.3), z: z + rnd(-0.3, 0.3), n, t: 0, auto: true });
}
// anything dropped over water or the abyss slides to the nearest floor
function settlePickup(k) {
  if (WORLD.walkable(k.x, k.z)) return;
  for (let r = 0.5; r < 12; r += 0.5)
    for (let a = 0; a < 6.283; a += 0.4) {
      const x = k.x + Math.cos(a) * r, z = k.z + Math.sin(a) * r;
      if (WORLD.circleOk(x, z, 0.4)) { k.x = x; k.z = z; return; }
    }
}
function updatePickups(dt) {
  const P = G.player;
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const k = G.pickups[i];
    if (!k.settled) { settlePickup(k); k.settled = true; }
    k.t += dt;
    const d = Math.hypot(P.x - k.x, P.z - k.z);
    if (k.auto && d < 2.5 && k.t > 0.4) {
      k.x += ((P.x - k.x) / d) * dt * 9;
      k.z += ((P.z - k.z) / d) * dt * 9;
    }
    if (d < 0.9 && k.t > 0.3 && P.state !== 'dead') {
      if (GAME.collect(k)) G.pickups.splice(i, 1);
    }
  }
}
function drawPickups() {
  for (const k of G.pickups) {
    const bob = Math.sin(k.t * 3) * 0.12;
    const s = k.scale || (k.kind === 'mon' ? 1.6 : 1.3);
    drawModel(k.model, k.x, (k.kind === 'mon' ? 0.05 : 0.25 + bob) + (k.lift || 0), k.z, k.t * (k.kind === 'boon' ? 0.8 : 1.4), s, null, {});
    FX.shadow(k.x, k.z, 0.4);
    if (k.price !== undefined) k.labelled = true;
  }
}

// ================================================================== foes
// tougher ranks of the same foe, each with its own colour so you can tell them apart at a glance
const TIERS = [
  null,
  { name: 'FERAL', hp: 1.7, dmg: 1.2, speed: 1.1, armor: 0, scale: 1.12, mul: [1.35, 1.05, 0.4], tint: [1, 0.72, 0.15, 0.22], bar: '#f0b23a', aura: [18, 19, 43] },
  { name: 'ELDER', hp: 2.6, dmg: 1.4, speed: 1.15, armor: 45, scale: 1.25, mul: [0.8, 0.6, 1.45], tint: [0.55, 0.3, 1.0, 0.16], bar: '#b99cf0', aura: [37, 38, 46, 26] }
];
function makeFoe(type, x, z, o) {
  const D = FOES[type];
  const tier = (o && o.tier) || (o && o.elite ? 1 : 0);
  const TT = TIERS[tier];
  const elite = tier > 0;
  // depth adds a little; most of the extra toughness comes from rank, which you can see
  const scaleHp = (1 + G.run.depth * 0.02) * (TT ? TT.hp : 1);
  const e = {
    type, model: D.model, x, z, y: 0, r: D.r, yaw: angTo(x, z, G.player.x, G.player.z), vx: 0, vz: 0, mass: D.mass, h: D.h,
    maxhp: Math.round(D.hp * scaleHp), armor: Math.round((D.armor || 0) * scaleHp + (TT ? TT.armor : 0)), dmg: D.dmg * (1 + G.run.depth * 0.015) * (TT ? TT.dmg : 1),
    speed: D.speed * (TT ? TT.speed : 1), fly: D.fly, front: D.front, state: 'idle', st: rnd(0, 0.6), cd: rnd(0.5, 1.5), flash: 0, spawning: 0.8, team: 'foe',
    weak: 0, drench: 0, root: 0, jolt: 0, stagger: 0, elite, tier, walk: rnd(0, 6), pose: {}, hurtT: 0, scale: TT ? TT.scale : 1,
    mvx: 0, mvz: 0, flank: pickr([-1, -0.5, 0.5, 1]), speedNow: 0
  };
  e.hp = e.maxhp;
  e.maxArmor = e.armor;
  if (type === 'rokuro') e.hitboxes = () => [{ x: e.x, z: e.z, r: e.r }].concat(e.hx !== undefined && Math.hypot(e.hx - e.x, e.hz - e.z) > 0.6 ? [{ x: e.hx, z: e.hz, r: 0.45 }] : []);
  return e;
}
function foeTarget(e) {
  const P = G.player;
  if (P.decoy && P.decoy.t > 0) return P.decoy;
  return P;
}
// returns true while the foe is busy with an attack
function updateFoe(e, dt) {
  const P = G.player;
  if (e.dead) {
    e.deathT += dt;
    return;
  }
  if (e.spawning > 0) {
    e.spawning -= dt;
    FX.ring(e.x, e.z, 0.9 * (1 - e.spawning / 0.8) + 0.2, 36, 0, true);
    return;
  }
  e.flash = Math.max(0, e.flash - dt);
  if (e.hitJ) e.hitJ.t += dt;
  e.hurtT = Math.max(0, e.hurtT - dt);
  e.weak = Math.max(0, e.weak - dt);
  e.drench = Math.max(0, e.drench - dt);
  e.root = Math.max(0, e.root - dt);
  e.jolt = Math.max(0, e.jolt - dt);
  if (e.burn && e.burn.n > 0) {
    e.burn.t -= dt;
    e.burnTick = (e.burnTick || 0) + dt * (e.weak > 0 && hasBoon('d_at') ? 2 : 1);
    if (e.burnTick > 0.5) {
      e.burnTick = 0;
      const per = bv('a_atk') || 4;
      damageFoe(e, per * e.burn.n * 0.5, { src: 'boon', color: '#ff9a7a' });
    }
    // the foe burns: flames licking up its body, more of them the more stacks it carries
    if (Math.random() < 0.35 + e.burn.n * 0.1) FX.flame(e.x + rnd(-0.3, 0.3) * e.r * 2, rnd(0.2, (e.h || 1.5) * 0.7), e.z + rnd(-0.3, 0.3) * e.r * 2, 0.08 + e.burn.n * 0.015, { smoke: 0.08 });
    if (e.burn.t <= 0) e.burn.n = 0;
  }
  // soaked: water runs off it in drops, and a sheen of droplets clings to it
  if (e.drench > 0) {
    if (Math.random() < 0.3) FX.drip(e.x + rnd(-0.35, 0.35) * e.r * 2, rnd(0.6, (e.h || 1.5) * 0.9), e.z + rnd(-0.35, 0.35) * e.r * 2);
    if (Math.random() < 0.2) FX.spawn({ x: e.x + rnd(-0.3, 0.3), y: rnd(0.4, (e.h || 1.5) * 0.8), z: e.z + rnd(-0.3, 0.3), life: 0.5, size: 0.016, col: [26, 25, 44], em: true, alpha: 0.7, fade: true });
  }
  if (e.drench > 0 && hasBoon('b_tide')) { e.tideT = (e.tideT || 0) + dt; if (e.tideT >= 1) { e.tideT = 0; damageFoe(e, bv('b_tide'), { src: 'boon', color: '#ff8fc8' }); } }
  if (e.weak > 0 && Math.random() < 0.12) FX.spawn({ x: e.x + rnd(-0.3, 0.3), y: e.h + 0.1, z: e.z + rnd(-0.3, 0.3), vy: 0.6, life: 0.5, size: 0.05, col: 37, em: true });
  if (e.dead) return;
  // knockback
  if (Math.hypot(e.vx, e.vz) > 0.05) {
    const hit = WORLD.move(e, e.vx * dt, e.vz * dt, e.fly);
    if (hit && Math.hypot(e.vx, e.vz) > 5 && e.riptide) {
      damageFoe(e, e.riptide, { src: 'boon', color: '#36a9c4' });
      FX.burst(e.x, 0.8, e.z, 10, { col: [23, 24, 25], speed: 4 });
    }
    if (hit) e.riptide = 0;
    const d = Math.exp(-dt * 7);
    e.vx *= d;
    e.vz *= d;
  }
  if (e.stagger > 0) { e.stagger -= dt; return; }
  if (e.root > 0) { if (Math.random() < 0.2) FX.decal(e.x + rnd(-0.5, 0.5), e.z + rnd(-0.5, 0.5), 0.1, 37); return; }
  const slow = e.drench > 0 ? 0.65 : 1;
  const T = foeTarget(e);
  const d = Math.hypot(T.x - e.x, T.z - e.z);
  const face = angTo(e.x, e.z, T.x, T.z);
  e.st += dt;
  e.cd -= dt;
  const turn = (to, sp) => (e.yaw += clamp(angDiff(e.yaw, to), -sp * dt, sp * dt));
  const walk = (dirx, dirz, sp) => {
    const chasing = Math.abs(e.x + dirx - T.x) < 0.01 && Math.abs(e.z + dirz - T.z) < 0.01;
    if (chasing) {
      // flank: aim beside the target while far away, straight in when close
      const dd = Math.hypot(dirx, dirz) || 1;
      const off = Math.min(2.2, dd * 0.35) * (e.flank || 0);
      let tx = T.x + (-dirz / dd) * off, tz = T.z + (dirx / dd) * off;
      if (!WORLD.walkable(tx, tz, e.fly)) { tx = T.x; tz = T.z; }
      const s2 = WORLD.steer(e.x, e.z, tx, tz, e.fly);
      dirx = s2[0];
      dirz = s2[1];
    }
    const l = Math.hypot(dirx, dirz) || 1;
    // keep apart from other foes
    let sx = 0, sz = 0;
    for (const o of G.foes) if (o !== e && !o.dead) {
      const dx = e.x - o.x, dz = e.z - o.z, dd = Math.hypot(dx, dz), m = e.r + o.r + 0.25;
      if (dd < m && dd > 1e-3) { sx += (dx / dd) * (m - dd); sz += (dz / dd) * (m - dd); }
    }
    // each kind has its own gait: stomping, scuttling, hopping, drifting
    const g = GAIT[e.type] ? GAIT[e.type](e) : 1;
    const want = sp * slow * g;
    const ax = (dirx / l) * want + sx * 4, az = (dirz / l) * want + sz * 4;
    const k = 1 - Math.exp(-dt * (e.type === 'oni' ? 5 : 9));
    e.mvx += (ax - e.mvx) * k;
    e.mvz += (az - e.mvz) * k;
    e.moved = true;
  };
  const AI = FOE_AI[e.type];
  e.moved = false;
  AI(e, dt, { T, d, face, turn, walk, slow, P });
  if (!e.moved) { const k = Math.exp(-dt * 8); e.mvx *= k; e.mvz *= k; }
  const sp = Math.hypot(e.mvx, e.mvz);
  if (sp > 0.02) {
    WORLD.move(e, e.mvx * dt, e.mvz * dt, e.fly);
    e.walk += dt * sp * (e.type === 'oni' ? 1.7 : e.type === 'gaki' ? 3.2 : 2.4);
    // lean the body into motion
    if (e.state === 'chase' || e.state === 'move' || e.state === 'approach' || e.state === 'drift') e.yaw += clamp(angDiff(e.yaw, Math.atan2(e.mvx, e.mvz)), -6 * dt, 6 * dt) * 0.35;
  }
  e.speedNow = sp;
}
// speed multipliers over a stride, so movement has rhythm
// the onibi's burst: fire all round, and a patch of burning ground left behind
function onibiBurst(e, hurt) {
  if (e.burstDone) return;
  e.burstDone = true;
  FX.burst(e.x, 0.8, e.z, 30, { col: FX.FIRE, speed: 7, size: 0.09, up: 1.5 });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = rnd(0.2, 1.9); FX.flame(e.x + Math.cos(a) * r, 0.05, e.z + Math.sin(a) * r, 0.14, { smoke: 0.3 }); }
  FX.wave(e.x, e.z, 0.2, 2.1, 0.35, [20, 19, 43, 13], { width: 0.12, thick: true });
  SFX.play('boom', 60, e.x, e.z);
  G.flashLight(e.x, e.z, [1, 0.5, 0.15], 5, 0.25);
  if (hurt) {
    const P = G.player;
    if (Math.hypot(P.x - e.x, P.z - e.z) < 2.1 + P.r * 0.5 && P.state !== 'dash') hurtPlayer(e.dmg, e);
    (G.hazards || (G.hazards = [])).push({ x: e.x, z: e.z, r: 1.2, t: 0, life: 3, dmg: 5 });
  }
}
const GAIT = {
  oni: e => 0.55 + 0.75 * Math.pow(Math.abs(Math.sin(e.walk)), 0.6), // heavy steps
  gaki: e => 0.6 + 0.8 * Math.max(0, Math.sin(e.walk * 0.7 + e.flank * 3)), // stop-start scuttle
  kappa: e => (Math.sin(e.walk * 0.5) > -0.2 ? 1.5 : 0.2), // hops
  yurei: e => 0.8 + 0.3 * Math.sin(e.st * 1.3),
  skel: e => 0.85 + 0.25 * Math.abs(Math.sin(e.walk)),
  kasa: e => (Math.sin(e.walk * 0.6) > -0.1 ? 1.5 : 0.15),
  tengu: e => 1,
  jorogumo: e => 0.7 + 0.4 * Math.abs(Math.sin(e.walk * 1.3)),
  rokuro: e => 0.9 + 0.2 * Math.sin(e.st),
  nurikabe: e => 0.6 + 0.6 * Math.abs(Math.sin(e.walk * 1.4)),
  nureonna: e => 0.8 + 0.3 * Math.sin(e.walk * 2)
};
const FOE_AI = {
  // a wall that walks: turns slowly to face you, then lurches forward and slams
  nurikabe(e, dt, c) {
    if (e.state === 'idle' || e.state === 'walk') {
      e.state = 'walk';
      c.turn(c.face, 1.3);
      if (c.d > 2.2) c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      if (c.d < 3 && e.cd <= 0 && Math.abs(angDiff(e.yaw, c.face)) < 0.5) { e.state = 'wind'; e.st = 0; SFX.play('telegraph', 100); }
    } else if (e.state === 'wind') {
      FX.lane(e.x, e.z, Math.sin(e.yaw), Math.cos(e.yaw), 3.2, 1.1, 12, e.st / 0.8);
      if (e.st > 0.8) { e.state = 'slam'; e.st = 0; e.struck = false; }
    } else if (e.state === 'slam') {
      if (e.st < 0.22) WORLD.move(e, Math.sin(e.yaw) * 10 * dt, Math.cos(e.yaw) * 10 * dt);
      else if (!e.struck) {
        e.struck = true;
        SFX.play('slam', 0, e.x, e.z);
        FX.kick(0.3);
        FX.burst(e.x + Math.sin(e.yaw) * 1.4, 0.2, e.z + Math.cos(e.yaw) * 1.4, 24, { col: [5, 6, 7], speed: 5, em: false });
        const P = c.P, fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
        const rx = P.x - e.x, rz = P.z - e.z, along = rx * fx + rz * fz, side = Math.abs(rx * -fz + rz * fx);
        if (along > -0.3 && along < 3 && side < 1.3 + P.r && P.state !== 'dash') { hurtPlayer(e.dmg, e); P.kx = fx * 16; P.kz = fz * 16; }
      }
      if (e.st > 0.9) { e.state = 'walk'; e.cd = rnd(1.8, 2.8); }
    }
  },
  // a serpent-woman of the river: keeps her distance and spits water, sweeps her tail if you come close
  nureonna(e, dt, c) {
    e.tcd = (e.tcd || 0) - dt;
    if (e.state === 'idle' || e.state === 'move') {
      e.state = 'move';
      c.turn(c.face, 4);
      const want = 6, k = c.d < want - 1.5 ? -1 : c.d > want + 1.5 ? 1 : 0;
      const tx = (c.T.x - e.x) / (c.d || 1), tz = (c.T.z - e.z) / (c.d || 1);
      c.walk(tx * k - tz * e.flank * 0.8, tz * k + tx * e.flank * 0.8, e.speed);
      if (c.d < 2.4 && e.tcd <= 0) { e.state = 'sweep'; e.st = 0; SFX.play('telegraph', 100); }
      else if (e.cd <= 0 && c.d < 10) { e.state = 'spit'; e.st = 0; }
    } else if (e.state === 'spit') {
      c.turn(c.face, 6);
      if (Math.random() < 0.5) FX.drip(e.x + Math.sin(e.yaw) * 0.4, 1.5, e.z + Math.cos(e.yaw) * 0.4);
      if (e.st > 0.55) {
        for (const off of [-0.22, 0, 0.22]) {
          const a = e.yaw + off;
          const pr = shoot({ x: e.x + Math.sin(a) * 0.6, z: e.z + Math.cos(a) * 0.6, y: 1.4, vx: Math.sin(a) * 9, vz: Math.cos(a) * 9, dmg: e.dmg * 0.7, team: 'foe', r: 0.32, life: 1.6, kind: 'wave', scale: 0.55, src: e });
          pr.drenchP = true;
        }
        SFX.play('shoot', 40, e.x, e.z);
        e.state = 'move'; e.cd = rnd(2, 3);
      }
    } else if (e.state === 'sweep') {
      FX.ring(e.x, e.z, 2.5, 24, e.st / 0.55);
      if (e.st > 0.55 && !e.struck) {
        e.struck = true;
        FX.splash(e.x, 0.3, e.z, 26, { speed: 6, up: 2, ringR: 2.5 });
        const P = c.P;
        if (Math.hypot(P.x - e.x, P.z - e.z) < 2.5 + P.r * 0.5 && P.state !== 'dash') { hurtPlayer(e.dmg, e); P.slowT = Math.max(P.slowT || 0, 1.2); }
      }
      if (e.st > 0.9) { e.state = 'move'; e.struck = false; e.tcd = 2.5; }
    }
  },
  // a demon fire that drifts close, swells and bursts
  onibi(e, dt, c) {
    e.y = 0.4 + Math.sin(e.st * 3 + e.flank * 3) * 0.12;
    if (e.state === 'idle' || e.state === 'drift') {
      e.state = 'drift';
      c.turn(c.face, 5);
      c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      if (c.d < 1.7) { e.state = 'swell'; e.st = 0; SFX.play('telegraph', 100); }
    } else if (e.state === 'swell') {
      FX.ring(e.x, e.z, 2.1, 43, e.st / 0.75);
      e.swell = 1 + e.st * 0.8;
      if (e.st > 0.75) { onibiBurst(e, true); killFoe(e); }
    }
  },
  // a strip of cloth that circles, swoops, and wraps itself around you
  ittan(e, dt, c) {
    const P = c.P;
    if (e.state === 'wrap') {
      e.x = P.x + Math.cos(e.st * 9) * 0.35; e.z = P.z + Math.sin(e.st * 9) * 0.35; e.y = 0.2 + (e.st % 0.6);
      P.slowT = Math.max(P.slowT || 0, 0.3);
      e.wrapTick = (e.wrapTick || 0) + dt;
      if (e.wrapTick > 0.5) { e.wrapTick = 0; const inv = P.inv; P.inv = 0; hurtPlayer(e.dmg, e); P.inv = Math.max(inv, 0.05); }
      if (e.st > 1.6 || P.state === 'dash') { e.state = 'circle'; e.st = 0; e.cd = rnd(2, 3); e.vx = Math.sin(e.yaw) * -8; e.vz = Math.cos(e.yaw) * -8; FX.text(P.x, 2.2, P.z, 'FREE', '#e6e1ec'); }
      return;
    }
    e.y = 0.9 + Math.sin(e.st * 2) * 0.3;
    if (e.state === 'idle' || e.state === 'circle') {
      e.state = 'circle';
      c.turn(c.face + Math.PI / 2 * e.flank, 4);
      const want = 4.5, tx = (e.x - c.T.x) / (c.d || 1), tz = (e.z - c.T.z) / (c.d || 1);
      const k = c.d < want - 1 ? 1 : c.d > want + 1 ? -1 : 0;
      c.walk(tx * k - tz * e.flank, tz * k + tx * e.flank, e.speed);
      if (e.cd <= 0 && c.d < 7) { e.state = 'aim'; e.st = 0; e.lx = Math.sin(c.face); e.lz = Math.cos(c.face); e.yaw = c.face; SFX.play('telegraph', 100); }
    } else if (e.state === 'aim') {
      FX.lane(e.x, e.z, e.lx, e.lz, 6.5, 0.4, 7, e.st / 0.4);
      if (e.st > 0.4) { e.state = 'swoop'; e.st = 0; SFX.play('dash', 60, e.x, e.z); }
    } else if (e.state === 'swoop') {
      e.y = 0.7;
      WORLD.move(e, e.lx * 14 * dt, e.lz * 14 * dt, true);
      if (Math.hypot(P.x - e.x, P.z - e.z) < e.r + P.r + 0.2 && P.state !== 'dash' && P.inv <= 0) { e.state = 'wrap'; e.st = 0; hurtPlayer(e.dmg, e); FX.text(P.x, 2.2, P.z, 'WRAPPED', '#e6e1ec'); }
      else if (e.st > 0.5) { e.state = 'circle'; e.st = 0; e.cd = rnd(1.5, 2.5); }
    }
  },
  tengu(e, dt, c) {
    e.y = 0.6 + Math.sin(e.st * 4) * 0.12;
    if (e.state === 'idle' || e.state === 'circle') {
      e.state = 'circle';
      c.turn(c.face, 6);
      const want = 5, tx = (e.x - c.T.x) / (c.d || 1), tz = (e.z - c.T.z) / (c.d || 1);
      const k = c.d < want - 1 ? 1 : c.d > want + 1 ? -1 : 0;
      c.walk(tx * k - tz * e.flank, tz * k + tx * e.flank, e.speed);
      if (e.cd <= 0 && c.d < 8) { e.state = 'wind'; e.st = 0; e.lx = Math.sin(c.face); e.lz = Math.cos(c.face); e.yaw = c.face; SFX.play('telegraph', 100); }
    } else if (e.state === 'wind') {
      e.y = 0.6 + Math.min(1, e.st / 0.5) * 0.9;
      FX.lane(e.x, e.z, e.lx, e.lz, 7, 0.45, 12, e.st / 0.55);
      if (e.st > 0.55) { e.state = 'dive'; e.st = 0; SFX.play('dash'); }
    } else if (e.state === 'dive') {
      e.y = Math.max(0.2, 1.5 - e.st * 5);
      WORLD.move(e, e.lx * 15 * dt, e.lz * 15 * dt, true);
      const P = c.P;
      if (!e.struck && Math.hypot(P.x - e.x, P.z - e.z) < e.r + P.r + 0.2) { e.struck = true; hurtPlayer(e.dmg, e); }
      if (Math.random() < 0.6) FX.spawn({ x: e.x, y: e.y + 1, z: e.z, life: 0.3, size: 0.06, col: [1, 2, 46], em: false });
      if (e.st > 0.45) { e.state = 'circle'; e.struck = false; e.cd = rnd(1.8, 2.8); }
    }
  },
  rokuro(e, dt, c) {
    // the head lives at (hx, hz); the neck stretches between
    if (e.hx === undefined) { e.hx = e.x; e.hz = e.z; e.hy = 1.62; }
    const rest = () => { e.hx = lerp(e.hx, e.x + Math.sin(e.yaw) * 0.04, Math.min(1, dt * 8)); e.hz = lerp(e.hz, e.z + Math.cos(e.yaw) * 0.04, Math.min(1, dt * 8)); e.hy = lerp(e.hy, 1.62, Math.min(1, dt * 8)); };
    if (e.state === 'idle' || e.state === 'approach') {
      e.state = 'approach';
      c.turn(c.face, 4);
      rest();
      if (c.d > 4.5) c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      else if (e.cd <= 0) { e.state = 'wind'; e.st = 0; e.lx = Math.sin(c.face); e.lz = Math.cos(c.face); e.yaw = c.face; e.reach = Math.min(5.5, c.d + 0.5); SFX.play('telegraph', 100); }
      else c.walk(-(c.T.z - e.z), c.T.x - e.x, e.speed * 0.5);
    } else if (e.state === 'wind') {
      rest();
      e.hy = 1.62 + Math.min(1, e.st / 0.6) * 0.5;
      FX.lane(e.x, e.z, e.lx, e.lz, e.reach, 0.4, 12, e.st / 0.65);
      if (e.st > 0.65) { e.state = 'bite'; e.st = 0; SFX.play('swing2'); }
    } else if (e.state === 'bite') {
      const t = e.st < 0.22 ? e.st / 0.22 : e.st < 0.45 ? 1 : Math.max(0, 1 - (e.st - 0.45) / 0.4);
      e.hx = e.x + e.lx * e.reach * t; e.hz = e.z + e.lz * e.reach * t; e.hy = lerp(2.1, 0.9, Math.min(1, t * 1.4));
      const P = c.P;
      if (!e.struck && Math.hypot(P.x - e.hx, P.z - e.hz) < 0.7 + P.r) { e.struck = true; hurtPlayer(e.dmg, e); }
      if (e.st > 0.85) { e.state = 'approach'; e.struck = false; e.cd = rnd(1.6, 2.4); }
    }
  },
  jorogumo(e, dt, c) {
    e.webT = (e.webT || 2) - dt;
    if (e.webT <= 0) { e.webT = rnd(3, 5); G.webs.push({ x: e.x, z: e.z, r: 1.4, t: 0, life: 7 }); }
    if (e.state === 'idle' || e.state === 'stalk') {
      e.state = 'stalk';
      c.turn(c.face, 3);
      if (c.d < 2.2 && e.cd <= 0) { e.state = 'stab'; e.st = 0; SFX.play('telegraph'); }
      else if (c.d > 6) c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      else if (c.d < 3.5) c.walk(e.x - c.T.x, e.z - c.T.z, e.speed * 0.8);
      else if (e.cd <= 0) { e.state = 'spit'; e.st = 0; }
    } else if (e.state === 'stab') {
      FX.ring(e.x, e.z, 2.0, 12, e.st / 0.5);
      if (e.st > 0.5 && !e.struck) {
        e.struck = true;
        SFX.play('slam', 60, e.x, e.z);
        FX.burst(e.x, 0.2, e.z, 14, { col: [1, 2, 18], speed: 5, em: false });
        const P = c.P;
        if (Math.hypot(P.x - e.x, P.z - e.z) < 2.0 + P.r * 0.5) hurtPlayer(e.dmg * 1.2, e);
      }
      if (e.st > 0.9) { e.state = 'stalk'; e.struck = false; e.cd = rnd(1.4, 2.2); }
    } else if (e.state === 'spit') {
      c.turn(c.face, 6);
      e.tint = [1, 1, 0.8, 0.2 + 0.2 * Math.sin(e.st * 30)];
      if (e.st > 0.5) {
        e.tint = null;
        const pr = shoot({ x: e.x + Math.sin(e.yaw) * 0.5, z: e.z + Math.cos(e.yaw) * 0.5, y: 1.0, vx: Math.sin(e.yaw) * 8, vz: Math.cos(e.yaw) * 8, dmg: e.dmg * 0.6, team: 'foe', r: 0.35, life: 2.5, kind: 'web', src: e, web: true });
        SFX.play('shoot', 40, e.x, e.z);
        e.state = 'stalk';
        e.cd = rnd(2.2, 3.2);
      }
    }
  },
  kasa(e, dt, c) {
    if (e.state === 'idle' || e.state === 'hop') {
      e.state = 'hop';
      e.y = e.speedNow > 0.5 ? Math.max(0, Math.sin(e.walk * 0.6)) * 0.45 : Math.max(0, e.y - dt * 2);
      c.turn(c.face, 5);
      // it opens from further off and comes at you whirling
      if (c.d > 3.4) c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      else if (e.cd <= 0) { e.state = 'wind'; e.st = 0; e.y = 0; SFX.play('telegraph', 100); }
      else c.walk(c.T.x - e.x, c.T.z - e.z, e.speed * 0.5);
    } else if (e.state === 'wind') {
      FX.ring(e.x, e.z, 2.2, 14, e.st / 0.32);
      if (e.st > 0.32) { e.state = 'spin'; e.st = 0; e.spun = 0; SFX.play('swing2', 40, e.x, e.z); }
    } else if (e.state === 'spin') {
      e.spinA = (e.spinA || 0) + dt * 32;
      c.walk(c.T.x - e.x, c.T.z - e.z, e.speed * 1.7);
      if (Math.random() < 0.9) { const a = Math.random() * TAU; FX.spawn({ x: e.x + Math.cos(a) * 0.9, y: 0.7, z: e.z + Math.sin(a) * 0.9, vx: Math.cos(a) * 5, vz: Math.sin(a) * 5, life: 0.25, size: 0.04, col: [12, 13, 14], em: true, streak: 0.02 }); }
      const P = c.P;
      // a wide whirl that can catch you twice if you stay inside it
      e.spun -= dt;
      if (e.spun <= 0 && Math.hypot(P.x - e.x, P.z - e.z) < 2.0 + P.r * 0.5) { e.spun = 0.4; hurtPlayer(e.dmg, e); }
      if (e.st > 0.9) { e.state = 'hop'; e.cd = rnd(0.6, 1.1); }
    }
  },
  gaki(e, dt, c) {
    if (e.state === 'idle' || e.state === 'chase') {
      e.state = 'chase';
      c.turn(c.face, 8);
      if (c.d > 1.25) c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      else if (e.cd <= 0) { e.state = 'wind'; e.st = 0; SFX.play('telegraph', 120); }
    } else if (e.state === 'wind') {
      c.turn(c.face, 3);
      e.tint = [1, 0.2, 0.2, 0.25 + 0.2 * Math.sin(e.st * 40)];
      if (e.st > 0.42) { e.state = 'strike'; e.st = 0; e.tint = null; }
    } else if (e.state === 'strike') {
      const k = Math.min(1, e.st / 0.15);
      WORLD.move(e, Math.sin(e.yaw) * dt * 7 * (1 - k), Math.cos(e.yaw) * dt * 7 * (1 - k));
      if (!e.struck && e.st > 0.08) {
        e.struck = true;
        const P = c.P;
        if (Math.hypot(P.x - e.x, P.z - e.z) < 1.5 + P.r && Math.abs(angDiff(e.yaw, angTo(e.x, e.z, P.x, P.z))) < 1.2) hurtPlayer(e.dmg, e);
        FX.arc(e.x, 0.8, e.z, e.yaw, 0.6, 1.2, -0.9, 0.9, [11, 12, 13], 0.12);
      }
      if (e.st > 0.45) { e.state = 'chase'; e.struck = false; e.cd = rnd(0.7, 1.2); }
    }
  },
  wisp(e, dt, c) {
    e.y = 0.3 + Math.sin(e.st * 3) * 0.15;
    if (e.state === 'idle' || e.state === 'move') {
      e.state = 'move';
      c.turn(c.face, 5);
      const want = 6;
      const side = Math.sin(e.st * 0.7 + e.x) > 0 ? 1 : -1;
      const tx = (e.x - c.T.x) / (c.d || 1), tz = (e.z - c.T.z) / (c.d || 1);
      const k = c.d < want - 1 ? 1 : c.d > want + 1 ? -1 : 0;
      c.walk(tx * k + -tz * side * 0.7, tz * k + tx * side * 0.7, e.speed);
      if (e.cd <= 0 && c.d < 11) { e.state = 'wind'; e.st = 0; }
    } else if (e.state === 'wind') {
      c.turn(c.face, 6);
      e.tint = [0.6, 1, 1, 0.3 + 0.3 * Math.sin(e.st * 30)];
      if (e.st > 0.55) {
        const n = e.elite ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const a = e.yaw + (i - (n - 1) / 2) * 0.3;
          shoot({ x: e.x + Math.sin(a) * 0.4, z: e.z + Math.cos(a) * 0.4, y: 1.1, vx: Math.sin(a) * 6.5, vz: Math.cos(a) * 6.5, dmg: e.dmg, team: 'foe', r: 0.28, life: 3, kind: 'orb', src: e });
        }
        SFX.play('shoot', 40, e.x, e.z);
        e.state = 'move';
        e.tint = null;
        e.cd = rnd(2.2, 3.2);
      }
    }
  },
  oni(e, dt, c) {
    if (e.state === 'idle' || e.state === 'chase') {
      e.state = 'chase';
      c.turn(c.face, 3);
      if (c.d > 2.4) c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      else if (e.cd <= 0) { e.state = 'wind'; e.st = 0; SFX.play('telegraph'); e.tx = e.x + Math.sin(e.yaw) * 1.7; e.tz = e.z + Math.cos(e.yaw) * 1.7; }
    } else if (e.state === 'wind') {
      const W = 0.95;
      FX.ring(e.tx, e.tz, 1.9, 12, e.st / W);
      if (e.st > W) {
        e.state = 'slam'; e.st = 0;
        SFX.play('slam', 40, e.tx, e.tz);
        FX.kick(0.25);
        FX.burst(e.tx, 0.2, e.tz, 26, { col: [2, 3, 4, 16], speed: 6, size: 0.1, em: false });
        FX.ring(e.tx, e.tz, 1.9, 13, 1);
        const P = c.P;
        if (Math.hypot(P.x - e.tx, P.z - e.tz) < 1.9 + P.r * 0.5) hurtPlayer(e.dmg, e);
      }
    } else if (e.state === 'slam') {
      if (e.st > 0.8) { e.state = 'chase'; e.cd = rnd(1.0, 1.6); }
    }
  },
  kappa(e, dt, c) {
    if (e.state === 'idle' || e.state === 'approach') {
      e.state = 'approach';
      c.turn(c.face, 6);
      e.y = e.speedNow > 0.5 ? Math.max(0, Math.sin(e.walk * 0.5 + 0.2)) * 0.3 : Math.max(0, e.y - dt * 2);
      if (c.d > 5) c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      else if (e.cd <= 0) { e.y = 0; e.state = 'wind'; e.st = 0; e.lx = Math.sin(c.face); e.lz = Math.cos(c.face); e.yaw = c.face; SFX.play('telegraph'); }
      else c.walk(-(c.T.z - e.z), c.T.x - e.x, e.speed * 0.6);
    } else if (e.state === 'wind') {
      FX.lane(e.x, e.z, e.lx, e.lz, 6, 0.45, 12, e.st / 0.6);
      if (e.st > 0.6) { e.state = 'leap'; e.st = 0; SFX.play('dash'); }
    } else if (e.state === 'leap') {
      const t = e.st / 0.42;
      e.y = Math.sin(Math.min(1, t) * Math.PI) * 0.9;
      WORLD.move(e, e.lx * 14 * dt, e.lz * 14 * dt);
      const P = c.P;
      if (!e.struck && Math.hypot(P.x - e.x, P.z - e.z) < e.r + P.r + 0.2) { e.struck = true; hurtPlayer(e.dmg, e); }
      if (t >= 1) { e.state = 'rest'; e.st = 0; e.y = 0; FX.burst(e.x, 0.1, e.z, 10, { col: [23, 24, 25], speed: 3 }); }
    } else if (e.state === 'rest') {
      if (e.st > 0.8) { e.state = 'approach'; e.cd = rnd(1.0, 1.8); e.struck = false; }
    }
  },
  yurei(e, dt, c) {
    e.y = 0.25 + Math.sin(e.st * 2) * 0.1;
    if (e.state === 'idle' || e.state === 'drift') {
      e.state = 'drift';
      c.turn(c.face, 4);
      if (c.d > 7) c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      if (e.cd <= 0) { e.state = 'fadeout'; e.st = 0; }
    } else if (e.state === 'fadeout') {
      e.fade = 1 - e.st / 0.4;
      if (e.st > 0.4) {
        // reappear beside the target
        for (let k = 0; k < 12; k++) {
          const a = Math.random() * TAU, r = rnd(4, 6);
          const x = c.T.x + Math.sin(a) * r, z = c.T.z + Math.cos(a) * r;
          if (WORLD.circleOk(x, z, e.r, true)) { e.x = x; e.z = z; break; }
        }
        e.state = 'fadein'; e.st = 0;
      }
    } else if (e.state === 'fadein') {
      e.fade = e.st / 0.4;
      c.turn(c.face, 10);
      if (e.st > 0.4) { e.fade = undefined; e.state = 'wind'; e.st = 0; }
    } else if (e.state === 'wind') {
      c.turn(c.face, 4);
      e.tint = [0.7, 1, 1, 0.25 + 0.25 * Math.sin(e.st * 30)];
      if (e.st > 0.65) {
        const n = e.elite ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = e.yaw + (i - (n - 1) / 2) * 0.32;
          shoot({ x: e.x, z: e.z, y: 1.2, vx: Math.sin(a) * 5.5, vz: Math.cos(a) * 5.5, dmg: e.dmg, team: 'foe', r: 0.28, life: 3.2, kind: 'ghost', src: e, home: 0.4 });
        }
        SFX.play('shoot', 40, e.x, e.z);
        e.tint = null;
        e.state = 'drift';
        e.cd = rnd(3.2, 4.5);
      }
    }
  },
  skel(e, dt, c) {
    if (e.state === 'idle' || e.state === 'chase') {
      e.state = 'chase';
      c.turn(c.face, 5);
      if (c.d > 3.0) c.walk(c.T.x - e.x, c.T.z - e.z, e.speed);
      else if (e.cd <= 0) { e.state = 'wind'; e.st = 0; e.lx = Math.sin(c.face); e.lz = Math.cos(c.face); e.yaw = c.face; SFX.play('telegraph'); }
    } else if (e.state === 'wind') {
      FX.lane(e.x, e.z, e.lx, e.lz, 3.6, 0.35, 12, e.st / 0.6);
      if (e.st > 0.6) { e.state = 'thrust'; e.st = 0; SFX.play('swing'); }
    } else if (e.state === 'thrust') {
      if (e.st < 0.15) WORLD.move(e, e.lx * 14 * dt, e.lz * 14 * dt);
      const P = c.P;
      if (!e.struck && e.st > 0.05) {
        // the spear's reach
        const tx = e.x + e.lx * 1.4, tz = e.z + e.lz * 1.4;
        if (Math.hypot(P.x - tx, P.z - tz) < 1.1 + P.r) { e.struck = true; hurtPlayer(e.dmg, e); }
      }
      if (e.st > 0.7) { e.state = 'chase'; e.struck = false; e.cd = rnd(1.0, 1.6); }
    }
  }
};
// target pose per kind, eased like Nagi's. [rx, ry, rz, dx, dy, dz, scale]
function poseFoe(e, dt) {
  const t = G.time + (e.flank || 0) * 3;
  const w = Math.sin(e.walk), w2 = Math.cos(e.walk);
  const mv = clamp((e.speedNow || 0) / (e.speed || 1), 0, 1.3);
  const st = e.state, k = e.st;
  const p = {};
  const hurt = e.hurtT > 0 ? e.hurtT * 2.5 : 0;
  switch (e.type) {
    case 'oni': {
      const bob = -Math.abs(w) * 0.09 * mv;
      p.legL = [w * 0.55 * mv, 0, 0.05];
      p.legR = [-w * 0.55 * mv, 0, -0.05];
      p.body = [0.12 * mv - hurt * 0.3, w * 0.12 * mv, w2 * 0.05 * mv, 0, bob, 0];
      p.head = [0.05, Math.sin(t * 0.9) * 0.18, 0, 0, bob, 0];
      p.armL = [-w * 0.45 * mv, 0, 0.1, 0, bob, 0];
      p.armR = [-0.5 + w * 0.2 * mv, 0, -0.1, 0, bob, 0];
      p.club = [0.3, 0, 0];
      if (st === 'wind') {
        const a = clamp(k / 0.7, 0, 1), sh = k > 0.7 ? Math.sin(k * 60) * 0.03 : 0;
        p.body = [-0.3 * a, 0.25 * a, sh, 0, -0.12 * a, -0.1 * a];
        p.armR = [-2.9 * a, 0.3 * a, -0.25 * a, 0, -0.12 * a, 0];
        p.armL = [-1.8 * a, -0.3 * a, 0.4 * a, 0, -0.12 * a, 0];
        p.club = [0.5 * a, 0, 0];
        p.legL = [-0.3 * a, 0, 0.25 * a, 0, 0, 0];
        p.legR = [0.3 * a, 0, -0.25 * a, 0, 0, 0];
        p.head = [-0.35 * a, 0, 0, 0, -0.12 * a, 0];
      } else if (st === 'slam') {
        const a = clamp(1 - k / 0.8, 0, 1), hit = k < 0.1 ? k / 0.1 : 1;
        p.body = [0.55 * a, -0.15 * a, 0, 0, -0.22 * a, 0.12 * a];
        p.armR = [lerp(-2.9, 0.65, hit) * a + -0.5 * (1 - a), 0, -0.1, 0, -0.22 * a, 0];
        p.armL = [lerp(-1.8, 0.4, hit) * a, 0, 0.2, 0, -0.22 * a, 0];
        p.club = [0.2, 0, 0];
        p.head = [0.4 * a, 0, 0, 0, -0.22 * a, 0.1 * a];
        p.legL = [-0.4 * a, 0, 0.25 * a];
        p.legR = [0.5 * a, 0, -0.25 * a];
      }
      break;
    }
    case 'gaki': {
      p.legL = [w * 0.9 * mv, 0, 0];
      p.legR = [-w * 0.9 * mv, 0, 0];
      p.body = [0.35 * mv + 0.1 - hurt * 0.4, 0, w2 * 0.1, 0, Math.abs(w2) * 0.04, 0];
      p.head = [Math.sin(t * 9) * 0.08 * mv, Math.sin(t * 2.3) * 0.3, Math.sin(t * 5) * 0.08];
      p.armL = [-0.5 - w * 0.6 * mv, 0, 0.2];
      p.armR = [-0.5 + w * 0.6 * mv, 0, -0.2];
      if (st === 'wind') {
        const a = clamp(k / 0.35, 0, 1);
        p.body = [-0.3 * a, 0, 0, 0, -0.06 * a, -0.08 * a];
        p.armL = [-2.4 * a, 0.3, 0.3];
        p.armR = [-2.4 * a, -0.3, -0.3];
        p.head = [-0.4 * a, 0, Math.sin(k * 50) * 0.1];
      } else if (st === 'strike') {
        const a = clamp(k / 0.1, 0, 1);
        p.body = [0.6 * a, 0, 0, 0, -0.08, 0.15 * a];
        p.armL = [lerp(-2.4, 0.9, a), 0.2, 0.3];
        p.armR = [lerp(-2.4, 0.9, a), -0.2, -0.3];
        p.head = [0.3, 0, 0];
      }
      break;
    }
    case 'kappa': {
      const air = clamp(e.y / 0.3, 0, 1);
      p.legL = [w * 0.5 * mv - air * 0.6, 0, 0];
      p.legR = [-w * 0.5 * mv - air * 0.6, 0, 0];
      p.armL = [-0.3 - air * 0.6, 0, 0.3 + air * 0.6];
      p.armR = [-0.3 - air * 0.6, 0, -0.3 - air * 0.6];
      p.body = [0.1 - hurt * 0.4, 0, Math.sin(t * 3) * 0.04, 0, 0, 0];
      if (st === 'wind') {
        const a = clamp(k / 0.5, 0, 1);
        p.body = [0.5 * a, 0, 0, 0, -0.14 * a, 0, 1];
        p.legL = [0.7 * a, 0, 0.2];
        p.legR = [0.7 * a, 0, -0.2];
        p.armL = [0.9 * a, 0, 0.5];
        p.armR = [0.9 * a, 0, -0.5];
      } else if (st === 'leap') {
        p.body = [-0.7, 0, 0];
        p.armL = [-1.5, 0, 0.3];
        p.armR = [-1.5, 0, -0.3];
        p.legL = [0.9, 0, 0];
        p.legR = [0.9, 0, 0];
      } else if (st === 'rest') {
        const a = clamp(1 - k / 0.3, 0, 1);
        p.body = [0.35 * a, 0, 0, 0, -0.16 * a, 0];
        p.legL = [0.6 * a, 0, 0.3 * a];
        p.legR = [0.6 * a, 0, -0.3 * a];
      }
      break;
    }
    case 'yurei': {
      p.body = [0.1 + mv * 0.15 - hurt * 0.3, 0, Math.sin(t * 1.3) * 0.08, 0, Math.sin(t * 2) * 0.05, 0];
      p.hair = [Math.sin(t * 1.6) * 0.1 - mv * 0.2, Math.sin(t * 1.1) * 0.15, Math.sin(t * 2.1) * 0.08, 0, Math.sin(t * 2) * 0.05, 0];
      p.armL = [Math.sin(t * 1.9) * 0.12, 0, 0.05, 0, Math.sin(t * 2) * 0.05, 0];
      p.armR = [Math.sin(t * 1.9 + 1) * 0.12, 0, -0.05, 0, Math.sin(t * 2) * 0.05, 0];
      if (st === 'wind') {
        const a = clamp(k / 0.5, 0, 1);
        p.armL = [-1.3 * a, -0.5 * a, 0.5 * a];
        p.armR = [-1.3 * a, 0.5 * a, -0.5 * a];
        p.body = [-0.2 * a, 0, 0, 0, 0.15 * a, 0];
        p.hair = [-0.5 * a, 0, Math.sin(k * 30) * 0.1 * a, 0, 0.15 * a, 0];
      }
      break;
    }
    case 'skel': {
      const jit = Math.sin(t * 23) * 0.04 * mv;
      p.legL = [w * 0.6 * mv, 0, 0];
      p.legR = [-w * 0.6 * mv, 0, 0];
      p.body = [0.08 * mv - hurt * 0.4, 0, jit + w2 * 0.05 * mv, 0, -Math.abs(w) * 0.04, 0];
      p.head = [Math.sin(t * 7) * 0.05, Math.sin(t * 0.8) * 0.3, jit * 2, 0, -Math.abs(w) * 0.04, 0];
      p.armL = [-w * 0.4 * mv, 0, 0.1];
      p.arm = [0, 0, 0];
      p.spear = [0, 0, 0];
      if (st === 'wind') {
        const a = clamp(k / 0.45, 0, 1);
        p.arm = [0, 0, 0, 0, 0, -0.4 * a];
        p.body = [-0.15 * a, 0.35 * a, 0, 0, -0.06 * a, -0.08 * a];
        p.legL = [0.5 * a, 0, 0];
        p.legR = [-0.4 * a, 0, 0];
        p.head = [0, 0.3 * a, Math.sin(k * 40) * 0.06];
      } else if (st === 'thrust') {
        const a = k < 0.12 ? k / 0.12 : clamp(1 - (k - 0.3) / 0.4, 0, 1);
        p.arm = [0, 0, 0, 0, 0, 0.6 * a];
        p.body = [0.3 * a, -0.25 * a, 0, 0, -0.05 * a, 0.15 * a];
        p.legL = [0.8 * a, 0, 0];
        p.legR = [-0.7 * a, 0, 0];
      }
      break;
    }
    case 'nurikabe': {
      const g = Math.sin(e.walk * 1.4) * 0.5 * mv;
      p.legL = [g, 0, 0]; p.legR = [-g, 0, 0];
      p.body = [st === 'wind' ? -0.25 * Math.min(1, k * 2) : st === 'slam' ? 0.35 : 0.03 - hurt * 0.2, 0, Math.sin(e.walk * 1.4) * 0.06 * mv];
      break;
    }
    case 'nureonna': {
      p.tail = [0, Math.sin(t * 1.6) * 0.25 + (st === 'sweep' ? k * 6.2 : 0), 0];
      p.body = [st === 'spit' ? -0.25 : 0.05 - hurt * 0.3, Math.sin(t * 1.3) * 0.15, Math.sin(t * 2) * 0.08];
      p.head = [st === 'spit' ? -0.3 : Math.sin(t) * 0.1, Math.sin(t * 0.8) * 0.3, 0];
      break;
    }
    case 'onibi': {
      const sw = e.swell || 1;
      p.body = [Math.sin(t * 4) * 0.15, t * 2, 0, 0, 0, 0, sw * (1 + Math.sin(t * 12) * 0.05)];
      break;
    }
    case 'tengu': {
      const flap = Math.sin(t * (st === 'dive' ? 4 : 14));
      p.wingL = [0, 0.2, flap * 0.7 - (st === 'dive' ? 0.6 : 0)];
      p.wingR = [0, -0.2, -flap * 0.7 + (st === 'dive' ? 0.6 : 0)];
      p.body = [st === 'dive' ? 0.9 : 0.2 + mv * 0.2 - hurt * 0.4, 0, Math.sin(t * 2) * 0.1];
      p.head = [st === 'wind' ? -0.3 : 0, Math.sin(t * 3) * 0.2, 0];
      break;
    }
    case 'rokuro': {
      p.body = [0.05 - hurt * 0.3, 0, Math.sin(t * 1.4) * 0.05];
      p.armL = [Math.sin(t * 1.8) * 0.1 - (st === 'wind' ? 0.6 : 0), 0, 0.1];
      p.armR = [Math.sin(t * 1.8 + 1) * 0.1 - (st === 'wind' ? 0.6 : 0), 0, -0.1];
      p.head = { hide: true };
      break;
    }
    case 'jorogumo': {
      const g1 = Math.sin(e.walk * 2) * 0.35 * mv, g2 = -g1;
      p.legsA = [g1, 0, g1 * 0.5, 0, Math.max(0, g1) * 0.1, 0];
      p.legsB = [g2, 0, g2 * 0.5, 0, Math.max(0, g2) * 0.1, 0];
      p.body = [st === 'stab' ? (k < 0.5 ? -0.3 * k * 2 : 0.4) : 0.05 - hurt * 0.3, 0, Math.sin(t * 1.5) * 0.03, 0, Math.abs(g1) * 0.05, 0];
      p.head = [st === 'spit' ? -0.4 : 0, Math.sin(t * 0.7) * 0.4, 0];
      break;
    }
    case 'kasa': {
      const air = clamp(e.y / 0.4, 0, 1);
      p.body = [-hurt * 0.4, st === 'spin' ? (e.spinA || 0) : Math.sin(t * 2) * 0.2, Math.sin(t * 3) * 0.1 * (1 - air), 0, st === 'wind' ? -0.1 : 0, 0, st === 'wind' ? 1 + Math.sin(k * 40) * 0.05 : 1];
      p.leg = [air * 0.4, 0, 0, 0, 0, 0, 1 - air * 0.2];
      break;
    }
    case 'wisp': {
      const sq = st === 'wind' ? 1 + Math.sin(k * 25) * 0.1 : 1;
      p.body = [-clamp(mv, 0, 1) * 0.3 + Math.sin(t * 2) * 0.08, 0, Math.sin(t * 3.1) * 0.12, 0, 0, 0, sq];
      break;
    }
  }
  const S = e.poseShown || (e.poseShown = {});
  const f = 1 - Math.exp(-(dt || 0.016) * (st === 'slam' || st === 'strike' || st === 'thrust' || st === 'leap' ? 30 : 14));
  for (const n in p) {
    const tg = p[n];
    if (tg.hide) { e.pose[n] = tg; continue; }
    const cur = S[n] || (S[n] = [0, 0, 0, 0, 0, 0, 1]);
    for (let i = 0; i < 7; i++) {
      const v = tg[i] ?? (i === 6 ? 1 : 0);
      cur[i] = i < 3 ? cur[i] + angDiff(cur[i], v) * f : cur[i] + (v - cur[i]) * f;
    }
    e.pose[n] = cur;
  }
}
function drawFoe(e) {
  if (e.boss) return BOSS[e.type].draw(e);
  let s = e.scale;
  let sy = s;
  if (e.dead) {
    if (e.gibbed) return;
    const k = e.deathT / 0.45;
    if (k > 1) return;
    // dissolve: the body sinks and comes apart into ink and soul motes
    sy *= 1 - k * 0.6;
    if (Math.random() < 0.7) FX.spawn({ x: e.x + rnd(-0.5, 0.5) * e.scale, y: rnd(0.1, e.h * (1 - k)), z: e.z + rnd(-0.5, 0.5) * e.scale, vy: rnd(1.5, 3), vx: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), g: -1, life: 0.5, size: rnd(0.03, 0.055), col: pickr([37, 38, 46, 26]), em: true });
  }
  if (e.spawning > 0) {
    sy = s * (1 - e.spawning / 0.8);
    if (sy < 0.05) return;
  }
  poseFoe(e, G.frameDt);
  const sq = e.hurtT > 0 ? 1 - e.hurtT * 0.6 : 1;
  const o = flashOpts(e);
  if (e.dead) { o.flash = [0.5, 0.2, 0.7]; o.fade = 1 - e.deathT / 0.45; }
  // walkers wade knee-deep through the river shallows
  if (!e.fly && WORLD.wet(e.x, e.z)) {
    o.yoff = -0.14;
    if (e.speedNow > 0.5 && Math.random() < 0.08) FX.wave(e.x, e.z, 0.2, 0.8 * s, 0.5, [23, 24, 25, 7], { width: 0.05 });
  }
  if (e.type === 'ittan') {
    // the cloth: panels laid along the path it has flown, rippling
    const tr = e.trail || (e.trail = []);
    const last = tr[0];
    if (!last || Math.hypot(last[0] - e.x, last[2] - e.z) + Math.abs(last[1] - e.y) > 0.12) { tr.unshift([e.x, e.y + 0.6, e.z]); if (tr.length > 14) tr.pop(); }
    for (let i = tr.length - 1; i >= 1; i--) {
      const q = tr[i], pq = tr[i - 1];
      const yaw = Math.atan2(pq[0] - q[0], pq[2] - q[2]);
      drawPart('ittan_seg', 'seg', q[0], q[1] + Math.sin(G.time * 8 - i * 0.7) * 0.08 * i * 0.15, q[2], yaw + Math.PI / 2, s * (1 - i * 0.025), Math.sin(G.time * 6 - i) * 0.4, Math.sin(G.time * 7 - i * 0.8) * 0.5, o);
    }
    drawPart('ittan_head', 'seg', e.x, e.y + 0.6, e.z, e.yaw + Math.PI / 2, s * 1.1, 0, Math.sin(G.time * 6) * 0.3, o);
    FX.shadow(e.x, e.z, 0.5);
    return;
  }
  drawModel(e.model, e.x, e.y + (o.yoff || 0), e.z, e.yaw, [s * (2 - sq), sy * sq, s * (2 - sq)], e.pose, o);
  if (e.type === 'onibi' && !e.dead) for (let i = 0; i < 2; i++) FX.flame(e.x + rnd(-0.15, 0.15), e.y + 1.0, e.z + rnd(-0.15, 0.15), 0.1 * (e.swell || 1), { smoke: 0.04 });
  if (e.type === 'rokuro' && e.hx !== undefined) {
    // the neck: a sagging curve of skin from the shoulders to the head
    const n0 = [e.x, 1.38 * sy, e.z], n2 = [e.hx, e.hy * sy - 0.1, e.hz];
    const L = Math.hypot(n2[0] - n0[0], n2[2] - n0[2]);
    const n1 = [(n0[0] + n2[0]) / 2, Math.max(n0[1], n2[1]) + 0.2 - L * 0.08, (n0[2] + n2[2]) / 2];
    const cnt = Math.max(2, Math.ceil(L / 0.1) + Math.ceil(Math.abs(n2[1] - n0[1]) / 0.1));
    for (let i = 0; i <= cnt; i++) {
      const t = i / cnt, u = 1 - t;
      drawPart('rokuro_seg', 'seg', u * u * n0[0] + 2 * u * t * n1[0] + t * t * n2[0], u * u * n0[1] + 2 * u * t * n1[1] + t * t * n2[1], u * u * n0[2] + 2 * u * t * n1[2] + t * t * n2[2], 0, s, 0, 0, o);
    }
    drawPart('rokuro', 'head', e.hx, e.hy * sy, e.hz, e.yaw, s, e.state === 'bite' ? 0.4 : 0, 0, o);
  }
  FX.shadow(e.x, e.z, e.r * 1.3 * e.scale);
  const TT = e.tier ? TIERS[e.tier] : null;
  if (TT && !e.dead && e.spawning <= 0 && Math.random() < (e.tier === 2 ? 0.7 : 0.4)) {
    const a = Math.random() * TAU, r = e.r * e.scale * 1.1;
    FX.spawn({ x: e.x + Math.cos(a) * r, y: rnd(0.1, 0.6), z: e.z + Math.sin(a) * r, vy: rnd(0.8, 1.6), g: 0, drag: 0.5, life: 0.6, size: rnd(0.03, 0.05), col: pickr(TT.aura), em: true, floor: false });
  }
  if (TT) FX.ring(e.x, e.z, e.r * e.scale * 1.15, TT.aura[0], 0, true);
}

// ---- breakable urns
function updateUrns(dt) {
  for (let i = G.urns.length - 1; i >= 0; i--) {
    const u = G.urns[i];
    u.flash = Math.max(0, (u.flash || 0) - dt);
    if (u.hp <= 0) {
      FX.burst(u.x, 0.4, u.z, 18, { col: [15, 16, 32, 33], speed: 5, size: 0.09, em: false });
      SFX.play('hit');
      if (Math.random() < 0.75) dropMon(u.x, u.z, Math.round(rnd(4, 12)));
      else if (Math.random() < 0.4) G.pickups.push({ kind: 'spirit', model: 'soul', x: u.x, z: u.z, t: 0, n: 2, scale: 1.1, auto: true });
      else if (Math.random() < 0.5) G.pickups.push({ kind: 'heal', model: 'peach', x: u.x, z: u.z, t: 0, scale: 0.8, n: 10, auto: true });
      G.urns.splice(i, 1);
    }
  }
}
function drawUrns() {
  for (const u of G.urns) {
    drawModel('urn', u.x, 0, u.z, u.yaw || 0, 1.1, null, u.flash > 0 ? { flash: [0.6, 0.6, 0.6] } : {});
  }
}

