# Recreating the Moebius Desert world in Ink Studio

Goal: rebuild `others/splat-shader-demo/src/splats/worlds/moebiusDesert.js`
(the "Moebius Monolith Ruin") as a native Ink Studio scene in
`project/moebius-desert/`, using this project's sculpt primitives
(`S.ball`, `S.box`, `S.lathe`, `S.tube`, `S.terrain`, ...) instead of the
demo's `SplatBuilder` random-scatter calls.

Status: implemented in `project/moebius-desert/` (scene + viewer + serve.js,
port 5557). Animation from the upstream demo was intentionally not ported
(static scene, no `fl`/dust/floaters). Verified: stats **73,625 splats** at
1x (~2.5 s build), front and three-quarter stills in `out/`, viewer loads
clean in Chromium and the 2x button rebuilds to 274,849 splats in ~4.3 s.

Sources read for this plan:

- `others/splat-shader-demo/src/splats/worlds/moebiusDesert.js` - the world
- `others/splat-shader-demo/src/splats/splatBuilder.js` - the primitives being replaced
- `project/creature-1/creature-1.js` - scene pattern to copy (CONFIG, palette,
  materials, `splatDetail`, light, camera, finish)
- `project/boolean-op/boolean-op.js` - minimal scene + `S.join` usage
- `src/sculpt.js` - `ball`/`box`/`lathe`/`tube`/`torus`/`ground`/`terrain`
- `src/kit/k3-shapes.js` - `extrude`, `regular`, `warp`, `fold`, `join`
- `analysis/modelling-primitives.md` - full primitive reference

---

## 1. The two models, side by side

The demo world is **points pushed by hand**:

```
SplatBuilder(capacity, rng, lightDir, skyTint, bounceTint)
  .addBox / .addCylinder / .addBlob / .addArch / .addTerrain / .addFloaters / .push
  .build()  ->  { positions, scales, quaternions, colors, opacities,
                  groupIds, animKinds, animPhases, count }
```

Every splat's position, anisotropic scale, orientation, colour (from
`shade()`), group and animation kind is computed in the builder, and the
renderer just draws the cloud.

An Ink Studio scene is **a signed-distance field that is baked**:

```
const B = makeBuilder(seed, palette);
const S = KIT.sculpt(makeSculpt(B));
S.box(...); S.lathe(...); ...   // describe solids, not points
S.bake();                        // sample surfaces, pull onto field, colour by ramp
return B.finish({ cam, detail, dither, radius, outline });  // -> world
```

Consequences that shape the whole port:

- **Geometry is analytic, sampling is the toolkit's.** You state sizes in
  world units; point density comes from each solid's `res`, not from a count
  or a `density` option.
- **Colour is a palette ramp per material**, shaded by the sculptor's light,
  AO and shadows. There is no per-splat RGB. Continuous colour gradients
  (the dune ripple mix) become `rf(x, y, z)` ramp selection.
- **Animation kinds and shader groups do not exist.** `animKind` has no
  equivalent except material `fl` (flutter/sway flags on dabs). `groupId`
  was shader-side grouping; the nearest Ink concepts are `o.tag` (ownership)
  and `o.g`/`o.k` (smooth-blend groups), which are different things.
- **The world is deterministic by seed plus lattice sampling**, so the result
  will be close in silhouette and colour but never bit-identical to the
  demo's random cloud. That is expected; verify by screenshot (section 8).

---

## 2. Primitive mapping table

`SplatBuilder` (demo) -> Ink Studio (`S`, after `KIT.sculpt(makeSculpt(B))`):

