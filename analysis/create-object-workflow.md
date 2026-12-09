# Creating an object and displaying it

This note traces the shortest complete path through Ink Studio: define an
object, bake it into a world, then display that world in one of the supported
renderers. It is based on the README and the guides under `docs/`.

Terminology used here:

- **Object** — an addressable piece of scene geometry. In the sculptor path it
  is a solid (ball, box, join result, mesh, stroke…). In the diorama/editor path
  it is a solid with an `id` or rig part. In the hierarchy path it is a node.
- **World** — the baked result returned by `builder.finish()`. It contains the
  splat buffer, palette, camera metadata and, optionally, animation.
- **Display** — turning that world into pixels with the CPU renderer, the CLI,
  or the WebGL browser renderer.

---

## 1. The object lifecycle at a glance

```
seed + palette
      │
      ▼
 makeBuilder ──► B
      │
      ▼
 makeSculpt(B) ──► S   (K.sculpt adds extended shapes)
      │
      ▼
 add solids (S.ball, S.box, S.join, S.mesh, S.stroke …)
      │
      ▼
 S.bake()         samples surfaces, lights them, writes splats
      │
      ▼
 B.finish(...)    freezes the world: data span, palette, camera, look
      │
      ▼
 world ──► render() / ink-studio CLI / createRenderer(canvas)
```

Two rules from the README drive most ordering bugs:

1. Install anything that must capture baked geometry (rigs, light capture,
   deformation tags) **before** baking the solids it should see.
2. Allocate anything that emits splats later (particle pools, cloth, hair)
   **before** `B.finish()`, because finishing fixes the world's data span.

Bake static scenery before adding moving objects when the scenery should not
contain holes or baked shadows from them.

---

## 2. Create an object in JavaScript

The minimal scene is a module exporting `{ id, name, seed, build(seed) }`.
`build` receives the toolkit and returns the finished world.

```js
module.exports = ({ makeBuilder, makeSculpt, KIT: K }) => ({
  id: 'one-object',
  name: 'One ball',
  seed: 7,
  build(seed) {
    const B = makeBuilder(seed);            // palette defaults if omitted
    const S = K.sculpt(makeSculpt(B));       // extended shape operations

    S.ball([0, 1, 0], 1, { r: [1, 2, 3, 4] }, { res: 0.15 });
    S.bake();

    return B.finish({
      cam: { target: [0, 1, 0], dist: 10, pitch: 0.2, yaw: 0.4 },
      detail: 14
    });
  }
});
```

### Step-by-step

1. **Pick a seed and palette.** `makeBuilder(seed, palette)` is deterministic.
   The same seed and inputs reproduce the same object. Material `r` values are
   indices into this palette, so the palette must contain every index used.
2. **Create the sculptor.** `makeSculpt(B)` gives the core operations
   (`ball`, `box`, `lathe`, `torus`, `tube`, `rock`, `ground`, vegetation).
   `K.sculpt(...)` adds joins, folds, warps, shells, extrusion, text and grid
   tools.
3. **Add a solid.** Primitives take `(position, size, material, options)`.
   `res` is the surface sampling spacing: smaller values produce more splats
   and cost more to bake and render. Options also include `tag` (ownership),
   `neg` (subtraction), `ghost` (draw without ordinary occlusion), `hold`
   (operand without emitting a separate visible solid) and `ax` (orientation).
4. **Combine solids if needed.** `S.join(kind, a, b, options)` accepts
   `union`, `cut`, `common`, `round`, `chamfer`, `stairs`, `columns`, `pipe`,
   `engrave`, `groove` and `tongue`. A typical carve:

   ```js
   const material = { r: [1, 2, 3, 4] };
   const held = { hold: true };
   const block = S.box([0, 1, 0], [1.2, 1, 0.45], material, held);
   const opening = S.tube([[0, 0.7, -1], [0, 0.7, 1]], 0.65, 0.65, material, held);
   S.join('cut', block, opening, { res: 0.12 });
   ```

5. **Give it a material.** A material is normally a palette ramp
   `{ r: [dark, …, light] }`. Special flags and callbacks can make it emissive
   (`em: true`), patterned (`mod: K.tex.…`) or a preset finish
   (`K.look.glass`, `K.look.fur`, `K.look.wax`, `K.look.jelly`, …).
