// moebius-desert.js - parametric recreation of the splat-shader-demo
// "Moebius Monolith Ruin" world (others/splat-shader-demo .../moebiusDesert.js)
// using Ink Studio sculpt primitives.
//
// Run from the repository root:
//   node cli/ink-studio.js render project/moebius-desert/moebius-desert.js --colored
//   node cli/ink-studio.js stats project/moebius-desert/moebius-desert.js
//   node project/moebius-desert/script/serve.js      (live viewer, port 5557)
//
// See analysis/recreate-moebius.md for the call-by-call mapping.
// Static scene: the demo's per-splat animation kinds (fluttering banners,
// orbiting ring, bobbing crystal, dust, floaters) are not ported.
// API notes: palette index 0 is the background. rf receives WORLD coordinates
// on terrain/ground and LOCAL coordinates on balls/boxes/lathes/tori.
// Splat detail: build(seed, { splatDetail }) divides every res by the factor
// (default CONFIG.splatDetail = 1 leaves the res values below unchanged).
// Note the terrain is large: 2x is fine, 3x+ gets very heavy.

const CONFIG = {
  seed: 197601,
  palette: [
    0xecd9b4, //  0 background (horizon)
    0x8a5a3c, 0xb97a4e, 0xd99266, 0xdd9f71, 0xe1ab7d, 0xe4b888, 0xe8c493, // 1-7 sand
    0xf4ecd8, 0xe8dcc4, 0xd8c9a8, 0xb3a284,                               // 8-11 stone
    0x8f4630, 0xc96b4b, 0xe08a63, 0xd9a08e,                               // 12-15 mesa
    0x146b6e, 0x2ca6a4, 0x63d6d2,                                         // 16-18 teal
    0x171826, 0x2b2d42, 0x4a4d68,                                         // 19-21 obsidian
    0xa83a2c, 0xe25845, 0xf08a72,                                         // 22-24 coral
    0xd9a84e, 0xffd27d, 0xffe9b0,                                         // 25-27 gold
    0x937fae, 0xc4b0d9, 0xdccbea                                          // 28-30 lavender
  ],
  light: [0.68, 0.62, 0.38],
  outline: { c: 1, edge: 0.04 },
  camera: { target: [0, 3.4, 0], dist: 20, pitch: 0.02, yaw: 0.05 },
  splatDetail: 1,
  detail: 6,
  dither: 0.25,
  radius: 20,

  terrain: { x0: -18, x1: 18, z0: -18, z1: 18, res: 0.35 },
  dais: [
    { at: [0, 0.1, 0], h: [3.8, 0.325, 3.8], mat: 'stone', res: 0.12 },
    { at: [0, 0.62, 0], h: [2.7, 0.25, 2.7], mat: 'sandLight', res: 0.12 },
    { at: [0, 1.05, 0], h: [1.8, 0.21, 1.8], mat: 'stone', res: 0.12 }
  ],
  pylon: { x: 2.45, at: [2.45, 4.1, 0], h: [0.675, 3.2, 0.75], res: 0.1 },
  inlay: { at: [2.45, 4.2, 0.76], h: [0.16, 2.3, 0.06], res: 0.06 },
  arch: { at: [0, 6.6, 0], rIn: 1.95, rOut: 3.15, depth: 1.45, res: 0.09 },
  halo: { at: [0, 6.5, 0], r: 1.85, tube: 0.125, res: 0.05 },
  crystal: { at: [0, 4.3, 0], face: 0.55, stretch: [0.8, 1.35, 0.8], res: 0.07 },
  ring: { r: 1.7, tube: 0.09, res: 0.05 },
  pillars: [
    [-5.8, -2.5, 4.6], [-7.4, 1.8, 3.3], [-4.8, 4.4, 2.6],
    [5.8, -2.2, 5.1], [7.2, 2.4, 3.8], [5.0, 4.8, 2.2]
  ],
  pillarRes: 0.08,
  bannerAnchors: [[-5.8, 4.1, -2.5], [5.8, 4.6, -2.2]], // y computed from duneH in build()
  bannerRes: 0.07,
  mesas: [
    { at: [-11.5, 2.6, -12.5], h: [3.1, 2.9, 2.4], yaw: 0.35, mat: 'mesa', res: 0.22 },
    { at: [12.0, 3.2, -13.0], h: [3.6, 3.4, 2.6], yaw: -0.4, mat: 'mesaFar', res: 0.22 }
  ],
  moons: [
    { at: [-6.5, 11.2, -16.5], r: [2.1, 2.1, 1.4], mat: 'moonGold', res: 0.3 },
    { at: [4.5, 12.8, -17.5], r: [1.15, 1.15, 0.9], mat: 'moonLav', res: 0.25 }
  ]
};

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const yawAx = a => [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]];

// Rolling dunes, copied from the demo (flat plateau under the altar).
const duneH = (x, z) => {
  const r = Math.hypot(x, z);
  const plateau = r < 5.2 ? Math.max(0, 1 - r / 5.2) * 0.45 : 0;
  return Math.sin(x * 0.22 + z * 0.14) * 0.95 +
    Math.cos(z * 0.28 - x * 0.1) * 0.65 +
    Math.sin(x * 0.7 + z * 0.5) * 0.18 + plateau - 0.6;
};

const arcLoop = (rIn, rOut, segs = 24) => {
  const pts = [];
  for (let i = 0; i <= segs; i++) { const a = (i / segs) * Math.PI; pts.push([Math.cos(a) * rOut, Math.sin(a) * rOut]); }
  for (let i = segs; i >= 0; i--) { const a = (i / segs) * Math.PI; pts.push([Math.cos(a) * rIn, Math.sin(a) * rIn]); }
  return [pts];
};
const circlePts = (at, r, wobble = 0, segs = 28, inXZ = false) => {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(inXZ
      ? [at[0] + Math.cos(a) * r, at[1] + Math.sin(a * 2) * wobble, at[2] + Math.sin(a) * r]
      : [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2]]);
  }
  return pts;
};

