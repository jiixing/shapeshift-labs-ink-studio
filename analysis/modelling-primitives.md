# Modelling primitives and operations

A reference for what this toolkit can build with, and how the pieces combine.
It is about the **sculpt** side of Ink Studio: solids described by signed
distance fields (SDFs) that are sampled into splats.

Sources this was read from:

- `src/sculpt.js` - the core toolkit (`makeSculpt`)
- `src/kit/k3-shapes.js` - joins, folds, warps, shells, outlines, placing
- `src/kit/kl-vox.js` - block-typed models
- `src/kit/kt-nodes.js`, `kv-form.js`, `kb-mesh.js`, `kpx-pixel.js`,
  `p59-sculptural-fields.js` - extra shape operations a kit adds to `S`
- `docs/reference/api-kit-sculpt.md` - the generated member index

Everything here is reachable from a scene module:

```js
module.exports = ({ makeBuilder, makeSculpt, KIT }) => ({
  id: 'my-scene', name: 'My scene', seed: 1,
  build(seed) {
    const B = makeBuilder(seed, palette);
    const S = KIT.sculpt(makeSculpt(B));   // core + every kit's additions
    // ... add solids with S.*, combine them ...
    S.bake();                              // turn the field into splats
    return B.finish({ cam, detail, dither, radius }); // -> world
  }
});
```

Coordinates are y-up. A "solid" is the object returned by every primitive:
`{ bc, br, sd(x,y,z), sample(res, f), mat, res, ... }` - a bounding centre and
radius, a distance function, and a sampler that proposes surface points.

---

## 1. The mental model

A scene is a list of solids. They are evaluated as one distance field:

1. Every solid added normally (`pos`) is unioned into the field.
2. Solids in the same group (`S.grp(k)` or the `k` option) are **smooth-unioned**
   over distance `k`, so they melt into each other.
3. After the positive field is known, each negative solid (`{ neg: true }`) is
   subtracted: the field becomes `max(d, -negDistance)` for each one. The order
   you add positives and negatives in does not matter; all negatives apply to
   all positives.
4. `S.bake()` scatters points over each solid's surface, pulls them onto the
   combined field, and colours them from their material. Negative solids are
   not drawn themselves - they only remove material.

That is why a cube can be cut out of a sphere simply by adding the sphere, then
the cube with `neg: true`.

---

## 2. Core primitives (`src/sculpt.js`)

All take a material `mat` and an options object `o` (see section 7).

| Call | What it is | Options |
| --- | --- | --- |
| `S.ball(c, r, mat, o)` | Sphere, or an axis-aligned **ellipsoid** when `r` is `[rx, ry, rz]` | `o.ax` turns it; returns `.analytic = { kind: 'ellipsoid', ... }` |
| `S.box(c, h, mat, o)` | Box centred at `c` with half-sizes `h` | `o.rd` rounds the edges and corners; `o.ax` turns it |
| `S.lathe(c, h, rf, mat, o)` | Turned solid: `c` is the base centre, `h` the height, `rf` the radius | `rf` is a number, `[bottom, top]`, or `t => radius` for `t` in `0..1`; `o.ax` picks the axis (`o.ax[1]`, default up); `o.maxRadius` helps bound a function profile |
| `S.torus(c, R, r, mat, o)` | Ring lying flat in the xz plane | `R` major radius, `r` tube radius, `o.ax` turns it |
| `S.tube(pts, r0, r1, mat, o)` | Limb/branch through a polyline | Radius ramps `r0 -> r1`, or pass a function as `r0`; each point gets `.along(x,y,z)` (0 at the first point, 1 at the last) as an attribute |
| `S.ground(mat, o)` | The ground plane, drawn as a ragged disc | `o.y`, `o.h(x,z)` height function, `o.rad`, `o.cx`/`o.cz`, `o.edge`, `o.zs` (squash front-back), `o.keep(x,z)` |
| `S.terrain(mat, o)` | A rectangular piece of a larger heightfield; pieces share a world lattice so they meet seamlessly | `o.h(x,z)` required, `o.x0/x1/z0/z1`, `o.keep(x,z)` |
| `S.solid(c, br, sd0, sm0, mat, o)` | Your own primitive: centred at `c`, inside a ball of radius `br`, `sd0(x,y,z)` the distance in its own space, `sm0(res, f)` calls `f` with points on the surface | `o.reach` how far samples may be pulled; this is the extension point for custom shapes |
| `S.vox(spec, o)` | A model typed as a stack of letter pictures (voxel-like), baked as one soft solid | `o.at`, `o.yaw`, `o.ax`, `o.anchor: 'base' \| 'centre'`, `o.cell`, `o.round`, plus any solid option |