| Demo call | Ink equivalent | Key differences |
| --- | --- | --- |
| `addBox(cx, cy, cz, w, h, d, rgb, { rotY, density, splatR, emissive })` | `S.box([cx,cy,cz], [w/2,h/2,d/2], mat, { rd, ax: yawAx(rotY), res })` | Box takes **half-sizes**. `rotY` becomes a frame `o.ax` (see `yawAx` below). `density`/`splatR` become `res`. |
| `addCylinder(cx, baseY, cz, rBot, rTop, height, rgb, { capTop })` | `S.lathe([cx,baseY,cz], height, [rBot, rTop], mat, { res })` | `lathe`'s centre is the **base centre**, profile `t=0` at the base, `t=1` at the top. Both end caps are sampled, so `capTop` needs no extra work. |
| `addBlob(cx, cy, cz, rx, ry, rz, count, rgb, { shell, emissive })` | `S.ball([cx,cy,cz], [rx,ry,rz], mat, { res })` | An ellipsoid. The demo fills a shell 0.82..1.0 of the volume; Ink samples the surface only, which is what you see anyway. |
| `addArch(cx, cy, cz, R, tubeW, tubeD, a0, a1, count, rgb, { rotY })` | `S.extrude(annulusLoop, [cx,cy,cz], tubeD, mat, { rd, res })` for a rectangular section, or `S.tube(arcPoints, r, r, mat, { res })` for a round one | The demo scatters in a **rectangular** tube (radial `tubeW`, depth `tubeD`), so `extrude` of a half-annulus outline is the closer match. A full circle (the portal halo) is easier as a closed `S.tube` loop. |
| `addTerrain(x0, x1, z0, z1, count, heightFn, colorFn, { splatR })` | `S.terrain(mat, { h: heightFn, x0, x1, z0, z1, res })` | Sampling is a regular world lattice, not random; density comes from `res`. The colour function becomes material `rf(x, y, z)` ramp picks (section 5.2). Height functions that return `null` to skip a point become `o.keep(x, z)` (not needed here - `duneH` never returns null). |
| `push(...)` in hand-written loops (golden ring, banners, dust) | `S.tube` along generated points (ring), segmented thin boxes (banners), ghost `S.ball`s (dust, optional) | There is no "push one splat" API; each loop becomes a small solid or a set of them. |
| `addFloaters(centers, count, palette, radius)` | **Omit** (recommended) | Floaters deliberately simulate raw-3DGS reconstruction artifacts. A sculpt bake has no such artifacts to tame. If parity is wanted, scatter tiny `{ ghost: true }` balls; see section 5.6. |
| `shade(rgb, nx, ny, nz, ao, emissive)` with `lightDir`, `skyTint`, `bounceTint` | `S.sun`, `S.amb`, `S.sky`, `S.aoR`/`S.aoK`, plus ramp choice | Ink has scalar ambient/sky, not tinted vectors. Emissive becomes material `{ em: true, v }`. |
| `createRng(seed)` (Mulberry32) | Copy the `random(seed)` helper from `creature-1.js` (same algorithm) or rely on lattice sampling and need no RNG at all | Only the optional dust scatter needs randomness. |
| `hexToRgb(0x...)`, `mixRgb(a, b, t)` | Hex values go straight into the palette; mixes become intermediate palette entries | Palette index 0 is the background; ramps run dark -> light. |
| `camera: { pos, target }`, `skyTop`/`skyBottom` | `CONFIG.camera = { target, dist, pitch, yaw }`; `palette[0]` for the sky | Ink has one background colour, no sky gradient (section 9). |

### The `yawAx` helper

The demo rotates boxes with
`wx = cx + lx*cos + lz*sin; wz = cz - lx*sin + lz*cos`, i.e. local +X maps to
world `[cos, 0, -sin]` and local +Z to `[sin, 0, cos]`. Ink frames (`o.ax`)
are exactly those three world-space axis vectors:

```js
const yawAx = a => [
  [Math.cos(a), 0, -Math.sin(a)],
  [0, 1, 0],
  [Math.sin(a), 0, Math.cos(a)]
];
```

Use it for the two rotated mesas and for banner strips.

---

## 3. Target layout

```
project/moebius-desert/
  moebius-desert.js          the scene (draft in section 7)
  viewer.html                copy of creature-1's viewer, 3 strings changed
  script/
    serve.js                 copy of creature-1's, port + URL changed
  out/                       stills and comparisons go here
```

- `viewer.html`: copy `project/creature-1/viewer.html`, change the title, the
  status text, and `fetch('creature-1.js')` -> `fetch('moebius-desert.js')`.
  Keep the splat-detail buttons only if the scene implements `splatDetail`
  (the draft does, section 6).
- `script/serve.js`: copy `project/creature-1/script/serve.js`, change the
  default port (5555 creature-1, 5556 boolean-op -> use **5557**) and the
  logged URL. The server is otherwise project-agnostic.
- `script/render.js`: optional. The CLI commands in section 8 are enough.

---

## 4. Palette and materials

The demo names nine RGB colours. Ink needs a palette (index 0 = background)
and one ramp per material, dark -> light. Intermediate entries below are the
demo's own mixes (e.g. the sand gradient between `sandWarm` and `sandLight`,
`mesaOchre` lightened toward `skyLavender`).

