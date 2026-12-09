// creature-1.js - parametric model of the "creature-1" reference sheets.
//
// Run from the repository root:
//   node cli/ink-studio.js render project/creature-1/creature-1.js --colored
//   node cli/ink-studio.js stats project/creature-1/creature-1.js
//   node project/creature-1/script/render.js          (front / 3-4 / side / back stills)
//   node project/creature-1/script/serve.js           (live viewer, mouse orbit)
//
// ---------------------------------------------------------------------------
// WHAT THE REFERENCES SHOW
// ---------------------------------------------------------------------------
// ref/creature-1-front.jpeg, ref/creature-1-side.jpeg, ref/creature-1-back.jpeg
// are three drawings of the same creature: a cartoon alien caterpillar.
//
//   Body     A long segmented grub. A big round front bulb, then segments that
//            shrink toward the rear and sweep up into a pointed tail. Yellow
//            oval spots run along each flank, one per segment; small
//            red-brown spikes stand along the back of the rear segments and
//            the tail.
//   Neck     Rises from the top of the front bulb and leans BACK toward the
//            tail. It is ringed like a caterpillar and shades from body green
//            at the top, through olive and tan, to red and orange at the base.
//            A red pointed drip runs from the neck base down the front of the
//            bulb. Small nubs sit in a line down the neck.
//   Head     Wider than tall, with a wrinkled collar under it and a small
//            knob on each side of the collar. Three large eyes sit across the
//            front (pale rim, teal iris, dark pupil, white highlight) and
//            each side of the head carries one small eye.
//   Crown    A tuft of thin tapering tentacles, light yellow-green, curling
//            outward, about as tall as the head is wide.
//   Limbs    Two thin arms hang down the front of the bulb and end in pale
//            claws. Five pairs of thin legs stand under the body, each with a
//            knee; the front pair splays wide and high on the bulb's flank.
//
// Coordinates: +Y up, +Z is the creature's front, -Z is the tail. Yaw 0 shows
// the front, yaw PI/2 the side (tail to the right of the picture), yaw PI the
// back.
//
// ---------------------------------------------------------------------------
// HOW TO REFINE THIS AGAINST THE REFERENCES
// ---------------------------------------------------------------------------
// 1. Every dimension is a number in CONFIG. Correct CONFIG first, then add or
//    remove parts in build(). Nothing below build() should need editing for
//    an ordinary correction.
// 2. Compare at matching views:
//      node cli/ink-studio.js render project/creature-1/creature-1.js \
//        --colored --ortho on --px 2 --w 512 --h 512 --zoom 1.6 \
//        --target 0,1.65,-0.15 --yaw 0 --out front.png
//    (--yaw 1.5708 for the side, --yaw 3.1416 for the back).
// 3. Keep it parametric: a later correction should be a number change.
//
// Known differences from the references (left as they are):
//   - The references are drawings, not projections: their side view is drawn
//     shorter and turned three-quarters, so it cannot match exactly.
//   - The eyes are simplified to rim / iris / pupil / highlight balls.
//   - The hand-drawn hatching and ink line of the references are not
//     reproduced; the renderer draws its own contour.
//   - The back view is the weakest match: the light comes from the front, so
//     the tail cone that the back reference shows standing in the middle of
//     the body reads dark. Moving CONFIG.light toward straight down, or
//     dropping index 1 from the moss ramp, brightens it.
//
// ---------------------------------------------------------------------------
// REFINEMENT LOG
// ---------------------------------------------------------------------------
// Round 1 (out/round1-compare-*.png): anatomy rebuilt from the references:
// segmented body, ringed neck with its colour bands, three-eyed head, tentacle
// crown, arms with claws, five pairs of legs, flank spots, dorsal spikes.
// Round 2 (out/round2-compare-*.png): head and eyes enlarged, neck thickened
// and its rings deepened, body fattened and the tail lengthened with a red
// tip, the red drip pulled out to the front surface, crown widened and
// thinned, legs lengthened and splayed. Two rounds were the agreed limit, so
// what is left is listed under "known differences" above.
//
// ---------------------------------------------------------------------------
// API notes
// ---------------------------------------------------------------------------
// A scene exports a function receiving the toolkit and returning
// { id, name, seed, build(seed) }. build() returns the finished world.
//   S.ball(at, radius, material, options)   radius may be a number or [x,y,z]
//   S.tube(points, r0, r1, material, o)     r0 may be a function of 0..1
// A material is a palette ramp { r: [darkIndex, ..., lightIndex] }. A
// material may also carry rf(x, y, z) -> ramp, which picks the ramp per point.
// rf receives WORLD coordinates on tubes and LOCAL coordinates (relative to
// the solid's centre) on balls, boxes, lathes and tori.
// Palette index 0 is the background, so no ramp uses it.
// Call S.bake() once after all solids are added, then B.finish().
// Splat detail: build(seed, { splatDetail }) divides every part's res by the
// factor (and multiplies the finished detail by it), so 2 gives roughly 4x
// the splats. The default CONFIG.splatDetail (1) keeps the res values in
// CONFIG unchanged. The viewer buttons use this, as does
// `--params '{"splatDetail":2}'` on the CLI (read from controls).