`S.vox` example, from the header of `kl-vox.js`:

```js
const BOOK = {
  cell: 0.06,
  key: { c: [2, 3, 4], p: [10, 11], g: { r: [8, 9], gloss: { c: 9 } } },
  layers: [
    ['cccc', 'cccc', 'cccc'],        // one layer, rows back-to-front
    [['cppp', 'cppp', 'cppp'], 3],   // the same plan, 3 layers
    'cccc/cgcc/cccc'
  ]
};
S.vox(BOOK, { at: [0, 1, 0], anchor: 'base' });
```

Every letter is a material, so one part of the model can glow, shine or grow
fur independently. `VOX.parse(model)` returns `{ nx, ny, nz, grid, keys }`.

### Frames

`S.AX` and `S.AZ` are ready-made orthonormal frames for `o.ax` - one whose long
axis runs along X, one along Z.

---

## 3. Shape constructors added by kits

These all register on `S` when the kit loads.

### From `k3-shapes.js`

| Call | What it is |
| --- | --- |
| `S.poly(c, planes, mat, o)` | A convex solid from flat faces. `planes` is `[{ n, d }]`: points inside satisfy `n . p <= d`. `o.rd` rounds edges, `o.ax` turns it. Returns `.faces`. |
| `S.regular(kind, c, r, mat, o)` | Platonic solid: `'d4' 'd6' 'd8' 'd12' 'd20'`. `r` is the middle-to-face distance, `o.ax` turns it. Returns the solid with `.faces = [{ c, n, u, v, r }]`. |
| `S.extrude(loops, c, depth, mat, o)` | A flat outline pushed to a depth, centred on `c`. `o.ax = [U, V, W]` gives the outline's x, y and push direction; `o.rd` rounds the edges. |
| `S.revolve(loops, c, mat, o)` | An outline turned about the y axis through `c` (outline x = distance from the axis, y = height). `S.revolve.mesh(...)` also returns a procedural mesh. |
| `S.puff(loops, c, height, mat, o)` | A flat outline blown up like a cushion or balloon letter: thickest in the middle, closing at the edge. `o.width`, `o.ax`, `o.back` (0 flat-backed .. 1 same both sides). |
| `S.stroke(spec, mat, o)` / `S.fill(spec, mat, o)` | Drawing-shaped solids (a stroke or a filled region) from the drawing kit. |

Outlines for `extrude`/`revolve`/`puff` come from `K.poly2`:

```js
K.poly2.ngon(n, r, rot)
K.poly2.star(n, r0, r1, rot)
K.poly2.gear(n, r, tooth)
K.poly2.rect(w, h)
K.poly2.svg(pathString, size)      // SVG path, scaled so its larger side is `size`
K.poly2.with(outer, hole)          // a hole loop inside an outer loop
```

### From other kits