Sky in the demo is a gradient `skyTop [0.49,0.67,0.78]` (`#7daac7`) ->
`skyBottom [0.95,0.83,0.68]` (`#f2d4ad`). Ink has a single background colour;
pick the warm horizon end and accept the loss (section 9).

| Index | Hex | Role |
| --- | --- | --- |
| 0 | `0xecd9b4` | background (horizon blend) |
| 1 | `0x8a5a3c` | sand, deepest shade |
| 2 | `0xb97a4e` | sand shade |
| 3 | `0xd99266` | `sandWarm` |
| 4 | `0xdd9f71` | sand mid (mix 0.25) |
| 5 | `0xe1ab7d` | sand light-mid (mix 0.5) |
| 6 | `0xe4b888` | sand light (mix 0.75) |
| 7 | `0xe8c493` | `sandLight` |
| 8 | `0xf4ecd8` | stone highlight |
| 9 | `0xe8dcc4` | `stoneCream` |
| 10 | `0xd8c9a8` | stone mid |
| 11 | `0xb3a284` | stone shade |
| 12 | `0x8f4630` | mesa shade |
| 13 | `0xc96b4b` | `mesaOchre` |
| 14 | `0xe08a63` | mesa light |
| 15 | `0xd9a08e` | far mesa (`mesaOchre` mixed 0.28 toward `skyLavender`) |
| 16 | `0x146b6e` | teal shade |
| 17 | `0x2ca6a4` | `tealGlyph` |
| 18 | `0x63d6d2` | teal highlight |
| 19 | `0x171826` | obsidian shade |
| 20 | `0x2b2d42` | `obsidian` |
| 21 | `0x4a4d68` | obsidian light |
| 22 | `0xa83a2c` | coral shade |
| 23 | `0xe25845` | `bannerCoral` |
| 24 | `0xf08a72` | coral light |
| 25 | `0xd9a84e` | gold shade |
| 26 | `0xffd27d` | `sunGold` |
| 27 | `0xffe9b0` | gold highlight |
| 28 | `0x937fae` | lavender shade |
| 29 | `0xc4b0d9` | `skyLavender` |
| 30 | `0xdccbea` | lavender light |

Materials (ramps dark -> light):

```js
sand:    { r: [1, 2, 3, 5, 7], rf: sandRampAt }            // see 5.2
stone:   { r: [11, 10, 9, 8] }
mesa:    { r: [12, 13, 14] }
mesaFar: { r: [12, 15] }
tealGlow:{ r: [16, 17, 18], em: true, v: 0.55 }
obsidian:{ r: [19, 20, 21] }
coral:   { r: [22, 23, 24], fl: { k: 11, ph: 0.4, sp: 1.6, rg: 0.05 } }
goldGlow:{ r: [25, 26, 27], em: true, v: 0.6 }
moonGold:{ r: [25, 26, 27], em: true, v: 0.65 }
moonLav: { r: [28, 29, 30], em: true, v: 0.45 }
dust:    { r: [26], em: true, v: 0.5 }                      // optional, 5.6
```

Emissive values come from the demo's `emissive` options (teal inlay 0.45,
portal halo 0.72, moons 0.65/0.45, crystal ring shading 0.4). In Ink,
`em` materials shade flat at `v`, so keep `v` a little below the demo value
and let the ramp's light end carry the glow.

---

## 5. Element-by-element recreation

Original call order is kept so the draft in section 7 reads as a translation.

### 5.1 Dunes: `addTerrain` -> `S.terrain`

Copy `duneH` verbatim (including the flat plateau under the altar, `r < 5.2`):

```js
const duneH = (x, z) => {
  const r = Math.hypot(x, z);
  const plateau = r < 5.2 ? Math.max(0, 1 - r / 5.2) * 0.45 : 0;
  return Math.sin(x * 0.22 + z * 0.14) * 0.95 +
    Math.cos(z * 0.28 - x * 0.1) * 0.65 +
    Math.sin(x * 0.7 + z * 0.5) * 0.18 + plateau - 0.6;
};
```

The demo scatters 15,500 random points over 36x36. Ink samples a lattice:
at `res = 0.35` the same area gives roughly 36*36 / (0.35*0.30) ~ 12,300
points, which is the right ballpark. Use `S.terrain`, not `S.ground`,
because the demo area is a rectangle and neighbours must meet the mesas
without a ragged disc edge; `S.ground` with `rad: 18` is the fallback if a
softer horizon is preferred.

