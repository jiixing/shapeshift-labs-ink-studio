// ---- game.js
// The run: chambers, waves, rewards and doors, the Shrine's memory, and drawing a frame.
const SAVE_KEY = 'yomigaeri_v1';
const G = {
  state: 'title', time: 0, player: null, foes: [], projs: [], pickups: [], urns: [], fires: [], vortices: [], foxfires: [], webs: [], banners: [], pools: [], streams: [],
  zoom: 1, zoomT: -9999, hitstop: 0, hurtFlash: 0, run: null, meta: null, stats: null, flashes: [], cam: { x: 0, z: 0 }, msg: null, doorsOpen: false,
  flashLight(x, z, c, r, t) { G.flashes.push({ p: [x, 1.5, z], c, r, i: SETTINGS.flash === 'reduced' ? 0.6 : 1.6, t, life: t }); }
};
const TIMERS = [];
const ZOOM_MIN = 0.55, ZOOM_MAX = 2.4;
// continuous camera zoom, remembered between visits
function setZoom(z) {
  G.zoom = clamp(z, ZOOM_MIN, ZOOM_MAX);
  G.zoomT = performance.now();
  clearTimeout(setZoom.t);
  setZoom.t = setTimeout(() => { STORE.set(SAVE_KEY + '_zoom', G.zoom); }, 300);
}
// game-time timers (they pause with the game)
function later(fn, ms) {
  TIMERS.push({ t: ms / 1000, fn });
}
const GAME = (() => {
  function loadMeta() {
    let m = null;
    try { m = JSON.parse(STORE.get(SAVE_KEY)); } catch (e) {}
    m = m || {};
    return Object.assign({ spirit: 0, up: {}, runs: 0, wins: 0, best: 0, seenIntro: false, totalKills: 0 }, m);
  }
  function saveMeta() {
    STORE.set(SAVE_KEY, JSON.stringify(G.save));
  }
  function metaRanks() {
    const u = G.save.up, m = {};
    for (const s of SHRINE) m[s.id] = Math.min(s.max, u[s.id] || 0);
    return m;
  }
  function init() {
    G.save = loadMeta();
    { const z = parseFloat(STORE.get(SAVE_KEY + '_zoom')); if (z > 0) G.zoom = clamp(z, ZOOM_MIN, ZOOM_MAX); }
  }

  // ---------------------------------------------------------------- run lifecycle
  function newRun() {
    G.meta = metaRanks();
    G.run = { biome: 0, chamber: 0, depth: 0, boons: [], whets: [], mon: 30 * G.meta.mon, spirit: 0, seed: (Math.random() * 1e9) | 0, godsSeen: {}, whetThisBiome: false, rerolls: G.meta.reroll || 0, path: [] };
    G.stats = { kills: 0, dmgTaken: 0, start: performance.now(), rooms: 0 };
    G.player = makePlayer(G.meta);
    // the sacred bow strikes from afar but leaves her frail: a glass cannon
    G.player.weapon = G.save.weapon === 'bow' && G.save.bowUnlocked ? 'bow' : 'katana';
    if (G.player.weapon === 'bow') { G.player.maxhp = Math.round(G.player.maxhp * 0.7); G.player.hp = G.player.maxhp; }
    G.run.weapon = G.player.weapon;
    G.save.runs++;
    saveMeta();
    enterRoom({ kind: 'combat', reward: 'boon', god: pickGod() });
    // Kami's Attention: a blessing waits at the start
    if (G.meta.gift) {
      const P = G.player, g = pickGod();
      G.pickups.push({ kind: 'boon', model: 'orb_' + g, god: g, x: P.x - 1.6, z: P.z - 1.6, t: 0 });
    }
  }
  // every door leads to its own chamber: the layout comes from the run, the depth and which door
  function roomSeed(depth, slot) {
    return (G.run.seed + depth * 7919 + slot * 131) >>> 0;
  }
  // the floor plan of a chamber, kept for the map at the end of the run
  function packGrid(r) {
    return { N: r.N, M: r.M, g: Array.from(r.g).join('') };
  }
  // the guardian of the last land waits halfway through it
  function isBossChamber(biome, chamber) {
    return chamber === CHAMBERS_PER_BIOME - 1 || (!!BIOMES[biome].guardian && chamber === 2);
  }
  function pickGod(exclude) {
    const gods = Object.keys(KAMI).filter(g => !exclude || !exclude.includes(g));
    // favour gods already chosen a little, as Hades does
    const owned = [...new Set(G.run.boons.map(b => BOON_BY_ID[b.id].god).filter(Boolean))];
    if (owned.length && Math.random() < 0.35) {
      const c = owned.filter(g => gods.includes(g));
      if (c.length) return pickr(c);
    }
    return pickr(gods);
  }

  function enterRoom(door) {
    const R = G.run;
    const kind = door.kind || 'combat';
    G.merchant = null; G.spring = null; G.lastKill = null;
    TIMERS.length = 0;
    G.foes = []; G.projs = []; G.pickups = []; G.urns = []; G.fires = []; G.vortices = []; G.foxfires = []; G.flashes = []; G.webs = []; G.banners = []; G.pools = []; G.streams = []; G.hazards = [];
    FX.clear(); GIBS.clear();
    const seed = roomSeed(R.depth, door.slot || 0);
    const nDoors = kind === 'boss' || R.chamber >= CHAMBERS_PER_BIOME - 2 || isBossChamber(R.biome, R.chamber + 1) ? 1 : 2 + (Math.random() < 0.45 ? 1 : 0);
    const room = WORLD.generate({ seed, biome: R.biome, kind, doors: nDoors });
    R.path.push({ biome: R.biome, chamber: R.chamber, kind, reward: door.reward, god: door.god, guardian: !!door.guardian, opts: null, grid: packGrid(room) });
    // torii at each exit become part of the chamber
    for (const d of room.doors) room.props.push({ model: 'torii', x: d.x - d.nx * 0.1, z: d.z - d.nz * 0.1, yaw: d.yaw, r: 0, door: true });
    if (kind === 'spring') {
      // the spring itself, in the middle of the chamber
      const c = room.center(2, 2);
      const sx = c[0] + 1, sz = c[1] + 1;
      room.props = room.props.filter(p => p.door || Math.hypot(p.x - sx, p.z - sz) > 3);
      room.deco = room.deco.filter(p => Math.hypot(p.x - sx, p.z - sz) > 2.2);
      room.props.push({ model: 'spring', x: sx, z: sz, yaw: 0, r: 1.75 });
      room.lights.push({ p: [sx, 0.9, sz], r: 6.5, c: [0.35, 0.95, 1], i: 1.4, flick: 0 });
      room.springAt = [sx, sz];
    }
    WORLD.build(room);
    room.props = room.props.filter(p => !p.door);
    for (const d of room.doors) for (const s of [-1, 1]) room.props.push({ x: d.x + (d.nz ? s * 1.2 : 0), z: d.z + (d.nx ? s * 1.2 : 0), r: 0.25 });
    G.room = room;
    const P = G.player;
    P.x = room.entry[0]; P.z = room.entry[1];
    P.yaw = Math.PI * 1.25;
    P.state = 'idle';
    P.shield = hasBoon('t_pas') ? 1 : 0;
    P.casts = P.castMax = 1 + (whet('w_cast') ? 1 : 0);
    P.dashMax = 1 + (G.meta.dash || 0) + (hasBoon('f_dsh') ? 1 : 0);
    P.dashes = P.dashMax;
    if (G.meta.heal) healPlayer(5 * G.meta.heal);
    G.cam.x = P.x; G.cam.z = P.z;
    for (const u of room.urns) {
      const urn = { x: u[0], z: u[1], hp: 1, yaw: Math.random() * 6, r: 0.35 };
      G.urns.push(urn);
    }
    G.doorsOpen = false;
    G.reward = door;
    G.cleared = false;
    G.waves = [];
    G.waveIdx = 0;
    G.boss = null;
    G.roomKind = kind;
    G.stats.rooms++;
    const bio = BIOMES[R.biome];
    // each land has two songs: one for the first chambers, another deeper in; and a song for each great foe
    const SONG_A = [0, 1, 2, 6], SONG_B = [8, 9, 10, 11];
    // the music changes only for a great foe or a new land; within a land the two songs take turns as each one ends
    if (kind === 'boss') SFX.music(R.biome < 3 ? R.biome + 3 : 7);
    else SFX.playlist([SONG_A[R.biome], SONG_B[R.biome]]);
    if (kind === 'combat') planWaves();
    else if (kind === 'boss') {
      const c = room.center(5, 5);
      const at = R.biome === 1 ? room.center(2.5, 2.5) : R.biome === 0 ? room.center(5.5, 5.5) : room.center(4, 4);
      const g = door.guardian;
      const b = makeBoss(g ? bio.guardian : bio.boss, at[0], at[1]);
      b.guardian = !!g;
      G.foes.push(b);
      G.boss = b;
      // the bones wait under the floor and announce themselves when they break out
      if (b.state !== 'dormant') { UI.banner(g ? bio.guardianName : bio.bossName, g ? bio.guardianTitle : bio.bossTitle, 3); SFX.play('roar'); }
    } else if (kind === 'shop') {
      setupShop();
      clearRoom(true);
    } else if (kind === 'spring') {
      G.spring = { x: room.springAt[0], z: room.springAt[1], used: false };
      clearRoom(true);
    }
    if (R.chamber === 0 && kind !== 'boss') UI.banner(bio.name, bio.jp, 2.6);
    G.state = 'play';
  }
  function planWaves() {
    const R = G.run;
    const bio = BIOMES[R.biome];
    const pool = bio.foes.filter(f => f[1] <= R.chamber).map(f => f[0]);
    const nWaves = R.depth === 0 ? 1 : 2 + (R.chamber >= 3 ? 1 : 0) + (R.biome >= 2 && Math.random() < 0.4 ? 1 : 0);
    for (let w = 0; w < nWaves; w++) {
      const n = Math.min(9, 3 + Math.floor(R.depth * 0.35) + w + (R.depth === 0 ? -1 : 0));
      const list = [];
      for (let i = 0; i < n; i++) {
        let t = pickr(pool);
        if (t === 'oni' && list.filter(x => x.t === 'oni').length >= 1 + R.biome) t = pickr(pool.filter(x => x !== 'oni')) || 'gaki';
        // ranks: corrupted from the third chamber, elders from the second land
        const r = Math.random();
        const p2 = R.depth >= 6 ? 0.04 + (R.depth - 6) * 0.02 : 0;
        const p1 = R.depth >= 2 ? 0.08 + R.depth * 0.025 : 0;
        list.push({ t, tier: r < p2 ? 2 : r < p2 + p1 ? 1 : 0 });
      }
      G.waves.push(list);
    }
    G.waveDelay = 1.0;
  }
  function spawnWave() {
    const list = G.waves[G.waveIdx++];
    const P = G.player;
    for (const f of list) {
      let pos = null;
      for (let k = 0; k < 30; k++) {
        const p = G.room.free();
        if (p && Math.hypot(p[0] - P.x, p[1] - P.z) > 5) { pos = p; break; }
      }
      if (!pos) pos = G.room.free() || [0, 0];
      G.foes.push(makeFoe(f.t, pos[0] + rnd(-0.5, 0.5), pos[1] + rnd(-0.5, 0.5), { tier: f.tier }));
    }
    SFX.play('telegraph');
  }
  function clearRoom(quiet) {
    if (G.cleared) return;
    G.cleared = true;
    const R = G.run;
    if (!quiet) {
      SFX.play('clear');
      UI.toast('CHAMBER CLEARED', '#ffe08a');
    }
    // the chamber's reward
    const rw = G.reward;
    const at = G.lastKill || G.room.center(Math.floor(G.room.N / 2), Math.floor(G.room.M / 2));
    let px = at[0], pz = at[1];
    if (!WORLD.circleOk(px, pz, 0.6)) { const c = G.room.free(); if (c) { px = c[0]; pz = c[1]; } }
    if (rw.reward === 'boon') G.pickups.push({ kind: 'boon', model: 'orb_' + rw.god, god: rw.god, x: px, z: pz, t: 0 });
    else if (rw.reward === 'peach') G.pickups.push({ kind: 'peach', model: 'peach', x: px, z: pz, t: 0 });
    else if (rw.reward === 'sake') G.pickups.push({ kind: 'sake', model: 'sake', x: px, z: pz, t: 0 });
    else if (rw.reward === 'mon') G.pickups.push({ kind: 'mon', model: 'coin', x: px, z: pz, t: 0, n: Math.round((60 + R.depth * 4) * (hasBoon('i_pas') ? 1 + bv('i_pas') / 100 : 1)), scale: 2.4 });
    else if (rw.reward === 'spirit') G.pickups.push({ kind: 'spirit', model: 'soul', x: px, z: pz, t: 0, n: 8 + R.biome * 4, scale: 1.8 });
    if (!quiet && G.roomKind === 'combat' && hasBoon('i_bounty')) { const v = bv('i_bounty'); R.mon += v; FX.text(G.player.x, 2.4, G.player.z, '+' + v + ' MON', '#f0b23a', true); }
    else if (rw.reward === 'whet') G.pickups.push({ kind: 'whet', model: 'whet', x: px, z: pz, t: 0 });
    else if (rw.reward === 'bossloot') {
      G.pickups.push({ kind: 'peach', model: 'peach', x: px, z: pz, t: 0, heal: true });
      G.pickups.push({ kind: 'spirit', model: 'soul', x: px + 1.5, z: pz, t: 0, n: 25 + R.biome * 15, scale: 2 });
    }
    // every fight won leaves a little spirit behind
    if (!quiet && G.roomKind === 'combat') G.pickups.push({ kind: 'spirit', model: 'soul', x: px + rnd(-1.2, 1.2), z: pz + rnd(-1.2, 1.2), t: 0, n: 2 + R.biome * 2, scale: 1.3, auto: true });
    // doors for what comes next
    const nextChamber = R.chamber + 1;
    const doors = G.room.doors;
    const used = new Set();
    doors.forEach((d, i) => {
      let reward;
      if (nextChamber >= CHAMBERS_PER_BIOME) d.next = { kind: 'combat', reward: 'boon', god: pickGod(), newBiome: true };
      else if (isBossChamber(R.biome, nextChamber)) d.next = { kind: 'boss', reward: 'bossloot', guardian: nextChamber < CHAMBERS_PER_BIOME - 1 };
      else {
        const opts = [['boon', 40], ['peach', 10], ['sake', R.boons.length ? 12 : 0], ['mon', 10], ['spirit', 12], ['whet', R.whetThisBiome ? 0 : 8], ['shop', nextChamber >= 2 && !R.shopThisBiome ? 9 : 0], ['spring', nextChamber === 3 && !R.springThisBiome ? 9 : 0]];
        for (let tries = 0; tries < 20; tries++) {
          let tot = 0;
          for (const o of opts) tot += o[1];
          let r = Math.random() * tot;
          for (const o of opts) { r -= o[1]; if (r <= 0) { reward = o[0]; break; } }
          if (!used.has(reward) || reward === 'boon') break;
        }
        used.add(reward);
        if (reward === 'shop' || reward === 'spring') d.next = { kind: reward, reward };
        else d.next = { kind: 'combat', reward };
        if (reward === 'boon') {
          const taken = doors.filter(x => x.next && x.next.god).map(x => x.next.god);
          d.next.god = pickGod(taken);
        }
      }
      d.next.slot = i;
    });
    G.doorsOpen = true;
    for (const L of G.room.lights) if (L.door) L.i = 1.2;
    SFX.play('door');
  }
  function goThrough(d) {
    const R = G.run;
    G.state = 'transition';
    SFX.play('door');
    const node = R.path[R.path.length - 1];
    if (node) {
      // what lay behind every door: the chambers not taken are laid out too, for the map
      node.took = G.room.doors.indexOf(d);
      node.opts = G.room.doors.map((x, j) => {
        const n = x.next, o = { kind: n.kind, reward: n.reward, god: n.god, guardian: !!n.guardian };
        if (j !== node.took) {
          try { o.grid = packGrid(WORLD.generate({ seed: roomSeed(R.depth + 1, j), biome: n.newBiome ? R.biome + 1 : R.biome, kind: n.kind, doors: 1 })); } catch (e) {}
        }
        return o;
      });
    }
    UI.fade(true, () => {
      R.depth++;
      R.chamber++;
      if (d.next.newBiome) {
        R.biome++;
        R.chamber = 0;
        R.whetThisBiome = R.shopThisBiome = R.springThisBiome = false;
      }
      if (d.next.kind === 'shop') R.shopThisBiome = true;
      if (d.next.kind === 'spring') R.springThisBiome = true;
      if (d.next.reward === 'whet') R.whetThisBiome = true;
      G.save.best = Math.max(G.save.best, R.depth);
      enterRoom(d.next);
      UI.fade(false);
    });
  }

  // ---------------------------------------------------------------- shop and pickups
  function setupShop() {
    const c = G.room.center(3, 3);
    G.room.props.push({ x: c[0] - 2.5, z: c[1] - 2.5, r: 0.6 });
    G.merchant = { x: c[0] - 2.5, z: c[1] - 2.5 };
    const disc = hasBoon('i_pas') ? 0.8 : 1;
    const items = [
      { kind: 'boon', model: 'orb_' + pickGod(), price: 150 },
      { kind: 'peach', model: 'peach', price: 110 },
      { kind: 'heal', model: 'peach', price: 50, n: 30, scale: 0.9 },
      { kind: 'sake', model: 'sake', price: 120 },
      { kind: 'spirit', model: 'soul', price: 90, n: 15 },
      { kind: 'whet', model: 'whet', price: 160 }
    ].filter(it => it.kind !== 'sake' || G.run.boons.length);
    items.sort(() => Math.random() - 0.5);
    const pick = items.slice(0, 3);
    // the sacred bow: dear, waiting on its own stand beside him until someone buys it
    if (G.player.weapon !== 'bow') {
      const bw = { kind: 'bow', model: 'yumi', price: 420, scale: 1.1, lift: 0.4 };
      bw.x = c[0] - 2.5 + 2.2; bw.z = c[1] - 2.5 - 0.6; bw.t = 0; bw.price = Math.round(bw.price * disc);
      G.pickups.push(bw);
    }
    pick.forEach((it, i) => {
      it.x = c[0] - 2.2 + i * 2.2 - 1;
      it.z = c[1] - 1 + i * 0 + 1;
      it.t = 0;
      it.price = Math.round(it.price * disc);
      if (it.kind === 'boon') it.god = it.model.slice(4);
      G.pickups.push(it);
    });
  }
  function collect(k) {
    const P = G.player, R = G.run;
    if (k.price !== undefined) {
      if (R.mon < k.price) {
        if (!k.denied || G.time - k.denied > 1.5) { k.denied = G.time; SFX.play('deny'); UI.toast('NOT ENOUGH MON', '#ec5a4c'); }
        return false;
      }
      R.mon -= k.price;
      SFX.play('coin');
    }
    switch (k.kind) {
      case 'mon':
        if (hasBoon('b_pas')) k.n = Math.round(k.n * (1 + bv('b_pas') / 100));
        R.mon += k.n;
        SFX.play('coin');
        FX.text(k.x, 1.2, k.z, '+' + k.n + ' MON', '#f0b23a');
        return true;
      case 'heal':
        healPlayer(k.n || 10);
        SFX.play('heal');
        return true;
      case 'peach':
        if (k.heal) { healPlayer(P.maxhp); SFX.play('heal'); FX.text(k.x, 1.8, k.z, 'RESTORED', '#73b252', true); return true; }
        P.maxhp += 25;
        P.hp += 25;
        SFX.play('heal');
        FX.text(k.x, 1.8, k.z, '+25 MAX HEALTH', '#ff9a7a', true);
        return true;
      case 'spirit': {
        const n = Math.round(k.n * (1 + 0.2 * (G.meta.lantern || 0)) * (hasBoon('b_pas') ? 1 + bv('b_pas') / 100 : 1));
        R.spirit += n;
        SFX.play('pickup');
        FX.text(k.x, 1.8, k.z, '+' + n + ' SPIRIT', '#b99cf0', true);
        return true;
      }
      case 'boon':
        SFX.play('boon');
        G.state = 'menu';
        UI.boonChoice(k.god, () => (G.state = 'play'));
        return true;
      case 'sake':
        SFX.play('pickup');
        G.state = 'menu';
        UI.sakeChoice(() => (G.state = 'play'));
        return true;
      case 'whet':
        SFX.play('pickup');
        G.state = 'menu';
        UI.whetChoice(() => (G.state = 'play'));
        return true;
      case 'bow': {
        // she takes up the bow at once, and it waits for her at the shrine on every run after
        G.save.bowUnlocked = true; G.save.weapon = 'bow'; saveMeta();
        P.weapon = 'bow'; G.run.weapon = 'bow';
        const was = P.maxhp; P.maxhp = Math.round(P.maxhp * 0.7); P.hp = Math.max(1, Math.round(P.hp * P.maxhp / was));
        P.state = 'idle'; P.st = 0; P.combo = 0; P.reload = 0;
        SFX.play('boon'); FX.kick(0.2);
        FX.burst(P.x, 1.2, P.z, 30, { col: [20, 19, 8], speed: 5, size: 0.04 });
        FX.text(k.x, 2, k.z, 'THE SACRED BOW', '#ffe08a', true);
        UI.toast('One arrow per press · far shots hit harder', '#ffe08a');
        return true;
      }
    }
    return true;
  }
  function rollRarity() {
    const f = G.meta.favor || 0;
    const r = Math.random();
    if (r < 0.03 + f * 0.02) return 3;
    if (r < 0.12 + f * 0.05) return 2;
    if (r < 0.35 + f * 0.08) return 1;
    return 0;
  }
  // three boon offers from a god: one per slot not yet the same, plus duos when eligible
  function boonOffers(god) {
    const owned = new Set(G.run.boons.map(b => b.id));
    let pool = BOONS.filter(b => b.god === god && !owned.has(b.id));
    const ownedGods = new Set(G.run.boons.map(b => BOON_BY_ID[b.id].god).filter(Boolean));
    const duos = DUOS.filter(d => d.gods.includes(god) && !owned.has(d.id) && d.gods.every(g => g === god || ownedGods.has(g)));
    pool.sort(() => Math.random() - 0.5);
    const out = pool.slice(0, 3).map(b => ({ id: b.id, rarity: b.fixed ? 0 : rollRarity(), level: 1 }));
    if (duos.length && Math.random() < 0.5) out[out.length - 1 < 2 ? out.length : 2] = { id: duos[0].id, rarity: 2, level: 1 };
    return out.filter(Boolean);
  }
  function takeBoon(b) {
    const def = BOON_BY_ID[b.id];
    if (def.slot && def.slot !== 'passive') G.run.boons = G.run.boons.filter(x => BOON_BY_ID[x.id].slot !== def.slot);
    G.run.boons.push(b);
    const P = G.player;
    if (b.id === 'f_dsh') { P.dashMax++; P.dashes = P.dashMax; }
    if (b.id === 't_pas') P.shield = 1;
    if (b.id === 'h_pas') { const v = boonValue(b); P.maxhp += v; P.hp += v; }
    FX.burst(P.x, 1, P.z, 30, { col: [18, 19, 20, 8], speed: 6, up: 2 });
  }
  function takeWhet(id) {
    G.run.whets.push(id);
    const P = G.player;
    if (id === 'w_hp') { P.maxhp += 30; P.hp += 30; }
    if (id === 'w_cast') { P.castMax++; P.casts++; }
  }

  // ---------------------------------------------------------------- death and victory
  function onDeath() {
    G.state = 'dying';
    G.dieT = 0;
    G.diedShown = false;
  }
  function bank() {
    G.save.spirit += G.run.spirit;
    G.save.totalKills += G.stats.kills;
    saveMeta();
  }
  function onBossDefeated(b) {
    const R = G.run;
    SFX.play('clear');
    FX.kick(0.6);
    G.hitstop = 0.4;
    for (const f of G.foes) if (f !== b && !f.dead) killFoe(f);
    if (R.biome === BIOMES.length - 1 && !b.guardian) {
      later(() => {
        G.state = 'won';
        R.spirit += 60;
        bank();
        G.save.wins++;
        saveMeta();
        UI.victory();
      }, 2600);
    } else {
      G.lastKill = [b.x * 0.4, b.z * 0.4];
      later(() => clearRoom(), 1500);
    }
  }

  // ---------------------------------------------------------------- per-frame
  function update(dt, inp) {
    G.time += dt;
    G.frameDt = dt;
    if (G.hitstop > 0) { G.hitstop -= dt; dt *= 0.08; }
    for (let i = TIMERS.length - 1; i >= 0; i--) {
      TIMERS[i].t -= dt;
      if (TIMERS[i].t <= 0) { const f = TIMERS[i].fn; TIMERS.splice(i, 1); f(); }
    }
    G.hurtFlash = Math.max(0, G.hurtFlash - dt);
    const P = G.player;
    if (!P) return;
    if (G.state === 'play' || G.state === 'dying') {
      PLAYER.update(dt, G.state === 'play' ? inp : { move: [0, 0], pressed: {} });
      for (const e of G.foes) {
        if (e.boss) {
          if (!e.dead) BOSS[e.type].update(e, dt);
          else e.deathT += dt;
        } else updateFoe(e, dt);
      }
      updateProjs(dt);
      updatePickups(dt);
      updateUrns(dt);
      // fire trails, whirlwinds, fox flames
      for (let i = G.fires.length - 1; i >= 0; i--) {
        const f = G.fires[i];
        f.t += dt;
        if (f.t > f.life) { G.fires.splice(i, 1); continue; }
        if (Math.random() < 0.45) FX.flame(f.x + rnd(-0.15, 0.15), 0.05, f.z + rnd(-0.15, 0.15), 0.1, { smoke: 0.05 });
        FX.decal(f.x, f.z, 0.18, f.t < f.life - 0.6 ? 43 : 12);
        for (const e of G.foes) if (!e.dead && Math.hypot(e.x - f.x, e.z - f.z) < e.r + 0.4 && !(e.burnCd > G.time)) { addBurn(e, bv('a_dsh')); e.burnCd = G.time + 0.5; }
      }
      for (let i = G.vortices.length - 1; i >= 0; i--) {
        const v = G.vortices[i];
        v.t += dt;
        v.tick += dt;
        if (v.t > v.life) { G.vortices.splice(i, 1); continue; }
        for (let k = 0; k < 3; k++) { const a = G.time * 9 + k * 2.1 + Math.random(); const r = rnd(0.2, 1.4); FX.spawn({ x: v.x + Math.cos(a) * r, y: rnd(0.1, 1.8), z: v.z + Math.sin(a) * r, life: 0.15, size: 0.06, col: [25, 26, 8], em: true }); }
        for (const e of G.foes) {
          if (e.dead || e.boss) continue;
          const d = Math.hypot(e.x - v.x, e.z - v.z);
          if (d < 4) WORLD.move(e, ((v.x - e.x) / (d || 1)) * 5 * dt, ((v.z - e.z) / (d || 1)) * 5 * dt, e.fly);
        }
        if (v.tick > 0.3) {
          v.tick = 0;
          for (const e of G.foes) if (!e.dead && Math.hypot(e.x - v.x, e.z - v.z) < 1.6 + e.r) {
            damageFoe(e, v.dmg, { src: 'boon', color: '#7fe0e8' });
            if (hasBoon('d_rf') && Math.random() < 0.3) bolt(e.x, e.z, bv('d_rf'), 0.6);
          }
        }
      }
      for (let i = G.foxfires.length - 1; i >= 0; i--) {
        const f = G.foxfires[i];
        f.t -= dt;
        f.a += dt * 4;
        if (f.t <= 0) { G.foxfires.splice(i, 1); continue; }
        f.x = P.x + Math.cos(f.a) * 1.8;
        f.z = P.z + Math.sin(f.a) * 1.8;
        for (let k = 0; k < 2; k++) FX.spawn({ x: f.x + rnd(-0.1, 0.1), y: 1 + rnd(-0.1, 0.1), z: f.z + rnd(-0.1, 0.1), vy: 1, life: 0.2, size: 0.1, col: [12, 13, 14, 20], em: true });
        for (const e of G.foes) if (!e.dead && Math.hypot(e.x - f.x, e.z - f.z) < e.r + 0.5 && !(e.foxCd > G.time)) { damageFoe(e, bv('i_spc'), { src: 'boon', color: '#ec5a4c' }); e.foxCd = G.time + 0.5; }
      }
      // Hachiman's banners, Benzaiten's pools and streams
      for (let i = G.banners.length - 1; i >= 0; i--) {
        const b = G.banners[i];
        b.t += dt;
        if (b.t > b.life) { G.banners.splice(i, 1); continue; }
        const near = Math.hypot(P.x - b.x, P.z - b.z) < 3.5;
        for (let k = 0; k < 10; k++) FX.spawn({ x: b.x, y: 0.1 + k * 0.17, z: b.z, life: 0.03, size: 0.035, col: 40, em: false });
        for (let k = 0; k < 6; k++) FX.spawn({ x: b.x + 0.05 + k * 0.07, y: 1.55 - Math.sin(G.time * 6 + k) * 0.04 * k, z: b.z, life: 0.03, size: 0.07, col: k % 2 ? 12 : 8, em: true });
        if (Math.random() < 0.6) { const a = Math.random() * TAU; FX.decal(b.x + Math.cos(a) * 3.5, b.z + Math.sin(a) * 3.5, 0.06, near ? 19 : 17); }
        if (near && Math.random() < 0.3) FX.spawn({ x: P.x + rnd(-0.3, 0.3), y: 0.2, z: P.z + rnd(-0.3, 0.3), vy: 1.6, life: 0.4, size: 0.035, col: [20, 19], em: true });
      }
      for (let i = G.pools.length - 1; i >= 0; i--) {
        const q = G.pools[i];
        q.t += dt;
        if (q.t > q.life) { G.pools.splice(i, 1); continue; }
        if (Math.random() < 0.6) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * q.r; FX.decal(q.x + Math.cos(a) * r, q.z + Math.sin(a) * r, 0.22, pickr([24, 44, 25]), 0.75); }
        if (Math.random() < 0.08) FX.wave(q.x + rnd(-1, 1), q.z + rnd(-1, 1), 0.05, 0.6, 0.6, [26, 42], { width: 0.03 });
        for (const e of G.foes) if (!e.dead && Math.hypot(e.x - q.x, e.z - q.z) < q.r + e.r * 0.5) e.drench = Math.max(e.drench, 1);
        if (Math.hypot(P.x - q.x, P.z - q.z) < q.r) { q.acc = (q.acc || 0) + dt; if (q.acc >= 1) { q.acc = 0; healPlayer(q.heal); FX.text(P.x, 2, P.z, '+' + q.heal, '#73b252'); } }
      }
      for (let i = G.streams.length - 1; i >= 0; i--) {
        const st = G.streams[i];
        st.t += dt;
        if (st.t > st.life) { G.streams.splice(i, 1); continue; }
        FX.decal(st.x, st.z, 0.2, (i % 3) ? 24 : 44, 0.8);
        if (Math.random() < 0.15) FX.splash(st.x, 0.1, st.z, 2, { speed: 1.5, up: 1.5, ring: false });
        for (const e of G.foes) if (!e.dead && Math.hypot(e.x - st.x, e.z - st.z) < e.r + 0.4 && !(e.streamCd > G.time)) { damageFoe(e, st.v, { src: 'dash', color: '#ff8fc8' }); e.drench = Math.max(e.drench, 2); e.streamCd = G.time + 0.6; }
      }
      // burning ground left by a demon fire
      for (let i = (G.hazards || []).length - 1; i >= 0; i--) {
        const h = G.hazards[i];
        h.t += dt;
        if (h.t > h.life) { G.hazards.splice(i, 1); continue; }
        if (Math.random() < 0.5) FX.flame(h.x + rnd(-h.r, h.r) * 0.7, 0.05, h.z + rnd(-h.r, h.r) * 0.7, 0.1, { smoke: 0.1 });
        FX.ring(h.x, h.z, h.r, 43, 0, true);
        if (Math.hypot(P.x - h.x, P.z - h.z) < h.r && P.state !== 'dash' && !(G.hazCd > G.time)) { G.hazCd = G.time + 0.6; hurtPlayer(h.dmg, h); }
      }
      // Iron Guard forms again a while after it breaks
      if (hasBoon('h_guard') && !P.ironGuard) { P.ironT = (P.ironT || 0) + dt; if (P.ironT >= bv('h_guard')) { P.ironGuard = true; FX.text(P.x, 2.2, P.z, 'GUARD', '#e8d39a'); } }
      if (P.ironGuard && Math.random() < 0.3) { const a = G.time * 3 + Math.random(); FX.spawn({ x: P.x + Math.cos(a) * 0.7, y: rnd(0.4, 1.6), z: P.z + Math.sin(a) * 0.7, life: 0.2, size: 0.04, col: [20, 19], em: true }); }
      P.guardT = Math.max(0, (P.guardT || 0) - dt);
      P.barrierT = Math.max(0, (P.barrierT || 0) - dt);
      if (P.barrierT <= 0) P.barrier = 0;
      if (P.barrier > 0) for (let k = 0; k < 3; k++) { const a = Math.random() * TAU, b2 = rnd(-1, 1); FX.spawn({ x: P.x + Math.cos(a) * 0.85 * Math.sqrt(1 - b2 * b2), y: 1 + b2 * 0.85, z: P.z + Math.sin(a) * 0.85 * Math.sqrt(1 - b2 * b2), life: 0.06, size: 0.04, col: 19, em: true, alpha: 0.6 }); }
      // spider webs slow whoever walks in them
      for (let i = G.webs.length - 1; i >= 0; i--) {
        const w = G.webs[i];
        w.t += dt;
        if (w.t > w.life) { G.webs.splice(i, 1); continue; }
        const fade = Math.min(1, w.t / 0.4) * Math.min(1, (w.life - w.t) / 0.6);
        // a thin wheel of silk: spokes and two rings of fine dots
        const R0 = w.r * fade;
        for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + w.x; for (let r = 0.12; r < R0; r += 0.13) FX.decal(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r, 0.022, 8, 0.55); }
        for (const rr of [0.45, 0.85, 1.25]) if (rr < R0) { const n = Math.ceil(rr * 22); for (let k = 0; k < n; k++) { const a = (k / n) * TAU; FX.decal(w.x + Math.cos(a) * rr, w.z + Math.sin(a) * rr, 0.02, 7, 0.45); } }
        if (P.state !== 'dash' && Math.hypot(P.x - w.x, P.z - w.z) < w.r * fade) P.slowT = Math.max(P.slowT || 0, 0.25);
      }
      if (G.state === 'play') {
        // Thunderhead
        if (hasBoon('r_head')) {
          G.headT = (G.headT || 0) + dt;
          if (G.headT > 4) {
            G.headT = 0;
            const live = G.foes.filter(f => !f.dead && f.spawning <= 0 && dist(f, P) < 14);
            if (live.length) { const f = pickr(live); bolt(f.x, f.z, bv('r_head'), 1.0); }
          }
        }
        // Corona
        if (hasBoon('a_aura')) {
          G.auraT = (G.auraT || 0) + dt;
          if (Math.random() < 0.5) { const a = Math.random() * TAU; FX.spawn({ x: P.x + Math.cos(a) * 2.2, y: 0.1, z: P.z + Math.sin(a) * 2.2, vy: 1, life: 0.35, size: 0.045, col: pickr([13, 18, 19]), em: true }); }
          if (G.auraT > 1) { G.auraT = 0; for (const f of G.foes) if (!f.dead && dist(f, P) < 2.4 + f.r) addBurn(f, bv('a_aura')); }
        }
        // Fox Companion
        if (hasBoon('i_spirit')) {
          G.famA = (G.famA || 0) + dt * 3;
          const fx = P.x + Math.cos(G.famA) * 1.5, fz = P.z + Math.sin(G.famA) * 1.5;
          for (let k = 0; k < 2; k++) FX.spawn({ x: fx + rnd(-0.08, 0.08), y: 1.1 + rnd(-0.08, 0.08), z: fz + rnd(-0.08, 0.08), vy: 0.8, life: 0.22, size: 0.09, col: [42, 13, 14, 20], em: true });
          for (const f of G.foes) if (!f.dead && Math.hypot(f.x - fx, f.z - fz) < f.r + 0.6 && !(f.famCd > G.time)) { damageFoe(f, bv('i_spirit'), { src: 'boon', color: '#ff9a7a' }); f.famCd = G.time + 0.45; }
        }
      }
      // waves and clearing
      if (G.roomKind === 'combat' && !G.cleared) {
        const alive = G.foes.filter(e => !e.dead);
        if (!alive.length) {
          if (G.waveIdx < G.waves.length) {
            G.waveDelay -= dt;
            if (G.waveDelay <= 0) { spawnWave(); G.waveDelay = 0.6; }
          } else clearRoom();
        }
        if (alive.length === 1) G.lastKill = [alive[0].x, alive[0].z];
      }
      if (G.boss && G.boss.dead && !G.boss.handled) { G.boss.handled = true; onBossDefeated(G.boss); }
      G.foes = G.foes.filter(e => !(e.dead && e.deathT > (e.boss ? 3 : 0.5)));
      // doors
      if (G.doorsOpen && G.state === 'play') {
        for (const d of G.room.doors) {
          if (Math.hypot(P.x - d.x, P.z - d.z) < 1.25) { goThrough(d); break; }
        }
      }
      // spring
      if (G.spring && !G.spring.used && Math.hypot(P.x - G.spring.x, P.z - G.spring.z) < 2.6) {
        G.spring.used = true;
        healPlayer(Math.round(P.maxhp * 0.4));
        SFX.play('heal');
        FX.burst(G.spring.x, 0.6, G.spring.z, 40, { col: [24, 25, 26], speed: 4, up: 2 });
        UI.toast('THE SPRING RESTORES YOU', '#7fe0e8');
      }
      if (G.state === 'dying') {
        G.dieT += dt;
        if (G.dieT > 1.8 && !G.diedShown) { G.diedShown = true; bank(); UI.death(); }
      }
    }
    // ambient: each land has its own drift (soul motes, falling lily petals, embers)
    const mo = BIOMES[G.run.biome].motes;
    // the drift is soft and see-through in every land, so it never hides the fight
    const soft = true, sz = 1.5, al = { alpha: 0.6 };
    for (let k = 0; k < 2; k++) {
      if (Math.random() > (soft ? 0.4 : 0.55)) continue;
      const a = Math.random() * TAU, r = rnd(0, 14);
      const x = G.cam.x + Math.cos(a) * r, z = G.cam.z + Math.sin(a) * r;
      const col = pickr(mo.cols);
      if (mo.fall) FX.spawn(Object.assign({ x, y: rnd(4, 7), z, vx: rnd(-0.6, 0.6), vy: -rnd(0.5, 0.9), vz: rnd(-0.4, 0.4), g: 0, drag: 0, life: 6, size: rnd(0.04, 0.06) * sz, col, em: true, floor: true, sway: rnd(0, 6) }, al));
      else if (WORLD.walkable(x, z, true)) FX.spawn(Object.assign({ x, y: rnd(0, 0.6), z, vy: rnd(0.3, 0.6), g: 0, drag: 0, life: 3.5, size: rnd(0.025, 0.045) * sz, col, em: true, floor: false, sway: rnd(0, 6) }, al));
      else FX.spawn(Object.assign({ x, y: rnd(-5, -1), z, vy: rnd(0.5, 1.1), g: 0, drag: 0, life: 4, size: rnd(0.03, 0.06) * sz, col, em: true, floor: false }, al));
    }
    if (G.spring && Math.random() < 0.4) FX.spawn({ x: G.spring.x + rnd(-1.2, 1.2), y: 0.4, z: G.spring.z + rnd(-1.2, 1.2), vy: rnd(0.4, 0.8), g: 0, drag: 0, life: 2, size: 0.04, col: pickr([25, 26, 44]), em: true, floor: false });
    for (let i = G.flashes.length - 1; i >= 0; i--) { G.flashes[i].t -= dt; if (G.flashes[i].t <= 0) G.flashes.splice(i, 1); }
    FX.update(dt); GIBS.update(dt);
  }

  function lights() {
    const L = [];
    const P = G.player;
    L.push({ p: [P.x, 2.2, P.z], r: 6, c: [1, 0.85, 0.75], i: 0.6 });
    for (const f of G.flashes) L.push({ p: f.p, r: f.r, c: f.c, i: f.i * (f.t / f.life) });
    for (const l of G.room.lights) {
      if (l.i <= 0) continue;
      const fl = l.flick !== undefined ? 0.85 + 0.15 * Math.sin(G.time * 9 + l.flick) * Math.sin(G.time * 5.3 + l.flick * 2) : 1;
      L.push({ p: l.p, r: l.r, c: l.c, i: l.i * fl });
    }
    for (const k of G.pickups) if (k.kind === 'boon') L.push({ p: [k.x, 1.2, k.z], r: 3.2, c: KAMI[k.god].light, i: 1 });
    for (const p of G.projs) if (PROJ_LOOK[p.kind] && PROJ_LOOK[p.kind].light && L.length < 24) L.push({ p: [p.x, p.y, p.z], r: 2.4, c: PROJ_LOOK[p.kind].light, i: 0.9 });
    for (const e of G.foes) if (e.type === 'wisp' && !e.dead) L.push({ p: [e.x, 1.4, e.z], r: 3, c: [0.3, 0.9, 1], i: 0.7 });
    for (const f of G.foxfires) L.push({ p: [f.x, 1, f.z], r: 2.5, c: [1, 0.4, 0.3], i: 0.8 });
    L.sort((a, b) => Math.hypot(a.p[0] - G.cam.x, a.p[2] - G.cam.z) - Math.hypot(b.p[0] - G.cam.x, b.p[2] - G.cam.z));
    return L.slice(0, 12);
  }
  function render() {
    if (!G.room || !G.player) return;
    const P = G.player;
    let tx = P.x, tz = P.z;
    if (G.boss && !G.boss.dead && G.boss.state !== 'dormant') { tx = lerp(P.x, G.boss.x, 0.3); tz = lerp(P.z, G.boss.z, 0.3); }
    G.cam.x = lerp(G.cam.x, tx, 0.12);
    G.cam.z = lerp(G.cam.z, tz, 0.12);
    const sh = FX.shakeOffset();
    const D = DENSITY;
    const k = clamp(Math.max(26 * D, Math.min(56 * D, (Math.min(GFX.refOW, GFX.refOH * 1.35) / 13) * 2)) * G.zoom, 14 * D, 140 * D) * GFX.kScale;
    GFX.setCamera({ target: [G.cam.x + sh[0], 0.8, G.cam.z + sh[1]], yaw: Math.PI / 4, pitch: 0.92, k });
    // ground marks that belong to this frame
    if (G.doorsOpen) for (const d of G.room.doors) {
      for (let i = 0; i < 3; i++) FX.spawn({ x: d.x + (d.nz ? rnd(-1, 1) : 0), y: rnd(0.2, 2.6), z: d.z + (d.nx ? rnd(-1, 1) : 0), vy: 0.8, life: 0.4, size: 0.05, col: [18, 19, 13], em: true });
    }
    FX.flush(); GIBS.flush();
    const bio = BIOMES[G.run.biome];
    const hf = G.hurtFlash * (SETTINGS.flash === 'reduced' ? 0.3 : 1);
    GFX.begin({ time: G.time, amb: bio.amb, lights: lights(), hurt: [hf * 0.25, 0, 0], vig: 0.4, neb: bio.mist.slice(0, 3) });
    // static chunks: only those whose bounds reach the screen
    const mgn = 40, OWp = GFX.OW, OHp = GFX.OH;
    for (const c of G.room.chunks) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let i = 0; i < 8; i++) {
        const q = GFX.project([i & 1 ? c.max[0] : c.min[0], i & 2 ? c.max[1] : c.min[1], i & 4 ? c.max[2] : c.min[2]]);
        if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
      }
      if (x1 < -mgn || y1 < -mgn || x0 > OWp + mgn || y0 > OHp + mgn) continue;
      GFX.draw(c.buf, {});
    }
    FX.drawDecals();
    drawUrns();
    drawPickups();
    // door reward previews
    for (const d of G.room.doors) {
      if (!d.next) continue;
      const n = d.next;
      const id = n.reward === 'boon' ? 'orb_' + n.god : n.kind === 'boss' ? 'gasha_icon' : (REWARDS[n.reward] || {}).model;
      const x = d.x - d.nx * 0.3, z = d.z - d.nz * 0.3;
      if (n.kind === 'boss') {
        drawModel('bones', x, 1.3 + Math.sin(G.time * 2) * 0.1, z, G.time, 1.5, null, { tint: [0.8, 0.1, 0.1, 0.4] });
      } else if (id && ASSETS.models[id]) {
        const s = n.reward === 'boon' ? 0.9 : n.kind === 'shop' ? 0.55 : n.kind === 'spring' ? 0.4 : n.reward === 'mon' ? 2.2 : 1.1;
        const y = n.reward === 'boon' ? 0.4 : n.kind === 'spring' ? 1.0 : 1.0;
        drawModel(id, x, y + Math.sin(G.time * 2) * 0.08, z, G.time * 0.8, s, null, {});
      }
    }
    if (G.merchant) drawModel('tanuki', G.merchant.x, 0, G.merchant.z, Math.PI * 0.25, 1.2, null, {});
    for (const e of G.foes) drawFoe(e);
    PLAYER.draw();
    drawProjs();
    GIBS.draw();
    FX.drawParticles();
    GFX.end();
  }
  return { init, newRun, enterRoom, update, render, collect, boonOffers, takeBoon, takeWhet, onDeath, saveMeta, bank, rollRarity };
})();