| Call | Source | What it is |
| --- | --- | --- |
| `S.convex(c, planes, mat, o)` | `kv-form` | Like `S.poly`, but samples every face to its corners, so long thin faces (crystal sides) have no bare stretches. |
| `S.mesh(mesh, mat, o)` | `kb-mesh` | Someone else's triangle mesh as a solid: fitted, turned into an SDF on a grid, then joined, carved, shadowed and baked like anything else. |
| `S.implicitForm(source, mat, o)` | `p59-sculptural-fields` | A bounded implicit form sampled straight into the sculptor. |
| `S.strokes(shape, c, depth, mat, o)` | `kt-nodes` | Lettering/runes/line drawings pushed to a depth. `shape = { strokes, width }`; `o.ax`, `o.rd`, `o.taper`. |
| `S.engrave(shape, o)` | `kt-nodes` | A drawing cut into a curved surface (`o.on`, `o.at`, `o.n`, `o.up`, `o.depth`, `o.mat`); `o.raise` makes it raised instead. |
| `S.displace(p, field, amp, o)` | `kt-nodes` | A held solid pushed out where a field is over `o.mid` and in where under. |
| `S.smooth(p0, o)` | `kt-nodes` | Smooth a held solid's field. |
| `S.canopy(o)`, `S.facet(o)`, `S.pine(o)`, `S.window(o)`, `S.door(o)`, `S.trim(pts,o)`, `S.barrel(o)`, `S.crate(o)`, `S.lip(pts,o)` | `kpx-pixel` | Pixel-art pieces: tree crowns, faceted rocks, pines, windows/doors, roof trim, barrels, crates, grass edges. |

---

## 4. Boolean operations

There are two levels.

### 4.1 Implicit union and subtraction (always on)

- **Union** is the default: add two solids and they overlap as one surface.
- **Smooth union**: give them the same group and a blend radius,
  `S.grp(k)` or `o.k`, and the field smooth-min's them over distance `k`.
- **Subtraction**: `{ neg: true }` on any solid. It removes from everything
  added before *or after* it, because negatives are applied to the finished
  positive field.
- **Ghost**: `{ ghost: true }` draws a solid but keeps it out of the field - it
  casts no shadow and hides nothing.

```js
S.ball([0, 1, 0], 0.8, shell);
S.box([0.3, 1.2, 0.2], [0.35, 0.35, 0.35], core, { neg: true }); // cube cut out
```

### 4.2 `S.join(kind, a, b, o)` (from `k3-shapes`)

The explicit CSG path. `a` and `b` are solids made with `{ hold: true }` (they are
built but not drawn on their own), or lists of them. Use `S.takeSolids(build)` to
capture a multi-piece recipe as operands.

```js
const sphere = S.ball(at, 0.55, shell, { hold: true });
const cube = S.box(cubeAt, [0.4, 0.4, 0.4], core, { hold: true, rd: 0.05 });
S.join('cut', sphere, cube, { r: 0.08, inner: coreRamp });
```

Options:

| Option | Meaning |
| --- | --- |
| `o.r` | Join radius, default `0.2`. Used by round/chamfer/stairs/columns/pipe/engrave/groove/tongue. |
| `o.n` | Step or column count for `stairs`/`columns`/`groove`/`tongue`, default `3`. |
| `o.mat` | Material of the result. By default the left operand's material, with the right one's ramp where the right surface is nearer. |
| `o.inner` | On cut-style joins, a **ramp** (palette-index array, not a material object) painted on the freshly cut face. |
| `o.preserveRamps` | Keep each operand's own `rf` instead of flattening to `r`. |
| `o.mask` | Clip candidate points to the side of the operation that can produce a surface (faster, avoids stray cap points). |
| `o.res`, `o.hold`, ... | Any solid option; `hold: true` lets a join be an operand of another join. |

The kinds (`K.sdf.JOIN`):

| Kind | Formula (a, b distances; r radius; n count) | Result |
| --- | --- | --- |
| `union` | `min(a, b)` | Plain union |
| `cut` | `max(a, -b)` | b removed from a |
| `common` | `max(a, b)` | Intersection |
| `round` | smooth-min(a, b, r) | Filleted union |
| `cutRound` | smooth subtraction(a, -b, r) | Filleted cut |
| `commonRound` | smooth intersection(a, b, r) | Filleted intersection |
| `chamfer` | bevel union | Union with a chamfer instead of a fillet |
| `cutChamfer` | bevel subtraction | |
| `commonChamfer` | bevel intersection | |
| `stairs` | stepped union over n steps | Terraced transition |
| `cutStairs` | stepped subtraction | |
| `commonStairs` | stepped intersection | |
| `columns` | columned union over n columns | Fluted transition |
| `cutColumns` | columned subtraction | |
| `pipe` | `hypot(a, b) - r` | A pipe/tube around the intersection curve of the two surfaces |
| `engrave` | `max(a, (a + r - |b|) * SQRT1_2)` | A groove following b's surface, cut into a |
| `groove` | `max(a, min(a + r, n - |b|))` | A groove of width n along b's surface |
| `tongue` | `min(a, max(a - r, |b| - n))` | A tongue standing out along b's surface |