Colour: the demo mixes `sandWarm -> sandLight` by
`clamp01(0.35 + y*0.25 + ripple*0.25)` where
`ripple = 0.5 + 0.5*sin(x*1.6 + z*0.7)`. Ink picks a ramp per point via
`rf(x, y, z)` (world coordinates on terrain):

```js
const sandRampAt = (x, y, z) => {
  const ripple = 0.5 + 0.5 * Math.sin(x * 1.6 + z * 0.7);
  const t = clamp01(0.35 + y * 0.25 + ripple * 0.25);
  return t < 0.33 ? M.sandWarm.r : t < 0.66 ? M.sandMid.r : M.sandLight.r;
};
```

where `sandWarm`/`sandMid`/`sandLight` are plain ramps over indices
2-3, 4-6, 7. (Define them as separate materials and have `sand.rf` return
their `.r`.)

### 5.2 Altar dais and pylons: `addBox` -> `S.box`

Half-sizes are the full sizes halved. The demo boxes are sharp; Ink `rd`
rounds edges, so use a small `rd` (0.03-0.05) to keep the pixel-art edge
without literally sharp corners:

| Part | Demo (centre, w x h x d) | Ink `S.box` (centre, half-sizes) |
| --- | --- | --- |
| Dais 1 | `[0,0.1,0]`, 7.6 x 0.65 x 7.6 | `[0,0.1,0]`, `[3.8,0.325,3.8]`, stone |
| Dais 2 | `[0,0.62,0]`, 5.4 x 0.5 x 5.4 | `[0,0.62,0]`, `[2.7,0.25,2.7]`, sandLight ramp |
| Dais 3 | `[0,1.05,0]`, 3.6 x 0.42 x 3.6 | `[0,1.05,0]`, `[1.8,0.21,1.8]`, stone |
| Pylon L/R | `[±2.45,4.1,0]`, 1.35 x 6.4 x 1.5 | `[±2.45,4.1,0]`, `[0.675,3.2,0.75]`, mesa |
| Teal inlay | `[±2.45,4.2,0.76]`, 0.32 x 4.6 x 0.12 | `[±2.45,4.2,0.76]`, `[0.16,2.3,0.06]`, tealGlow |

Note the inlay sits proud of the pylon's front face (`z = 0.75`, inlay centre
`0.76` with half-depth `0.06` -> protrudes 0.07). Keep that; a flush inlay
would z-fight in the field and disappear into the pylon's ramp.

Suggested `res`: dais 0.12, pylons 0.10, inlays 0.06.

### 5.3 Great arch: `addArch` -> `S.extrude` (rectangular section)

Demo: centre `[0,6.6,0]`, radius 2.55, radial width 1.2 (inner 1.95, outer
3.15), depth 1.45, angles 0..PI. As an extruded half-annulus outline:

```js
const archLoop = (rIn, rOut, segs = 24) => {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    pts.push([Math.cos(a) * rOut, Math.sin(a) * rOut]);
  }
  for (let i = segs; i >= 0; i--) {
    const a = (i / segs) * Math.PI;
    pts.push([Math.cos(a) * rIn, Math.sin(a) * rIn]);
  }
  return [pts];
};
S.extrude(archLoop(1.95, 3.15), [0, 6.6, 0], 1.45, M.stone, { rd: 0.05, res: detailRes(0.09) });
```

The outline's x/y are the arch plane, extrusion is along +Z (the default
frame), centred on `c`. `rd` rounds the four long edges.

Cheaper alternative for a first pass: `S.tube` along semicircle points with
radius ~0.62 (average of the two section half-widths). It reads slightly
rounder than the demo but needs no outline code. Either way, plain field
union with the pylons is fine; if the junction looks pinched, rebuild both
as held solids and `S.join('round', arch, pylons, { r: 0.18 })`.

### 5.4 Portal halo, crystal, golden ring

- **Halo**: full circle, centre `[0,6.5,0]`, radius 1.85, tube 0.25. Use a
  closed `S.tube` loop (24 points, first point repeated at the end so the
  caps meet), radius 0.125, `tealGlow`, `res` 0.05. `S.torus` turned with
  `o.ax = [[1,0,0],[0,0,1],[0,-1,0]]` also works but the frame is easy to
  get wrong; the tube loop is foolproof.