// ---------------------------------------------------------------------------
// Tunable model description.
// ---------------------------------------------------------------------------
const CONFIG = {
  seed: 11,
  palette: [
    0xf4f4f0, //  0 background
    0x16261c, //  1 deep shadow
    0x2c4a33, //  2 dark moss
    0x4a7a4c, //  3 moss
    0x6fa65c, //  4 leaf
    0xa5d16a, //  5 light leaf
    0xd3e86e, //  6 tentacle tip
    0x4f8f80, //  7 teal iris
    0xcfe6c0, //  8 pale rim / claw
    0xf8fbf2, //  9 white highlight
    0x1d2b28, // 10 pupil
    0xc8453a, // 11 red
    0xe2703a, // 12 orange
    0xa8905a, // 13 olive tan
    0xf0d040, // 14 yellow spot
    0x8a3a2a, // 15 dark red-brown
    0x7fa05a // 16 olive green
  ],
  materials: {
    moss: { r: [1, 2, 3, 4, 5] },
    tentacle: { r: [4, 5, 6] },
    eyeRim: { r: [4, 8] },
    iris: { r: [2, 7] },
    pupil: { r: [10] },
    white: { r: [9] },
    claw: { r: [8, 9] },
    spot: { r: [14] },
    spike: { r: [15, 11] },
    drip: { r: [15, 11, 12] }
  },
  // Neck colour bands, bottom to top: [height, ramp]. A point takes the ramp
  // of the last band at or below its height.
  neckBands: [
    [0.0, [15, 11, 12]],
    [1.66, [15, 12, 13]],
    [1.80, [2, 16, 13]],
    [1.92, [1, 2, 3, 4, 5]]
  ],
  light: [0.2, 0.9, 0.35],
  outline: { c: 1, edge: 0.05 },
  camera: { target: [0, 1.55, -0.15], dist: 8.2, pitch: 0.06, yaw: 0 },
  splatDetail: 1, // 1 = the res values below as-is; 2 = half spacing, ~4x splats
  detail: 4,
  dither: 0.25,
  radius: 3.6,

  // Spine of the body, front bulb to tail tip: [x, y, z, radius]. Each entry
  // becomes one segment, an ellipsoid a little wider than it is tall.
  body: {
    spine: [
      [0, 0.78, 0.46, 0.36],
      [0, 0.76, 0.18, 0.56],
      [0, 0.74, -0.14, 0.52],
      [0, 0.76, -0.46, 0.46],
      [0, 0.82, -0.76, 0.38],
      [0, 0.94, -1.02, 0.29],
      [0, 1.14, -1.20, 0.20],
      [0, 1.38, -1.26, 0.11],
      [0, 1.62, -1.20, 0.03]
    ],
    squash: [1.08, 0.94, 1.0],
    tailFrom: 5,
    tipLength: 0.2,
    res: 0.07
  },
  // Neck, bottom to top: [x, y, z, radius]. It leans back toward the tail.
  neck: {
    spine: [
      [0, 1.00, 0.34, 0.34],
      [0, 1.38, 0.24, 0.30],
      [0, 1.74, 0.12, 0.26],
      [0, 2.04, 0.04, 0.26]
    ],
    rings: 9,
    ringDepth: 0.09,
    nubs: 7,
    nubR: 0.055,
    res: 0.06
  },
  head: { at: [0, 2.34, 0.02], r: [0.46, 0.32, 0.40], res: 0.05 },
  collar: { at: [0, 2.10, 0.04], r: [0.34, 0.14, 0.30], knob: [0.30, 2.05, 0.04], knobR: 0.08 },
  // The three front eyes: [x, y, z, radius].
  eyes: [
    [0, 2.40, 0.32, 0.19],
    [0.29, 2.40, 0.24, 0.18],
    [-0.29, 2.40, 0.24, 0.18]
  ],
  eyeParts: { iris: 0.72, irisOut: 0.45, pupil: 0.42, pupilOut: 0.86, glint: 0.2 },
  earEyes: { at: [0.46, 2.38, 0.02], r: 0.11 },
  crown: {
    outer: { count: 12, baseR: 0.24, spread: 0.72, length: 0.56, r0: 0.05, r1: 0.012 },
    inner: { count: 9, baseR: 0.12, spread: 0.34, length: 0.70, r0: 0.045, r1: 0.012 },
    baseY: 2.58,
    curl: 0.22,
    res: 0.035
  },
  arms: {
    shoulder: [0.30, 0.90, 0.70],
    elbow: [0.42, 0.58, 0.90],
    hand: [0.26, 0.32, 0.94],
    r0: 0.06,
    r1: 0.042,
    claws: 3,
    clawLength: 0.15,
    clawR: 0.03
  },
  legs: {
    // One pair per spine entry listed here, counted from the front bulb.
    at: [1, 2, 3, 4, 5],
    hipOut: 0.8,
    hipDrop: 0.55,
    kneeOut: 0.22,
    fan: 0.3,
    footOut: 0.48,
    r0: 0.05,
    r1: 0.025,
    // The front pair sits high on the flank and splays wide.
    front: { hip: [0.44, 0.98, 0.18], knee: [0.72, 0.84, 0.20], foot: [0.82, 0.02, 0.26], r0: 0.055, r1: 0.028 }
  },
  spots: { at: [2, 3, 4, 5, 6], drop: 0.12, size: [0.03, 0.05, 0.07] },
  spikes: { at: [3, 4, 5, 6, 7], length: 0.12, r0: 0.05 },
  drip: { fromY: 1.16, toY: 0.78, r0: 0.13, r1: 0.02 },
  neckNubs: { at: [0.31, 1.22, 0.36], r: 0.055 }
};

