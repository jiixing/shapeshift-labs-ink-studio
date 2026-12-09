// boolean-op.js - a gallery of boolean operations on one sphere and one cube.
//
// Run from the repository root:
//   node cli/ink-studio.js render project/boolean-op/boolean-op.js --colored
//   node cli/ink-studio.js stats project/boolean-op/boolean-op.js
//   node cli/ink-studio.js render project/boolean-op/boolean-op.js --colored \
//     --ortho on --px 3 --w 960 --h 420 --zoom 2.1 --target 0,1.3,0 \
//     --out project/boolean-op/boolean-op-front.png
//
// Every shape is a sphere with a rounded cube against it, laid out in a grid.
// From the front, left to right, then the second row:
//
//   row 0  1. plain negative cut   sphere added, cube added with { neg: true }
//          2. union               S.join('union', ...)
//          3. cut                 S.join('cut', ...)        cube removed
//          4. common              S.join('common', ...)     only the overlap
//   row 1  5. round               S.join('round', ...)      union, filleted
//          6. blend               S.join('round', ...) with a bigger r: the
//                                 cube and sphere melt into each other
//          7. cutRound            S.join('cutRound', ...)   cut, filleted
//          8. commonRound         S.join('commonRound', ...)
//
// The negative cube is given the core material, so a cut face shows the core
// colour: that is how a plain negative differs from a cut join with o.inner.
// S.join needs held solids, made with { hold: true }: they are built but not
// drawn until the join draws the result.

const CONFIG = {
  seed: 5,
  palette: [
    0xf4f4f0, // 0 background
    0x102028, // 1 deep shadow
    0x1f3c46, // 2 dark teal
    0x35606b, // 3 teal
    0x5a8f96, // 4 light teal
    0x9cc4c2, // 5 pale teal
    0x4a2a12, // 6 dark clay
    0xa8551e, // 7 clay
    0xf0a030, // 8 light clay
    0x2c4a33, // 9 dark moss
    0x6fa65c // 10 moss
  ],
  materials: {
    shell: { r: [1, 2, 3, 4, 5] },
    core: { r: [6, 7, 8] }
  },
  camera: { target: [0, 1.3, 0], dist: 8.5, pitch: 0.12, yaw: 0.35 },
  detail: 8,
  dither: 0.25,
  radius: 4,

  sphere: { r: 0.55, res: 0.05 },
  cube: { at: [0.24, 0.24, 0.24], h: [0.4, 0.4, 0.4], rd: 0.05, res: 0.06 },
  joinR: 0.08,
  blendR: 0.24,
  grid: { columns: 4, dx: 1.45, dy: 1.3, top: 1.35 }
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

module.exports = ({ makeBuilder, makeSculpt, KIT: K }) => ({
  id: 'boolean-op',
  name: 'Boolean operations',
  seed: CONFIG.seed,
  build(seed) {
    const B = makeBuilder(seed, CONFIG.palette);
    const S = K.sculpt(makeSculpt(B));
    const M = CONFIG.materials;
    const C = CONFIG;

    // blend is a round join with a larger r, so the two shapes melt together.
    const ops = [
      { op: 'plain' },
      { op: 'union' },
      { op: 'cut' },
      { op: 'common' },
      { op: 'round' },
      { op: 'round', blend: true },
      { op: 'cutRound' },
      { op: 'commonRound' }
    ];
    ops.forEach(({ op, blend }, i) => {
      const col = i % C.grid.columns, row = Math.floor(i / C.grid.columns);
      const at = [(col - (C.grid.columns - 1) / 2) * C.grid.dx, C.grid.top - row * C.grid.dy, 0];
      const cubeAt = add(at, C.cube.at);

      if (op === 'plain') {
        // A plain negative: the cube is subtracted from everything before it.
        S.ball(at, C.sphere.r, M.shell, { res: C.sphere.res });
        S.box(cubeAt, C.cube.h, M.core, { rd: C.cube.rd, res: C.cube.res, neg: true });
        return;
      }

      const sphere = S.ball(at, C.sphere.r, M.shell, { hold: true, res: C.sphere.res });
      const cube = S.box(cubeAt, C.cube.h, M.core, { hold: true, rd: C.cube.rd, res: C.cube.res });
      // o.inner is a palette ramp (not a material): it paints the cut face.
      S.join(op, sphere, cube, { r: blend ? C.blendR : C.joinR, inner: M.core.r, res: C.cube.res });
    });

    S.bake();

    return B.finish({
      cam: C.camera,
      detail: C.detail,
      dither: C.dither,
      radius: C.radius
    });
  }
});