- **Crystal**: the demo's `addBlob` ellipsoid `[0.72,1.25,0.72]` at
  `[0,4.3,0]`. Plain version: `S.ball([0,4.3,0], [0.72,1.25,0.72], obsidian)`.
  Faceted version (closer to the "octahedron" comment):
  `S.regular('d8', [0,4.3,0], 0.55, obsidian, { hold: true })` warped with
  `{ stretch: [0.8, 1.35, 0.8], c: [0,4.3,0] }`. Face distance 0.55 puts the
  octahedron vertices at ~0.95 on x/z and ~1.28 on y after stretch - close
  to the blob. `d8` needs no `rotY`; add one via `o.ax` if the flat top
  should turn.
- **Golden ring**: closed `S.tube` loop, radius 1.7 in the xz plane with the
  demo's `y = 4.3 + sin(2a)*0.32` wobble, tube radius 0.09, `goldGlow`,
  `res` 0.05. Generate 28 points and repeat the first.

`animKind` 5 (crystal bob) and 4 (ring orbit) have no static-bake equivalent;
give the crystal material a small `fl: { k: 14, ph: 0, sp: 1.2, rg: 0.05 }`
if sway is wanted, otherwise leave the scene still.

### 5.5 Pillars: `addCylinder` -> `S.lathe`

```js
for (const [px, pz, ph] of C.pillars) {
  S.lathe([px, duneH(px, pz) - 0.3, pz], ph, [0.48, 0.42], M.stone, { res: detailRes(0.08) });
}
```

`lathe` samples both end caps (see the sampler in `src/sculpt.js`), so the
demo's `capTop: true` is already covered. The `-0.3` sink is kept so the
feet bury into the dunes exactly as in the demo.

### 5.6 Banners, dust, floaters (the `push` loops)

**Banners** are a slanted sheet: `x` from `bx+0.5` spanning 2.2, `y` falling
2.4 plus a `0.35*u` slant, `z` waving as `sin(u*4.5)*0.25`. There is no sheet
primitive, so build five vertical strips, each a thin box following the wave
tangent:

```js
for (const [bx, by, bz] of C.bannerAnchors) {
  for (let i = 0; i < 5; i++) {
    const u = (i + 0.5) / 5;
    const yaw = Math.atan2(-Math.cos(u * 4.5) * 1.125, 2.2);
    S.box(
      [bx + 0.5 + u * 2.2, by - 1.2 - u * 0.35, bz + Math.sin(u * 4.5) * 0.25],
      [0.23, 1.2, 0.03], M.coral, { ax: yawAx(yaw), res: detailRes(0.07) });
  }
}
```

The coral material carries the flutter flag (`fl`, section 4) in place of
`animKind: 2`. One warped box (`S.warp` with a custom `map`) is the polished
version; strips are the honest v1.

**Dust motes** (600 points) and **floaters** (1,400 points): omit in v1.
They are atmosphere/artifact dressing, and 600 extra baked balls just to
place specks is poor value.

- Dust, if wanted: ~120 tiny `S.ball(p, 0.06, dust, { ghost: true,
  res: detailRes(0.1) })` at `random(seed)` positions in the same box
  (x/z ±8, y 0.8..8.8). `ghost` draws without casting shadow or joining the
  field. Copy `random()` from `creature-1.js` - it is the same Mulberry32
  as the demo's `createRng`, so the sequence even matches.
- Floaters: skip permanently; note the difference in the scene header.

### 5.7 Mesas and moons

- Mesas: `S.box` with `ax: yawAx(0.35)` / `yawAx(-0.4)` and half-sizes
  `[3.1,2.9,2.4]` / `[3.6,3.4,2.6]`, materials `mesa` / `mesaFar`, `res` 0.22.
- Moons: `S.ball([-6.5,11.2,-16.5], [2.1,2.1,1.4], moonGold, { res: 0.3 })`
  and `S.ball([4.5,12.8,-17.5], [1.15,1.15,0.9], moonLav, { res: 0.25 })`.
  Emissive materials keep them bright against the horizon.

---

## 6. Cross-cutting settings

**Light.** The demo shades with `lightDir [0.68,0.62,0.38]`, sky tint
`[0.76,0.88,1.0]`, bounce `[1.0,0.68,0.45]` and per-primitive AO factors
(0.74-1.0). Ink equivalents, set at the top of `build()` (creature-1 pattern,
`project/creature-1/creature-1.js` lines 273-274):