6. **Bake.** `S.bake()` samples the solids' surfaces, applies lighting and
   writes the Gaussian splats into the builder. Everything visible must be
   baked before finishing.
7. **Finish the world.** `B.finish({ cam, detail, dither, radius, look, … })`
   fixes the data span and returns the world:
   - `data` — `Float32Array`, 16 floats per splat
   - `count`, `pal`, `seed`, rendering metadata
   - `anim` when a stage or driver is attached

   The 16-float layout is:
   `[x,y,z,density] [c00,c01,c02,packedRGB] [c11,c12,c22,kind] [phase,speed,range,extra]`.
   The `c` values encode the splat's covariance. Prefer toolkit systems over
   hand-editing rows so covariance, color and changed-row tracking stay valid.

### Adding behavior after the world exists

The world is static geometry until a stage drives it:

```js
const stage = K.stage(world);
stage.add(cloth);
```

Systems run in the order they were added. A stage normalizes its clock on the
first update and clamps each simulation step to 0.05 s. For reproducible
simulation, start at zero and step forward with fixed steps rather than
sampling arbitrary times.

```js
world.anim.update(0, 0);
for (let frame = 1; frame <= 120; frame++) {
  world.anim.update(1 / 60, frame / 60);
}
```

---

## 3. Create an object in a JSON diorama

JSON scenes describe materials by role; a style maps roles to a palette.
Built-in styles are `slate`, `moss` and `ember`.

```json
{
  "id": "json-example",
  "name": "Floating gem",
  "seed": 2,
  "style": "moss",
  "camera": { "target": [0, 1.5, 0], "dist": 12, "pitch": 0.2, "yaw": 0.4 },
  "solids": [
    { "kind": "ground", "mat": "earth", "rad": 4, "res": 0.2 },
    { "kind": "ball", "at": [0, 1.8, 0], "r": 0.7, "mat": "accent", "part": "gem", "res": 0.12 }
  ],
  "parts": { "gem": { "joint": [0, 1.8, 0] } },
  "motion": [
    { "do": "spin", "part": "gem", "axis": [0, 1, 0], "speed": 0.8 },
    { "do": "bob", "part": "gem", "amount": 0.2, "period": 3 }
  ],
  "tap": { "do": "sparks", "colours": "glow", "n": 12 }
}
```

Validate and build it programmatically:

```js
const { KIT: K } = require('@shapeshift-labs/ink-studio').load();
const spec = {
  id: 'small-scene', name: 'Stone', seed: 1, style: 'slate',
  camera: { target: [0, 1, 0], dist: 10, pitch: 0.2, yaw: 0.4 },
  solids: [{ kind: 'ball', at: [0, 1, 0], r: 1, mat: 'stone', res: 0.15 }]
};
const problems = K.diorama.check(spec);
if (problems.some(p => p.level === 'error')) throw new Error(K.diorama.report(problems));
const world = K.diorama.build(spec);
```

`K.diorama.scene(spec)` wraps a spec as a scene with a `build` method,
`K.diorama.kinds` lists the supported solid fields and `K.diorama.styles`
exposes style definitions. Mesh assets go in the second build argument:
`{ assets: { name: mesh } }`.

The JSON path is the same object model as the editor, so a scene authored
here can be opened, edited and saved by the headless scene editor.

---

## 4. Display the object

### 4.1 CPU render in Node (image export)

```js
const studio = require('@shapeshift-labs/ink-studio');
const { makeBuilder, makeSculpt, KIT: K } = studio.load();

const B = makeBuilder(7);
const S = K.sculpt(makeSculpt(B));
S.ball([0, 1, 0], 1, { r: [1, 2, 3, 4] }, { res: 0.15 });
S.bake();
const world = B.finish({ cam: { target: [0, 1, 0], dist: 10, pitch: 0.2, yaw: 0.4 }, detail: 14 });

const art = studio.render(world, { w: 320, h: 200, colored: true });
// art: { w, h, rgb, px }
```

`render(world, options)` accepts the same camera and time settings as the
WebGL path (`time`/`t`, `w`/`h`, camera overrides, look overrides, passes).
Request named diagnostic buffers with `passes`.

### 4.2 CLI (fastest way to see it)

From the checkout:

```sh
node cli/ink-studio.js render model.js --colored
node cli/ink-studio.js render model.js --t 1.5 --out preview.png
node cli/ink-studio.js turn  model.js --n 8
node cli/ink-studio.js stats model.js
node cli/ink-studio.js clip  model.js --from 0 --to 2 --fps 12
node cli/ink-studio.js validate examples/scene.json
node cli/ink-studio.js render examples/scene.json --style ember --t 1.5
```

`<scene>` can be a built-in scene ID, a JavaScript scene file, a JSON scene
file or a supported mesh file. Useful display controls include `--colored`
(palette-aware silhouette smoothing), `--raw` (bypass palette styling),
`--ortho`, `--px`, `--w/--h/--out`, `--tone`, `--edges off`, `--surface off`
and `--ink on|off|file.json`.

### 4.3 WebGL in the browser (interactive canvas)

```html
<canvas id="view" width="320" height="200" style="image-rendering: pixelated"></canvas>
<script src="./ink-studio.browser.js"></script>
<script type="module">
  import { createRenderer } from './ink-studio/webgl.mjs';

  const builder = makeBuilder(7);
  const sculpt = KIT.sculpt(makeSculpt(builder));
  sculpt.ball([0, 1, 0], 1, { r: [1, 2, 3, 4] }, { res: 0.15 });
  sculpt.bake();
  const world = builder.finish({
    cam: { target: [0, 1, 0], dist: 7, yaw: 0.4, pitch: 0.2 }
  });

  const renderer = createRenderer(document.querySelector('#view'), {
    toolkit: { KIT, PixelLook }
  });
  renderer.render(world, { width: 320, height: 200, time: 0 });
</script>
```

The canvas drawing buffer is the art resolution; enlarge it with CSS
(`image-rendering: pixelated`). The host owns the loop:

```js
function frame(now) {
  world.anim?.update(dt, time);
  renderer.render(world, { width, height, time, changedRows });
  requestAnimationFrame(frame);
}
```

Key frame options: `camera` (or flat `target/dist/yaw/pitch/fov/ortho`),
`changedRows` (edited 512-splat texture rows; `[]` when unchanged), `raw`,
`colored`, `renderGraph`, `composite`, `tone`, `dither`, `outline`, palette
overrides and feature toggles such as `water: false`. Call
`renderer.dispose()` when the canvas is removed, and recreate resources after
context restoration.

Use `studio.describeRenderFrame(world, frame)` in Node or
`renderer.describeFrame(world, frame)` in WebGL to inspect the resolved
camera, clock sample, palette mode and compatibility issues without drawing.

### 4.4 Display through a scene hierarchy (moving/hiding objects)

When an object needs a parent, socket or inherited visibility rather than a
flat baked placement, put it in a `K.sceneGraph` and bind native resources:

```js
const graph = K.sceneGraph.create({ nodes: {
  crane:   { transform: { position: [-2, 0, 0] }, sockets: { grip: { position: [1, 3, 0] } } },
  lantern: { parent: { node: 'crane', socket: 'grip' }, kind: 'geometry' },
  sigil:   { parent: 'lantern', kind: 'sprite' },
  bulb:    { parent: 'lantern', kind: 'light' }
}});

graph.setLocal('crane', { position: [-1, 0, 0] });
graph.setVisible('lantern', false);   // hides the branch; children keep their own intent

const binding = K.sceneGraph.attach(world, graph, {
  geometry: [{ node: 'lantern', part: 'lantern-body' }],
  sprites:  [{ node: 'sigil', first: 6, count: 6 }],
  lights:   [{ node: 'bulb', light: lamp, touch: () => lighting.touch() }]
});
```

Nodes accept `parent`, `transform`, `visible`, `sockets`, `kind` and `label`.
The graph validates parent references, sockets, cycles and singular
transforms, and supports up to 4096 nodes. `attach` captures each resource's
current world placement and applies relative node changes afterwards, so
already-placed geometry is not double-translated. Geometry bindings take a
rig `part`, raw `indices`, or a native `selector`. Call `binding.dispose()` to
restore captured poses, alpha, sprite vertices, light settings and sockets.

This is the "display object" path for editor-like behavior: the node is the
object's identity, and the binding decides what it displays (geometry,
sprite, light, inspection target, custom adapter).

---

## 5. Where "object identity" lives

Different layers name objects differently; keep that in mind when editing:

| Layer | Identity |
| --- | --- |
| Sculpt builder | `tag` option / rig part ownership |
| JSON diorama | solid `id`, `part`, optional `label` |
| Scene editor tree | part map key or solid `id`; unnamed operands use paths like `operand:gate/modifiers/vent/shape` |
| Scene graph | node ID (case sensitive, 1–128 chars) |
| Renderer | stable splat IDs, object/material selectors |

In the headless scene editor (`studio.createSceneEditor(source, options)` or
`KIT.authoring.sceneEditor.create`), `tree()` returns the hierarchy,
`pick(ray)` resolves a visible editable solid, and `select(keys, { mode })`
selects by tree key. Edits are transactional:

```js
editor.setTransform({ translation: [0, 1, 0], rotation: [0, 0.4, 0] }, keys);
editor.setMaterial('accent', keys);
editor.build();          // bake for preview or picking
editor.serialize();      // save the diorama JSON
```

The editor keeps an incremental bake cache, so camera-only edits can reuse
packed splats and geometry/material edits can reuse unaffected inputs.

---

## 6. Display options matrix

| Need | Use |
| --- | --- |
| One PNG from Node/CI | `studio.render(world, options)` or `ink-studio render` |
| Turntable / contact sheet | `ink-studio turn` / `sheet` |
| Animation preview | `ink-studio clip` (APNG) or a stage + WebGL loop |
| Interactive orbit/edit | `createRenderer(canvas, { toolkit })` |
| Repeated stationary props | `createSplatInstances(prototypes, placements)` |
| Parent/sockets/visibility | `K.sceneGraph` + `K.sceneGraph.attach` |
| Editor-style object selection | headless scene editor (`KIT.authoring.sceneEditor`) |
| Diagnostic passes | `ink-studio passes`, `export-layers`, or `render(..., { passes })` |

---

## 7. Troubleshooting / gotchas

- **Nothing renders or splats are missing:** solids were not baked before
  `finish()`, or `res` is too large for the object's size.
- **Material comes out wrong or black:** the material's palette indices do not
  exist in the builder palette.
- **Particles/cloth are invisible:** their pools were allocated after
  `B.finish()` fixed the data span.
- **Moving objects leave holes or baked shadows in scenery:** bake the static
  scenery first, then add the moving objects.
- **Rig/deformation misses geometry:** install the hook before baking that
  geometry.
- **WebGL differs from CLI:** compare with the same backend and inputs; CPU and
  GPU precision/coverage can differ. Use `--compatibility-report` or
  `describeFrame` to see known differences.
- **Palette looks clipped in WebGL:** the WebGL resolve supports slots 0–63;
  oversized palettes warn and use their first 64 swatches (use `raw: true` to
  draw baked colors directly).
- **Hierarchy edit double-moves something:** `attach` captures the resource's
  current placement; do not also write the same transform from another system
  once the binding owns it.

---

## 8. Minimal recipes

### Render one object from Node

```js
const studio = require('@shapeshift-labs/ink-studio');
const { makeBuilder, makeSculpt, KIT: K } = studio.load();
const B = makeBuilder(3);
const S = K.sculpt(makeSculpt(B));
S.ball([0, 1, 0], 0.8, { r: [5, 6, 7], em: true }, { res: 0.12 });
S.bake();
const world = B.finish({ cam: { target: [0, 1, 0], dist: 8, pitch: 0.2, yaw: 0.4 }, detail: 14 });
const art = studio.render(world, { w: 320, h: 200 });
console.log(art.w, art.h, art.rgb.length); // w, h and the raw RGB pixel buffer
```

`render()` returns `{ w, h, rgb, px }`: `rgb` is the pixel data and `px` is the
pixel scale used. It does not return an encoded PNG. To write an image file,
use the CLI (`ink-studio render … --out preview.png`) or encode `rgb` with the
project's PNG writer (`cli/png.js` in this checkout).

### Add a second object and carve it

```js
const stone = { r: [1, 2, 3, 4] };
S.box([0, 1, 0], [1, 1, 1], stone, { res: 0.12 });
S.ball([0, 1, 0.8], 0.7, stone, { res: 0.1, neg: true }); // subtract from earlier solids
S.bake();
```

Negative solids subtract from the accumulated field, so order matters: add
the positive shape first.