A blended union that visibly melts a cube and a sphere is just `round` with a
larger `r`:

```js
S.join('round', sphere, cube, { r: 0.24 }); // blend
```

---

## 5. Spatial operations

### 5.1 Folding and repetition - `S.fold(p0, spec, o)`

One held solid repeated around an axis, mirrored, or on a lattice.

| `spec` | Meaning |
| --- | --- |
| `{ polar: n, axis: 'y', c }` | Copy n times around an axis through `c` |
| `{ mirror: 'x', c }` | Original plus its mirror across `c` on that axis |
| `{ repeat: [dx, dy, dz], count: [i, j, k] }` | A lattice of copies |

### 5.2 Warping space - `S.warp(p0, spec, o)`

A held solid seen through bent space; the material is re-mapped with it.

| `spec` | Meaning |
| --- | --- |
| `{ twist: radiansPerUnit, axis: 'y', wide }` | Twist around an axis |
| `{ bend: radiansPerUnit, thick }` | Bend (a bar curls up) |
| `{ taper: [scaleAtY0, scaleAtY1], y0, y1 }` | Taper along y |
| `{ stretch: [sx, sy, sz], c }` | Non-uniform scale |
| `{ map: { fwd, inv, lip, pad } }` | Your own forward/inverse map, with a sampling bound |

### 5.3 Shells, growth and surface noise (all take a held solid)

| Call | Meaning |
| --- | --- |
| `S.shell(p0, t, o)` | Hollow skin of thickness `t`; cut it open with a join to see inside |
| `S.swell(p0, r, o)` / `S.inflate` | Solid grown by `r` all round (negative shrinks) |
| `S.rough(p0, fn, amp, o)` | Surface pushed in and out by `fn(x,y,z)`, at most `amp` either way: ripples, scales, wear |
| `S.bubbles(p0, o)` | Bubble-wrap surface: rows of domes. `o.cell`, `o.h`, `o.fill`, `o.flat: 'x'|'y'|'z'` |

### 5.4 Masking and clipping