```js
const sunLength = Math.hypot(...C.light);
S.sun = C.light.map(v => v / sunLength);   // C.light = [0.68, 0.62, 0.38]
S.amb = 0.16;                              // demo base term 0.28, scaled
S.sky = 0.30;
```

The tinted sky/bounce vectors have no equivalent (scalar `S.sky`/`S.amb`
only); the warm/cool split will come out flatter. Per-part AO fakes in the
demo (boxes darker at the bottom) are unnecessary - Ink computes real AO
from the field (`S.aoR`, `S.aoK`).

**Camera.** Demo: `pos [0.8,3.6,12.2]`, `target [0,3.4,0]` - distance ~12.2,
looking almost straight along -Z, a touch above the target. Ink:

```js
camera: { target: [0, 3.4, 0], dist: 16, pitch: 0.02, yaw: 0.05 }
```

check the yaw sign on the first screenshot and flip if the view is mirrored.
Distance 16 (not 12.2) because the mesas at z=-13 and moons at y~12 stretch
the frame; tune after the first render.

**Finish.** `ligne-claire` -> an Ink outline plus dither:

```js
return B.finish({
  cam: C.camera,
  detail: Math.round(C.detail * splatScale),   // 6 at 1x
  dither: 0.25,
  radius: 20,
  outline: { c: 1, edge: 0.04 }                // c = palette index of the ink
});
```

`radius` needs to cover the 36-wide terrain (half-diagonal ~25); 20 with
the camera looking at the centre is a reasonable start - verify nothing
clips at the horizon.

**Splat detail.** Copy creature-1's pattern verbatim (clamped 0.25..8,
`detailRes()` dividing every `res`). One warning specific to this scene:
the terrain is huge, so 4x turns `res 0.35` into `0.0875` and the sand alone
becomes ~165k splats. Offer only 1x/2x in the viewer buttons for this scene,
or scale the terrain less aggressively. Default remains 1 (current config).

**Groups.** Demo `groupId`s (0.16 dunes ... 0.98 moons) were shader bands.
Drop them, except: if the arch/extrude junction needs melting, build arch
and pylons held and `S.join('round', ...)` them (see 5.3).

**Emitters/audio.** The three `emitters` (portal hum, banner wind, crystal
chime) have no Ink equivalent in a still scene. Preserve them as metadata in
CONFIG (or pass them through `B.finish({...})`, which assigns meta keys onto
the world) so the data is not lost, but nothing will sound.

---

## 7. Draft scene (complete skeleton)

Drop-in starting point for `project/moebius-desert/moebius-desert.js`.
Every number is from the demo; only the calls changed.

```js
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
// API notes: palette index 0 is the background. rf receives WORLD coordinates
// on terrain/ground and LOCAL coordinates on balls/boxes/lathes/tori.
// Splat detail: build(seed, { splatDetail }) divides every res by the factor
// (default CONFIG.splatDetail = 1 leaves the res values below unchanged).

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
  camera: { target: [0, 3.4, 0], dist: 16, pitch: 0.02, yaw: 0.05 },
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
  ],
  dust: { count: 0, res: 0.1 } // 0 = omitted in v1, see 5.6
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

// Same Mulberry32 as creature-1's random() and the demo's createRng().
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
    const rnd = random(C.seed);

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
      coral: { r: [22, 23, 24], fl: { k: 11, ph: 0.4, sp: 1.6, rg: 0.05 } },
      goldGlow: { r: [25, 26, 27], em: true, v: 0.55 },
      moonGold: { r: [25, 26, 27], em: true, v: 0.65 },
      moonLav: { r: [28, 29, 30], em: true, v: 0.45 },
      dust: { r: [26], em: true, v: 0.5 }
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

    // Levitating crystal (faceted octahedron, stretched) + orbiting golden ring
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

    // Dust motes (optional, off by default)
    for (let i = 0; i < C.dust.count; i++)
      S.ball([(rnd() - 0.5) * 16, 0.8 + rnd() * 8, (rnd() - 0.5) * 16], 0.06, M.dust, { ghost: true, res: detailRes(C.dust.res) });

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
```

Notes on the draft:

