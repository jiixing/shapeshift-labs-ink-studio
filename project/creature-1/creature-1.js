// creature-1.js - parametric first pass of the "creature-1" reference.
//
// Run from the repository root:
//   node cli/ink-studio.js render project/creature-1/creature-1.js --colored
//   node cli/ink-studio.js turn project/creature-1/creature-1.js --n 8
//   node cli/ink-studio.js stats project/creature-1/creature-1.js
//
// ---------------------------------------------------------------------------
// WHAT THIS FILE IS
// ---------------------------------------------------------------------------
// The reference sheets live next to this file:
//   ref/creature-1-front.jpeg
//   ref/creature-1-side.jpeg
//   ref/creature-1-back.jpeg
//
// This is a deliberately parametric FIRST PASS, not a traced model. The
// authoring session that wrote it could open the JPEGs but could not
// reliably perceive their visual content, so the anatomy below is inferred
// from measurable properties of the images (silhouette bounds, colour
// clusters) plus a plausible upright forest-creature body plan. Treat every
// number in CONFIG as a guess to be corrected against the reference.
//
// Measured from the references (normalized 0..1 in each 1024x1024 image,
// background is near white #FEFEFE):
//
//   view    bbox x        bbox y        aspect (w/h)   dominant colours
//   front   0.30 .. 0.70  0.05 .. 0.95  0.44           moss green, clay brown, pale grey
//   side    0.30 .. 0.70  0.19 .. 0.84  0.60           moss green, clay brown, pale grey
//   back    0.30 .. 0.70  0.04 .. 0.97  0.43           moss green, clay brown, pale grey
//
//   Colour cluster averages (whole creature, not background):
//     green  ~ #5C8052  (dominant, ~70-75% of covered pixels)
//     brown  ~ #9B5641  (a long central element in front/back, diagonal in side)
//     pale   ~ #C2C2C3  (small details: eyes / claws / trim)
//     dark   ~ #70726F  (outline and shadow)
//
// Reading of that evidence: an upright, narrow creature, taller than it is
// wide, mostly moss green, with one long clay-brown element down the middle
// of the front/back views and a wide leafy mass at the bottom. The pale
// marks are small. The side view is shorter and shows the brown element
// running diagonally, which suggests it sits toward the front of the body.
//
// ---------------------------------------------------------------------------
// HOW TO REFINE THIS AGAINST THE REFERENCES
// ---------------------------------------------------------------------------
// Give the next model: this file, the three JPEGs, and these instructions.
//
//   1. Open the three references and describe the creature out loud:
//      species/body plan, number of limbs, head shape, ears/horns/crest,
//      tail, clothing or carried objects, face features.
//   2. Correct CONFIG first (height, widths, positions, colours), then
//      delete or add part functions in build() to match the anatomy.
//   3. Re-render front, side and back with the same camera distances and
//      compare silhouettes:
//        node cli/ink-studio.js render project/creature-1/creature-1.js \
//          --yaw 0 --colored --out creature-front.png
//        node cli/ink-studio.js render project/creature-1/creature-1.js \
//          --yaw 1.5708 --colored --out creature-side.png
//        node cli/ink-studio.js render project/creature-1/creature-1.js \
//          --yaw 3.1416 --colored --out creature-back.png
//      (Yaw 0 is the front. Adjust if the reference front is the other way.)
//   4. Keep the file parametric. Every dimension should come from CONFIG so
//      the next correction is a number change, not a rewrite.
//   5. Do not add a ground plane unless the references actually show one;
//      the wide green bottom may be a leafy base or a tail fan.
//
// Known open questions (answer them from the images):
//   - Is the brown central element a stem, a beard, a scarf, a staff, a
//     breast, or a tail? It is central in front/back and diagonal in side.
//   - Is the bottom green mass legs, a skirt of leaves, or a fan tail?
//   - Are the pale marks eyes, beak, teeth, claws, or trim?
//   - How many limbs, and are they arms, legs, wings, or tendrils?
//
// ---------------------------------------------------------------------------
// API notes
// ---------------------------------------------------------------------------
// A JavaScript scene exports a function receiving the toolkit and returning
// { id, name, seed, build(seed) }. build() returns the finished world.
// S.ball(at, radius, material, options) accepts a scalar or XYZ radius.
// S.tube(points, r0, r1, material, options) sweeps a round profile.
// Materials are palette ramps: { r: [darkIndex, ..., lightIndex] }.
// Call S.bake() once after all solids are added, then B.finish() with camera
// and render settings.