| Hook | Meaning |
| --- | --- |
| `S.mask(x, y, z)` | Scales sunlight (and can stand in for a crown's own shadow) |
| `S.clip(x, y, z)` | Rejects samples and shading outside a region |
| `S.pre(x, y, z)` | Rejects sample points before they are baked |
| `o.keep(x, z)` | Per-primitive filter on `ground`/`terrain` |

These are plain properties: assign a function before `S.bake()`.

---

## 6. Placing, stamping and finishing

| Call | What it does |
| --- | --- |
| `S.template(build, o)` | Sculpt a recipe once and capture its samples. Returns `{ samples, sdf, proxySdf, bc, br, foot }`. |
| `S.place(tpl, at, o)` | Put a copy at `at`: `o.yaw`, `o.scale`, `o.up`/`o.lean`, `o.sway { amp, sp }`, `o.R`, `o.phase`, `o.born`, `o.objectId`/`o.tag`/`o.target`. `o.solid: false` draws and lights the copy without adding it to the field. |
| `S.on(solid, o)` | The point of a solid's surface the eye sees: `{ p, n, ax, hit }`. `o.view`, `o.at` (`[right, up]` in fractions of size), `o.dir`, `o.lift`. |
| `S.seen(p, o)` | Is point `p` visible from the eye with everything made so far in the way? |
| `S.stud(solid, o, r, mat, opts)` | A ball set into the surface there (eye, button, rivet); warns if the eye cannot see it. |
| `S.cover(mat, o)` | Lay a coat over what is baked so far: snow, moss, dust, sand. `o.up`, `o.thick`, `o.lumpy`, `o.edge`, `o.where(x,y,z,ny)`, `o.from`. |
| `S.rock(c, r, mat, o)` | An ellipsoid ball with bump noise - a rock. |
| `S.fig(x, y, z, h, mat, o)` | A cloaked figure: `o.w`, `o.head`, `o.hood`, `o.hat`, `o.horns`, `o.staff`, `o.arm`, `o.face`. |
| `S.crown(clusters, mat, count, o)` | Leaf clusters as flat shards, each lit by its lobe; also adds invisible shade balls. |
| `S.tree(x, y, z, o)` | Trunk, roots, limbs and leaf clusters; returns `{ top, tips, clusters, leaves }`. |
| `S.attr(name, fn)` | Register a custom per-sample attribute for materials to read. |
| `S.transformSolids(space, build, track)` | Build solids under a coordinate transform (`point`, `inverse`, `direction`, `scale`), remapping bounds, materials and attribute spaces. |

---

## 7. Solid options

Passed as the last argument of every primitive and operation.

| Option | Meaning |
| --- | --- |
| `o.res` | Sampling spacing for this solid. Smaller = more splats (count grows roughly with 1/res²). Default `S.res` (0.09). |
| `o.k` | Smooth-union radius with the solids around it. |
| `o.g` | Group id; solids in one group blend with group `k`. `S.grp(k)` makes one. |
| `o.ax` | Orthonormal frame `[U, V, W]` for the solid's own axes. |
| `o.neg` | Subtract from the field instead of adding. |
| `o.hold` | Build but do not draw: an operand for `S.join`, `S.warp`, `S.fold`, ... |
| `o.ghost` | Draw, but keep out of the union/shadows. |
| `o.whole` | Treat as one whole object (affects SDF retention). |
| `o.bump` | `[amplitude, frequency]` surface noise.
| `o.bumpPhase` | Shift the noise. |
| `o.born` | Appearance time: seconds, or `(x,y,z,along) => seconds`. |
| `o.tag`, `o.objectId`, `o.surfaceId`, `o.target` | Grouping/ownership metadata for renders and material targets. |
| `o.model` | Mark a solid for separate model export (needs an analytic primitive). |
| `o.paintLayer`, `o.paintOverlay` | Treat as a paint layer/overlay. |
| `o.reach` | How far samples may be pulled onto the surface. |
| `o.lowerBound` | A function giving a conservative lower bound on the field, to skip far work. |

---

## 8. Materials and ramps (brief)

A material is a plain object, e.g. `{ r: [1, 2, 3], rf: (x,y,z) => ramp, s: [...], g: [...], em: true, v: 1 }`.

| Key | Meaning |
| --- | --- |
| `r` | The ramp: palette indices, darkest to lightest. |
| `rf(x,y,z)` | A function returning a ramp (or `null`) at that point - banding by height, along a limb, and so on. |
| `s` / `g` | Specular / glow ramps. |
| `em`, `v` | Emissive material and its value. |
| `skip`, `glass`, `a` | Not drawn, glass, opacity. |
| `along`, `y`, `curv`, `cav`, `hollow`, `up` | Attribute-driven shading used inside `rf` or rules. |

Ramps index the scene palette; palette index 0 is the background, so a ramp
normally starts at 1. `S.pick(ramp, t)` picks a ramp entry by a 0..1 value.

---

## 9. Field queries and scene utilities

| Call | Meaning |
| --- | --- |
| `S.sdf(x, y, z)` | The combined field at a point. |
| `S.shadowSdf(x, y, z)` / `S.sdf.forShadow` | The field as shadows see it. |
| `S.proxySdf()` | A cheaper field for proxies. |
| `S.surfaceAt(x, y, z, provenance)` | `{ distance, material, tag }` at a point. |
| `S.renderSurface(x, y, z)` | `{ body, owner }` - which solid owns the surface. |
| `S.psd(p, x, y, z)` | A held solid's own distance with its bump applied. |
| `S.heightAt(x, z, y0, depth)` | First surface below `(x, y0, z)`. |
| `S.open(x, y, z, o)` | How open to the sky a point is, 0..1 (where snow lies, rain falls). |
| `S.solidCount()` | Number of positive + negative solids. |
| `S.modelBounds(padding)` / `S.modelSource()` | Bounds and detached field for model export. |
| `S.geometryBounds()` | Tight bounds of finite solids. |
| `S.merge` | Dedupe distance as a share of spacing (0 = off) for overlapping samples. |
| `S.freeze()` | Build the grid and drop the solids (memory). |
| `S.takeSolids(build)` | Run `build()` and return the solids it added, removing them again. |

---

## 10. Bake lifecycle

```js
S.bake();            // sample and shade every positive solid and ghost
S.cover(snowMat);    // optionally lay coats on the baked dabs
return B.finish({ cam, detail, dither, radius, warnings });
```

`S.bake()` also:

- sorts and grids the solids for fast field lookup,
- resolves focus bands (`S.focus`), adaptive sampling and stippling,
- keeps negatives in `negAll` after baking, so openings stay open for
  `S.sdf` and for anything walking the scene,
- lays all `S.place()` instances,
- clears the merge cache.

`S.merge`, `S.focus`, `S.adaptiveSampling`, `S.keepRenderSdf`,
`S.keepReferenceSdf`, `S.stipple` and the lighting fields (`S.sun`, `S.amb`,
`S.sky`, `S.sunK`, `S.aoR`, `S.aoK`, `S.lights`) are set on `S` before baking.

---

## 11. Worked examples

### Cube cut out of a sphere (plain negative)

```js
S.ball([0, 1, 0], 0.7, shell);
S.box([0.25, 1.25, 0.25], [0.35, 0.35, 0.35], core, { rd: 0.04, neg: true });
```

### Same cut as a join (fillet between the two surfaces)

```js
const sphere = S.ball([0, 1, 0], 0.7, shell, { hold: true });
const cube = S.box([0.25, 1.25, 0.25], [0.35, 0.35, 0.35], core, { hold: true, rd: 0.04 });
S.join('cutRound', sphere, cube, { r: 0.06, inner: coreRamp });
```

### Blended union

```js
const a = S.ball([0, 1, 0], 0.55, shell, { hold: true });
const b = S.box([0.3, 1.3, 0.2], [0.4, 0.4, 0.4], core, { hold: true, rd: 0.05 });
S.join('round', a, b, { r: 0.24 }); // a big radius melts them together
```

### Radial repetition of one petal

```js
const petal = S.lathe([0, 1, 0], 0.5, [0.05, 0.18], mat, { hold: true });
S.fold(petal, { polar: 6, axis: 'y', c: [0, 1, 0] }, { res: 0.05 });
```

### Extruded star

```js
S.extrude(K.poly2.star(5, 0.5, 0.24), [0, 1.5, 0], 0.2, mat, { rd: 0.03 });
```

---

## 12. Practical notes

- **Order is irrelevant for negatives, not for groups.** All `neg` solids apply
  to the whole positive field. Blending, however, happens within a group as
  solids are accumulated.
- **Held solids are not drawn.** A `{ hold: true }` solid that is never used in
  a join/warp/fold disappears. Conversely, passing an already-drawn solid to
  `S.join` samples it twice.
- **`o.inner` is a ramp, not a material.** Pass `M.core.r`, not `M.core`.
- **Resolution is the main cost knob.** Halving `res` roughly quadruples the
  splat count on a surface. `S.focus` lets you spend that only near what the
  eye looks at.
- **The ground is infinite.** `S.ground` has `br = 1e9`; model export requires
  finite solids, so keep the ground out of the exported model
  (`S.modelBounds` throws otherwise).
- **One material per solid, many materials per `vox` model.** A `vox` letter
  can carry its own material, so a small typed model can mix glow, gloss and
  fur without separate solids.
- **Custom primitives are the escape hatch.** `S.solid(c, br, sd0, sm0, mat, o)`
  is enough to add any new shape; `S.vox` and `S.mesh` are the two built-in
  examples of that route.