const lerp = (a, b, t) => a + (b - a) * t;

// Points and a radius function (of 0..1 along the path) from a [x,y,z,r] spine.
function sweep(spine, rings = 0, depth = 0) {
  const pts = spine.map(p => [p[0], p[1], p[2]]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  }
  const total = cum[cum.length - 1];
  const radius = t => {
    const d = t * total;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const r = lerp(spine[i - 1][3], spine[i][3], (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1));
    return rings ? r * (1 + depth * Math.sin(t * rings * 2 * Math.PI)) : r;
  };
  return { pts, radius };
}

// Small deterministic generator, so the crown is the same on every build.
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

module.exports = ({ makeBuilder, makeSculpt, KIT: K }) => ({
  id: 'creature-1',
  name: 'Creature 1 (alien caterpillar)',
  seed: CONFIG.seed,
  build(seed, { splatDetail, controls } = {}) {
    const B = makeBuilder(seed, CONFIG.palette);
    const S = K.sculpt(makeSculpt(B));
    const M = CONFIG.materials;
    const C = CONFIG;
    // shortcut: clamped to 0.25..8, beyond that splat counts explode or smear
    const requested = splatDetail ?? controls?.splatDetail ?? C.splatDetail;
    const splatScale = Number.isFinite(requested) && requested > 0
      ? Math.min(8, Math.max(0.25, requested))
      : C.splatDetail;
    const detailRes = value => value / splatScale;
    const rnd = random(C.seed);
    const sunLength = Math.hypot(...C.light);
    S.sun = C.light.map(v => v / sunLength);

    // Neck colour at a height: the last band at or below it.
    const neckRampAt = y => {
      let ramp = C.neckBands[0][1];
      for (const [height, band] of C.neckBands) if (y >= height) ramp = band;
      return ramp;
    };

    // ---- body: front bulb, segments, tail ---------------------------------
    const spineAt = i => C.body.spine[i];
    const q = C.body.squash;
    const tailFrom = C.body.tailFrom;
    C.body.spine.forEach(([x, y, z, r], i) => {
      if (i < tailFrom) S.ball([x, y, z], [r * q[0], r * q[1], r * q[2]], M.moss, { res: detailRes(C.body.res) });
    });
    // The tail is one tapering sweep so the last segments do not read as beads.
    const tail = sweep(C.body.spine.slice(tailFrom));
    const tipY = C.body.spine[C.body.spine.length - 1][1];
    S.tube(
      tail.pts,
      tail.radius,
      0,
      { r: M.moss.r, rf: (x, y) => (y > tipY - C.body.tipLength ? M.spike.r : null) },
      { res: detailRes(C.body.res) }
    );

    // Front of the body at a height, so surface marks follow the silhouette.
    const frontZ = y => {
      let best = -Infinity;
      for (const [bx, by, bz, r] of C.body.spine) {
        const dy = (y - by) / (r * q[1]);
        if (Math.abs(dy) < 1) best = Math.max(best, bz + r * q[2] * Math.sqrt(1 - dy * dy));
      }
      return best;
    };

    // Yellow spots, one per segment on each flank.
    for (const i of C.spots.at) {
      const [x, y, z, r] = spineAt(i);
      for (const sx of [-1, 1]) {
        S.ball([sx * (x + r * q[0] * 0.97), y - r * C.spots.drop, z], C.spots.size, M.spot, { res: detailRes(0.03) });
      }
    }

    // Spikes along the back of the rear segments and the tail.
    for (const i of C.spikes.at) {
      const [x, y, z, r] = spineAt(i);
      S.tube(
        [[x, y + r * q[1] * 0.85, z], [x, y + r * q[1] + C.spikes.length, z - C.spikes.length * 0.45]],
        C.spikes.r0 * (0.5 + r),
        0.008,
        M.spike,
        { res: detailRes(0.03) }
      );
    }

    // ---- neck -------------------------------------------------------------
    const neck = sweep(C.neck.spine, C.neck.rings, C.neck.ringDepth);
    S.tube(neck.pts, neck.radius, 0, { r: M.moss.r, rf: (x, y) => neckRampAt(y) }, { res: detailRes(C.neck.res) });

    // Nubs down the front and back of the neck, coloured like the neck there.
    const neckBase = neck.pts[0];
    const neckTop = neck.pts[neck.pts.length - 1];
    for (let i = 0; i < C.neck.nubs; i++) {
      const t = (i + 0.5) / C.neck.nubs;
      const at = [lerp(neckBase[0], neckTop[0], t), lerp(neckBase[1], neckTop[1], t), lerp(neckBase[2], neckTop[2], t)];
      const r = neck.radius(t);
      for (const sz of [-1, 1]) {
        S.ball([at[0], at[1], at[2] + sz * r * 0.95], C.neck.nubR, { r: neckRampAt(at[1]) }, { res: detailRes(0.03) });
      }
    }

    // Red drip down the front of the bulb, and the two nubs beside the neck base.
    const neckFrontZ = y => {
      const a = C.neck.spine[0], b = C.neck.spine[C.neck.spine.length - 1];
      const t = Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1])));
      return lerp(a[2], b[2], t) + lerp(a[3], b[3], t);
    };
    const dripAt = y => [0, y, Math.max(frontZ(y), neckFrontZ(y)) + 0.01];
    S.tube([dripAt(C.drip.fromY), dripAt(C.drip.toY)], C.drip.r0, C.drip.r1, M.drip, { res: detailRes(0.04) });
    for (const sx of [-1, 1]) {
      const n = C.neckNubs.at;
      S.ball([sx * n[0], n[1], n[2]], C.neckNubs.r, M.drip, { res: detailRes(0.03) });
    }

    // ---- head -------------------------------------------------------------
    S.ball(C.head.at, C.head.r, M.moss, { res: detailRes(C.head.res) });
    S.ball(C.collar.at, C.collar.r, M.moss, { res: detailRes(0.05) });
    for (const sx of [-1, 1]) {
      const k = C.collar.knob;
      S.ball([sx * k[0], k[1], k[2]], C.collar.knobR, M.moss, { res: detailRes(0.03) });
    }

    // Eyes: pale rim, teal iris, dark pupil, white glint.
    const eye = (at, r, facing) => {
      const P = C.eyeParts;
      const out = k => [at[0] + facing[0] * r * k, at[1] + facing[1] * r * k, at[2] + facing[2] * r * k];
      S.ball(at, r, M.eyeRim, { res: detailRes(0.03) });
      S.ball(out(P.irisOut), r * P.iris, M.iris, { res: detailRes(0.03) });
      const pupil = out(P.pupilOut);
      S.ball(pupil, r * P.pupil, M.pupil, { res: detailRes(0.025) });
      S.ball([pupil[0] - 0.3 * r, pupil[1] + 0.42 * r, pupil[2] + 0.1 * r], r * P.glint, M.white, { res: detailRes(0.02) });
    };
    for (const [x, y, z, r] of C.eyes) {
      const len = Math.hypot(x, y - C.head.at[1], z) || 1;
      eye([x, y, z], r, [x / len, (y - C.head.at[1]) / len, z / len]);
    }
    for (const sx of [-1, 1]) {
      const e = C.earEyes;
      eye([sx * e.at[0], e.at[1], e.at[2]], e.r, [sx, 0, 0.15]);
    }

    // ---- crown of tentacles ----------------------------------------------
    const ring = (spec, phase) => {
      for (let i = 0; i < spec.count; i++) {
        const a = (i / spec.count) * 2 * Math.PI + phase + (rnd() - 0.5) * 0.25;
        const ca = Math.cos(a), sa = Math.sin(a);
        const length = spec.length * (0.85 + rnd() * 0.3);
        const spread = spec.spread * (0.8 + rnd() * 0.4);
        const tip = [
          ca * spread + (rnd() - 0.5) * C.crown.curl,
          C.crown.baseY + length,
          sa * spread * 0.8 + (rnd() - 0.5) * C.crown.curl
        ];
        S.tube(
          [
            [ca * spec.baseR, C.crown.baseY, sa * spec.baseR * 0.8],
            [ca * spread * 0.7, C.crown.baseY + length * 0.42, sa * spread * 0.55],
            tip,
            [tip[0] + ca * C.crown.curl, tip[1] - C.crown.curl * 0.6, tip[2] + sa * C.crown.curl * 0.8]
          ],
          spec.r0,
          spec.r1,
          M.tentacle,
          { res: detailRes(C.crown.res) }
        );
      }
    };
    ring(C.crown.outer, 0.2);
    ring(C.crown.inner, 0.9);

    // ---- arms -------------------------------------------------------------
    for (const sx of [-1, 1]) {
      const a = C.arms;
      const mirror = p => [sx * p[0], p[1], p[2]];
      const hand = mirror(a.hand);
      S.tube([mirror(a.shoulder), mirror(a.elbow), hand], a.r0, a.r1, M.moss, { res: detailRes(0.045) });
      for (let i = 0; i < a.claws; i++) {
        const off = (i - (a.claws - 1) / 2) * 0.06;
        S.tube(
          [hand, [hand[0] + off, hand[1] - a.clawLength, hand[2] + 0.05]],
          a.clawR,
          0.006,
          M.claw,
          { res: detailRes(0.025) }
        );
      }
    }

    // ---- legs -------------------------------------------------------------
    const bodyMid = C.body.spine[2][2];
    for (const i of C.legs.at) {
      const [x, y, z, r] = spineAt(i);
      for (const sx of [-1, 1]) {
        const hip = [sx * (x + r * C.legs.hipOut), y - r * C.legs.hipDrop, z];
        const fan = (z - bodyMid) * C.legs.fan;
        const knee = [hip[0] + sx * C.legs.kneeOut, hip[1] - 0.02, z + fan * 0.4];
        const foot = [hip[0] + sx * C.legs.footOut, 0.02, z + fan];
        S.tube([hip, knee, foot], C.legs.r0, C.legs.r1, M.moss, { res: detailRes(0.045) });
      }
    }
    for (const sx of [-1, 1]) {
      const f = C.legs.front;
      const mirror = p => [sx * p[0], p[1], p[2]];
      S.tube([mirror(f.hip), mirror(f.knee), mirror(f.foot)], f.r0, f.r1, M.moss, { res: detailRes(0.045) });
    }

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