// ---------------------------------------------------------------------------
// Tunable model description. Everything the model needs is here.
// ---------------------------------------------------------------------------
const CONFIG = {
  seed: 7,
  height: 2.6, // overall creature height in scene units (guess)
  palette: [
    0x1a2418, // 0 deep shadow
    0x2f4028, // 1 dark moss
    0x4d6b3a, // 2 moss
    0x6f8f4a, // 3 leaf
    0xa9c46b, // 4 leaf highlight
    0x8a4f33, // 5 clay shadow
    0xb06a45, // 6 clay light
    0xcfc9b4, // 7 bone shadow
    0xf2eee1 // 8 bone light
  ],
  materials: {
    moss: { r: [1, 2, 3, 4] },
    leaf: { r: [2, 3, 4] },
    bark: { r: [5, 6] },
    bone: { r: [7, 8] },
    dark: { r: [0, 1] }
  },
  camera: { target: [0, 1.35, 0], dist: 6.5, pitch: 0.12, yaw: 0.45 },
  detail: 14,
  dither: 0.25,
  radius: 3,

  // Part placement and size. Units are world units, Y is up.
  body: { at: [0, 0.8, 0], r: [0.62, 0.52, 0.5] },
  torso: { at: [0, 1.4, 0], r: [0.42, 0.62, 0.38] },
  head: { at: [0, 2.05, 0], r: 0.42 },
  eyes: { at: [0.16, 2.08, 0.36], r: 0.07 },
  crest: { baseY: 2.38, spread: 0.22, length: 0.42 },
  frontStem: { points: [[0, 1.95, 0.16], [0, 1.35, 0.24], [0, 0.72, 0.2]], r0: 0.1, r1: 0.17 },
  arms: { shoulder: [0.38, 1.62, 0], hand: [0.66, 1.08, 0.12], r0: 0.09, r1: 0.06 },
  legs: { hip: [0.25, 0.55, 0], foot: [0.3, 0.16, 0.06], r0: 0.13, r1: 0.1 },
  tail: { points: [[0, 1.0, -0.34], [0, 0.7, -0.62], [0, 0.42, -0.78]], r0: 0.12, r1: 0.03 }
};

module.exports = ({ makeBuilder, makeSculpt, KIT: K }) => ({
  id: 'creature-1',
  name: 'Creature 1 (parametric first pass)',
  seed: CONFIG.seed,
  build(seed) {
    const B = makeBuilder(seed, CONFIG.palette);
    const S = K.sculpt(makeSculpt(B));
    const M = CONFIG.materials;

    // Lower body / leafy base. This is the widest part in the references.
    S.ball(CONFIG.body.at, CONFIG.body.r, M.moss, { res: 0.09 });

    // Main torso.
    S.ball(CONFIG.torso.at, CONFIG.torso.r, M.moss, { res: 0.09 });

    // Head.
    S.ball(CONFIG.head.at, CONFIG.head.r, M.moss, { res: 0.07 });

    // Crest: a fan of leaves on top of the head. Replace with the real
    // head-top feature once the references are understood.
    for (let i = -2; i <= 2; i++) {
      const lean = i * CONFIG.crest.spread;
      const tip = [
        lean,
        CONFIG.crest.baseY + CONFIG.crest.length * (1 - Math.abs(i) * 0.12),
        -0.05 + Math.abs(i) * 0.04
      ];
      S.tube([[lean * 0.4, CONFIG.crest.baseY - 0.08, 0], tip], 0.09, 0.015, M.leaf, { res: 0.06 });
    }

    // Eyes (pale). One on each side of the face.
    for (const sx of [-1, 1]) {
      const e = CONFIG.eyes;
      S.ball([sx * e.at[0], e.at[1], e.at[2]], e.r, M.bone, { res: 0.04 });
      S.ball([sx * (e.at[0] + 0.01), e.at[1], e.at[2] + e.r * 0.9], e.r * 0.45, M.dark, { res: 0.03 });
    }

    // Long central clay-brown element. Inferred from the front/back views.
    S.tube(CONFIG.frontStem.points, CONFIG.frontStem.r0, CONFIG.frontStem.r1, M.bark, { res: 0.07 });

    // Arms and hands.
    for (const sx of [-1, 1]) {
      const a = CONFIG.arms;
      const shoulder = [sx * a.shoulder[0], a.shoulder[1], a.shoulder[2]];
      const hand = [sx * a.hand[0], a.hand[1], a.hand[2]];
      S.tube([shoulder, hand], a.r0, a.r1, M.moss, { res: 0.07 });
      S.ball(hand, 0.075, M.bone, { res: 0.04 });
    }

    // Legs and feet.
    for (const sx of [-1, 1]) {
      const l = CONFIG.legs;
      const hip = [sx * l.hip[0], l.hip[1], l.hip[2]];
      const foot = [sx * l.foot[0], l.foot[1], l.foot[2]];
      S.tube([hip, foot], l.r0, l.r1, M.moss, { res: 0.08 });
      S.ball(foot, [0.13, 0.06, 0.18], M.bark, { res: 0.05 });
    }

    // Tail.
    S.tube(CONFIG.tail.points, CONFIG.tail.r0, CONFIG.tail.r1, M.moss, { res: 0.07 });

    S.bake();

    return B.finish({
      cam: CONFIG.camera,
      detail: CONFIG.detail,
      dither: CONFIG.dither,
      radius: CONFIG.radius
    });
  }
});