- `bannerAnchors` in CONFIG stores y as "height above the dune at the
  anchor"; the build recomputes `by = duneH(bx, bz) + offset`, matching the
  demo's `duneH(-5.8,-2.5) + 4.1` etc.
- The crystal is held, then drawn by `S.warp` (warp adds the solid). If the
  faceted look fights the soft Ink shading, fall back to
  `S.ball(at, [0.72, 1.25, 0.72], M.obsidian, ...)`.
- `mesaFar` ramp `[12, 15]` approximates the demo's 0.28 lavender mix.

---

## 8. Build and verify steps

From the repository root, in order:

```powershell
# 1. stats: should build clean, roughly 40-90k splats at 1x
node cli/ink-studio.js stats project/moebius-desert/moebius-desert.js

# 2. front still (matches the demo's hero view)
node cli/ink-studio.js render project/moebius-desert/moebius-desert.js --colored `
  --ortho on --px 2 --w 1280 --h 720 --zoom 0.85 --target 0,3.4,0 `
  --out project/moebius-desert/out/front.png

# 3. three-quarter still
node cli/ink-studio.js render project/moebius-desert/moebius-desert.js --colored `
  --ortho on --px 2 --w 960 --h 720 --zoom 0.85 --target 0,3.4,0 --yaw 0.6 --pitch 0.25 `
  --out project/moebius-desert/out/three-quarter.png

# 4. live viewer (serve.js on port 5557) + hemuli screenshot check:
#    ok, no page/GPU errors, not blank; then orbit to the back and compare
#    the halo/arch alignment with the demo.
```

Acceptance checks against the demo hero view (`camera.pos [0.8,3.6,12.2]`):

1. Twin pylons flank a portal whose arch springs from ~y6.6; teal halo is a
   full circle inside it; crystal hangs at its centre ~[0,4.3,0] with the
   gold ring around it.
2. Three-step dais reads in front; dunes flatten under the altar (plateau).
3. Six ruined pillars, two coral banners hanging from the tall ones.
4. Two moons above the horizon line at back-left/back-right; mesas sit at
   the back corners, rotated in opposite senses.
5. Overall warm horizon (palette 0) with the outline doing ligne-claire work.

Tuning rule (same as creature-1): change CONFIG numbers first, parts second.

---

## 9. Known differences (accepted, documented)

- **Sky gradient lost.** Palette 0 is one colour (`#ecd9b4` horizon). The
  demo's `#7daac7 -> #f2d4ad` gradient cannot be expressed by the sculpt
  finish; the moons and mesas carry the depth instead.
- **Continuous per-splat colour becomes ramp bands.** The dune mix and the
  demo's `shade()` jitter quantise to palette ramps. The ripple texture
  survives via `rf`, at band granularity.
- **No floaters, fewer dust motes.** Deliberate artifact simulation is
  dropped; dust is opt-in via `CONFIG.dust.count`.
- **Animation is not ported** (by request at implementation time). No `fl`
  flutter, no orbiting/bobbing; the viewer shows a static model (camera
  moves, model does not), same as the creature-1 viewer.
- **Splat character differs.** Demo splats are random anisotropic Gaussians
  sized per primitive (`splatR`); Ink splats are lattice/Fibonacci samples
  sized by `res` and global `S.fat`. Silhouette matches; close-up grain will
  not, and the demo's crisp ligne-claire shader is approximated by Ink's
  outline + dither rather than reproduced.
- **Audio emitters are metadata only** (section 6).
- **Arch section**: extruded annulus matches the demo's rectangular tube;
  its sampled caps/edges will differ slightly from random scatter.

---

## 10. Effort/risk notes

- The terrain is the perf risk: 36x36 at `res 0.35` is ~12k splats, at 2x
  detail ~49k, at 4x ~196k. Keep viewer buttons at 1x/2x (section 6).
- `br = 1e9` on terrain/ground means `S.modelBounds` / model export will
  refuse this scene (infinite solids). Fine for render/viewer use; if a
  `.json` world cache is wanted later, see `analysis/model-caching.md`.
- The `yawAx` sign convention was derived from the demo's rotation code and
  Ink's `local()` frame handling. If the mesas rotate the wrong way in the
  first still, flip the sign of `yaw` in CONFIG - do not rewrite the helper.
- `S.regular('d8')` + `S.warp(stretch)` is the least-tested part of the
  draft (warp re-maps the material's surface state). The plain ellipsoid
  `S.ball` fallback is one line if the crystal looks wrong.