module.exports = ({ makeBuilder, makeSculpt, KIT: K }) => ({
  id: 'moebius-desert',
  name: 'Moebius Monolith Ruin',
  seed: CONFIG.seed,
  build(seed, { splatDetail, controls } = {}) {
    const B = makeBuilder(seed, CONFIG.palette);
    const S = K.sculpt(makeSculpt(B));
    const C = CONFIG;
    const requested = splatDetail ?? controls?.splatDetail ?? C.splatDetail;
    const splatScale = Number.isFinite(requested) && requested > 0
      ? Math.min(8, Math.max(0.25, requested)) : C.splatDetail;
    const detailRes = v => v / splatScale;

    const sunLength = Math.hypot(...C.light);
    S.sun = C.light.map(v => v / sunLength);
    S.amb = 0.16;
    S.sky = 0.3;

    const M = {
      sandWarm: { r: [1, 2, 3] },
      sandMid: { r: [3, 4, 5] },
      sandLight: { r: [6, 7] },
      stone: { r: [11, 10, 9, 8] },
      mesa: { r: [12, 13, 14] },
      mesaFar: { r: [12, 15] },
      tealGlow: { r: [16, 17, 18], em: true, v: 0.5 },
      obsidian: { r: [19, 20, 21] },
      coral: { r: [22, 23, 24] },
      goldGlow: { r: [25, 26, 27], em: true, v: 0.55 },
      moonGold: { r: [25, 26, 27], em: true, v: 0.65 },
      moonLav: { r: [28, 29, 30], em: true, v: 0.45 }
    };
    M.sand = {
      r: [1, 2, 3, 5, 7],
      rf: (x, y, z) => {
        const ripple = 0.5 + 0.5 * Math.sin(x * 1.6 + z * 0.7);
        const t = clamp01(0.35 + y * 0.25 + ripple * 0.25);
        return t < 0.33 ? M.sandWarm.r : t < 0.66 ? M.sandMid.r : M.sandLight.r;
      }
    };

    // Dunes
    S.terrain(M.sand, { h: duneH, x0: C.terrain.x0, x1: C.terrain.x1, z0: C.terrain.z0, z1: C.terrain.z1, res: detailRes(C.terrain.res) });

    // Stepped altar dais
    for (const d of C.dais) S.box(d.at, d.h, M[d.mat], { rd: 0.04, res: detailRes(d.res) });

    // Twin pylons + glowing teal inlays
    for (const sx of [-1, 1]) {
      S.box([sx * C.pylon.x, C.pylon.at[1], 0], C.pylon.h, M.mesa, { rd: 0.04, res: detailRes(C.pylon.res) });
      S.box([sx * C.inlay.at[0], C.inlay.at[1], C.inlay.at[2]], C.inlay.h, M.tealGlow, { res: detailRes(C.inlay.res) });
    }

    // Great stone arch (rectangular section) + teal portal halo (round tube)
    S.extrude(arcLoop(C.arch.rIn, C.arch.rOut), C.arch.at, C.arch.depth, M.stone, { rd: 0.05, res: detailRes(C.arch.res) });
    S.tube(circlePts(C.halo.at, C.halo.r), C.halo.tube, C.halo.tube, M.tealGlow, { res: detailRes(C.halo.res) });

    // Levitating crystal (faceted octahedron, stretched) + golden ring around it
    const crystal = S.regular('d8', C.crystal.at, C.crystal.face, M.obsidian, { hold: true, res: detailRes(C.crystal.res) });
    S.warp(crystal, { stretch: C.crystal.stretch, c: C.crystal.at }, { res: detailRes(C.crystal.res) });
    S.tube(circlePts(C.crystal.at, C.ring.r, 0.32, 28, true), C.ring.tube, C.ring.tube, M.goldGlow, { res: detailRes(C.ring.res) });

    // Ruined colonnade pillars (lathe caps itself)
    for (const [px, pz, ph] of C.pillars)
      S.lathe([px, duneH(px, pz) - 0.3, pz], ph, [0.48, 0.42], M.stone, { res: detailRes(C.pillarRes) });

    // Banners: five thin strips per hanging banner, following the demo wave.
    // Anchors are [x, height above the dune there, z] from the demo.
    for (const [bx, lift, bz] of C.bannerAnchors) {
      const by = duneH(bx, bz) + lift;
      for (let i = 0; i < 5; i++) {
        const u = (i + 0.5) / 5;
        S.box([bx + 0.5 + u * 2.2, by - 1.2 - u * 0.35, bz + Math.sin(u * 4.5) * 0.25],
          [0.23, 1.2, 0.03], M.coral, { ax: yawAx(Math.atan2(-Math.cos(u * 4.5) * 1.125, 2.2)), res: detailRes(C.bannerRes) });
      }
    }

    // Distant mesas + celestial moons
    for (const m of C.mesas) S.box(m.at, m.h, M[m.mat], { rd: 0.06, ax: yawAx(m.yaw), res: detailRes(m.res) });
    for (const m of C.moons) S.ball(m.at, m.r, M[m.mat], { res: detailRes(m.res) });

    S.bake();

    return B.finish({
      cam: C.camera,
      detail: Math.round(C.detail * splatScale),
      dither: C.dither,
      radius: C.radius,
      outline: C.outline
    });
  }
});
