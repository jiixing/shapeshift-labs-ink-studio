# Rigging and animation guide

How to rig a model in Ink Studio so it can be posed and animated, with the
examples that demonstrate each path. Written from the docs and kit sources:

- `examples/puppet.js` - the minimal working rig (verified below)
- `src/kit/ki-deform.js` - `K.deform.*` maps, `K.deform.skin`, `K.puppet`
- `src/kit/kh-animate.js` - pose data, clips, keys, easing (`K.anim`)
- `src/kit/kj-acts.js` - ready-made action clips (`K.acts`)
- `docs/character-rigs.md`, `docs/character-motion.md` - headless JSON rig pipeline
- `docs/pose-blocking.md`, `docs/animation-timeline.md` - pose shelf, timelines

---

## 1. Two rigging paths

| | A. In-scene puppet (`K.puppet`) | B. Headless character rig (JSON + CLI) |
| --- | --- | --- |
| Where it lives | In the scene module, on the baked world | Standalone JSON files driven by `ink-studio character-rig / character-motion` |
| Model | Sculpt splats with named/tags parts | Any rest asset: mesh, splats JSON, or depth proxy |
| Skeleton | Named parts in a hierarchy, each skinned into slices/cells ("bones" on the GPU) | Assembled joint skeleton from `torso`/`arm`/`leg` templates or your own, with per-joint limits (`fixed`/`hinge`/`ball`) |
| Posing | A `pose(t, dt, puppet)` callback writes pose channels every frame; constraints (`look`, `reach`, `pin`, ...) applied after | IK solve against position/direction targets (`character-rig solve`), or sampled motion clips (`character-motion sample`) |
| Animation | Clips (`K.acts`, `K.anim.clip`), pose shelf/blocking, timelines; renderer time drives it (`--t` on the CLI) | Clip catalogs with layers, contacts, retargeting between rigs |
| Best for | Rigging a sculpt scene (creature, character, prop) for realtime viewing or frame renders | Reusable rigs, planted contacts via whole-body IK, retargeting one motion across rigs, crowd bake |

Path A is the everyday answer for "rig my model". Path B is the production
version with a solver and asset binding. Most of this guide covers A;
section 7 covers B.

---

## 2. Path A concepts

### 2.1 Rest pose, tags, parts, pivots

You model the character **once, in its rest pose**, and tag each solid with
the part it belongs to. Tags are captured before/around the bake:

```js
const tags = K.deform.tags(S);            // live view over tagged solids
S.ball([0, 1, 0], [0.55, 1, 0.55], mat, { tag: 'body', res: 0.12 });
S.ball([0, 2.25, 0], 0.4, mat2, { tag: 'head', res: 0.1 });
S.bake();
```

After `B.finish(...)`, `K.puppet(world, def)` turns those splat groups into
rig parts:

```js
const puppet = K.puppet(W, {
  react: true,                  // false/absent: taps do nothing
  parts: {
    body: { ids: tags.body, pivot: [0, 0, 0], slices: 6 },
    head: { ids: tags.head, pivot: [0, 2, 0], parent: 'body' }
  },
  pose                            // (t, dt, puppet) => { ... }
});
```

Part fields (`def.parts[name]`):

| Field | Meaning |
| --- | --- |
| `ids` | Splat ids of the part (from `tags.<name>` or `tags.of('ear-l','ear-r')`) |
| `pivot` | Rest-space point the part rotates/moves about - put it **at the joint**, not the part centre |
| `parent` | Parent part name; children ride the parent's transform |
| `axis` | Axis the part's slices/cells are cut along |
| `slices: n` | Cut into `n` bones along the axis (bendable body/limb). Neighbours share splats near borders |
| `grid: [nx,ny,nz]` | Cut into a cell lattice instead of slices |
| `pieces` | Loose pieces: each splat follows its nearest piece centre, shares none (burst debris, petals) |

`tags.of('a','b')` merges several tags into one part when a part is modelled
from multiple solids.

### 2.2 Pose channels

A pose is plain data: `pose[part][channel]`. Channels starting with `scale`,
plus `stretch`, **multiply** and rest at 1; everything else **adds** and
rests at 0:

`pos`, `rot` (degrees), `bend`, `waist`, `taper`, `twist`, `inflate`, `fold`,
`open`, `turn`, `arc`, `show`, `scale*`, `stretch`, and any custom name your
own callback interprets. (`src/kit/kh-animate.js` header.)

### 2.3 The per-frame callback order

Each frame, in this order:

1. **Set the pose** - write `puppet.pose[part] = {...}`, sample clips into it.
2. **Add deform maps** - `puppet.deform(part, map)` for squash/bend/noodle...
3. **Apply constraints** - in this order:
   - `pup.look(part, target, o)` - turn a part to face a point (`o.forward`, `o.limit` degrees, `o.w`)
   - `pup.reach(upper, lower, tip, target, o)` - two-bone limb: put `tip` on `target` (`o.pole`, `o.w`) -> returns miss distance
   - `pup.pin(part, point, target, w)` - move a part so a rest point of it sits on a target
   - `pup.distance(part, target, d, o)` - keep within/beyond/at a distance (`o.mode`, `o.w`)
   - `pup.onPath(part, path, d, o)` - ride a `K.anim.path` (`o.orient`, `o.forward`, `o.w`)
4. `pup.point(part, p)` reads where a rest point ended up (for chaining targets).

The bones are uploaded to the GPU, so a deformer costs a few KB per frame
regardless of splat count.

---

## 3. Step-by-step: rig a sculpt model (Path A)

Based on `examples/puppet.js` (55 lines, the canonical demo):

### Step 1 - Model in rest pose, tagged

Build the character normally with `S.*`, but give every articulating piece
a `tag`. Untouched scenery needs no tag. Keep the rest pose neutral
(T-pose-like): pivots and slices are measured from it.

### Step 2 - Bake and finish

`S.bake()` then `const W = B.finish({...})`. (In the example, ground is
baked first so the puppet's export path can skip it, but for a plain rig
just bake everything once.)

### Step 3 - Grab the ids and declare parts

`tags.body`, `tags.head`, ... give the splat ids per tag. Declare the
hierarchy with a pivot at each joint. Use `slices` only on parts that must
bend smoothly (spine, limbs, tail); rigid parts (head, prop) need none.

### Step 4 - Write the pose callback

```js
const clip = K.acts.clip('victory', { part: 'body', unit: 0.01 });
function pose(t, dt, puppet) {
  clip.sample(t % 2, puppet.pose);              // ready-made action clip
  puppet.look('head', [3, 2, 2], { limit: 45 });// head follows a point, max 45 deg
}
const puppet = K.puppet(W, { react: true, parts: { /* ... */ }, pose });
```

`K.acts.clip(kind, o)` kinds: `attack hurt defeat victory dodge windup
heart-hurt heart-recover press denied`. `unit` is world units per pixel
(the clips are authored on a 512px figure).

Or drive channels by hand with keys:

```js
function pose(t, dt, puppet) {
  const bounce = K.anim.keys(
    [{ t: 0, v: 0 }, { t: 0.5, v: -0.15, ease: 'out-bounce' }, { t: 1, v: 0 }], t);
  puppet.pose.body.pos = [0, bounce, 0];
  puppet.pose.armR.rot = [0, 0, K.anim.param([0, -120], t % 2)];
}
```

`K.anim.keys(keys, t, fallback)` and `K.anim.param(value, t)` do the
interpolation; easings include `smooth`, `step`, `in/out-sine`, `in/out-cubic`,
`in/out-quart`, `back`, `elastic`, `bounce`. `K.anim.clip(def)` is the
multi-track version: `tracks: { 'part.channel': keys }`, `.sample(t, pose)`.

### Step 5 - Constraints for aimed/planted motion

```js
function pose(t, dt, puppet) {
  puppet.pose.armU = { rot: [0, 0, -20] };                       // seed
  const miss = puppet.reach('armU', 'armL', 'hand', target, { pole: [0, -1, 0] });
  puppet.pin('foot', [0, 0, 0], plantPoint, 1);                  // keep foot planted
  puppet.onPath('prop', path, dist, { orient: true });           // ride a curve
}
```

`pose-blocking` (story poses + breakdowns) and the pose shelf wrap this
nicely: save named poses, lay them on a timeline, sample `blocking.held`
(stepped) or `blocking.clip` (interpolated) into `puppet.pose` - see
`docs/pose-blocking.md` and `examples/pose-blocking.js`.

### Step 6 - Play and render it

The renderer drives `pose` with scene time. Headless:

```sh
node cli/ink-studio.js render examples/puppet.js --colored --t 0.5 --w 480 --h 480 --out a.png
node cli/ink-studio.js render examples/puppet.js --colored --t 1.2 --w 480 --h 480 --out b.png
```

(Verified: the two frames differ - the puppet is posed by the clip and the
head tracks `[3,2,2]` within its 45-degree limit.) In a browser viewer,
pass advancing `time` to `renderer.render(world, { time })` as usual.

### Step 7 (optional) - Exact deform instead of bones

For one-off or CPU-exact deformation, skip the puppet and use deform maps
directly on rest splats:

```js
const rest = K.deform.rest(W, tags.body);
K.deform.apply(W, tags.body, rest, K.deform.body({ base: [0,0,0], height: 2, stretch: 1.2 }));
```

Maps: `body` (squash/stretch/waist/bend), `squash`, `noodle` (along a curve,
keyed handles with lag/spring via `noodleAt`), `fold` (sheet crease),
`lattice` (cage handles), `morph` (inflate/taper/arc/twist), `smear`,
`burst`, `emote`, `foliage`, `boil`, `field(fn)`, `chain(...)`.
`K.deform.skin(W, ids, { slices | grid | pieces })` is the same bone-cutting
the puppet does, for a single part without a hierarchy.

---

## 4. Examples in this repo

Yes - several, from minimal to production:

| Example | Path | Shows |
| --- | --- | --- |
| Minimal puppet | `examples/puppet.js` | Tagged body+head, `slices: 6` spine, victory clip, `look` constraint, `react: true`, rigged glTF export via `K.model.fromPuppet` |
| Pose blocking | `examples/pose-blocking.js`, `docs/pose-blocking.md` | Pose shelf (save/apply/mirror poses), story poses + breakdowns, `pose-review` silhouette sheets |
| Animation timeline | `examples/animation-timeline.js`, `docs/animation-timeline.md` | `K.anim.timeline` shot with stages (block/spline/polish), planted foot, handoff, FX, cape take; CLI `animation-timeline` with state file |
| Headless rig demo | `examples/cinder-surveyor-rig.cjs` | Mirrored arms/legs on a torso, IK solve, boots planted while reaching/aiming, bind+preview (Path B) |
| Headless motion demo | `examples/cinder-surveyor-motion.cjs` | Layered clips, contacts, retarget to a longer-limbed rig, key-pose round-trip (Path B) |
| Contacts on a puppet | `examples/authored-contacts.js`, `examples/scene-contacts.js` | Contact specs carried through pose solving |
| Clips/machines | `examples/clip-sequence.js`, `examples/motion-fx.js`, `examples/motion-review.js` | Clip sequences, FX envelopes, review corrections on a puppet |

Run the minimal one first; it is the template for rigging your own model.

---

## 5. Path B: headless JSON rigs (CLI)

For reusable skeletons independent of any scene file. The pipeline is
assemble -> solve -> bind -> preview (commands from `docs/character-rigs.md`):

```sh
ink-studio character-rig templates                 # list built-ins
ink-studio character-rig assemble rig-plan.json --out rig.json
ink-studio character-rig solve rig.json targets.json --out pose.json --require-solved
ink-studio character-rig inspect rig.json --pose pose.json
ink-studio character-rig bind rig.json bind-plan.json --out binding.json
ink-studio character-rig preview rig.json binding.json pose.json --view view.json --out preview
```

1. **Assemble.** A plan lists components (`torso`, `arm`, `leg` templates,
   or your own with a `joints` list: `id`, rest `at`, optional `parent`,
   `limit`). Attach with `attach` + `offset`, `scale`, `mirror: "x"`.
   Joint limits: `fixed`, `hinge` (axis + `angle:[min,max]` degrees), `ball`
   (three `angles` intervals, intrinsic X,Y,Z). Child bone lengths come
   from assembled positions; zero must be inside every interval.
2. **Solve (IK).** A request has up to 16 targets: position (`joint`, `at`,
   optional `offset` marker, `weight`, `tolerance`) and/or direction
   (`direction: { local, at }`, tolerance in degrees). The solver works all
   targets together, optionally moving the root within `root` bounds.
   Conflicts produce a best-effort pose with unmet targets flagged;
   `--require-solved` exits 2 after writing the diagnostic pose.
3. **Bind once.** Carriers: `mesh`, `splats` (`ink-studio/character-splats`
   JSON), or `proxy`. Weights: rigid (`joint`), automatic (`weights:"auto"`,
   tune `influences`/`falloff`), explicit per-point records, or retained
   mesh weights (`"native"`). Limit: meshes/proxies 4 influences/point,
   splats use 2-bone deformation. The binding records rig revision + asset
   hashes and is reused across poses.
4. **Preview.** Poses the rest assets from the same matrices, writes PNG,
   posed geometry and a receipt.

### Motion catalogs on top

`docs/character-motion.md`: register clips (`curves` keys on root/joints,
or `mix` layers with `override`/`add`, masks, weights, trims, speed),
plant `contacts` windows (the solver keeps soles/palms planted through the
layers), then:

```sh
ink-studio character-motion catalog rig.json motion.json
ink-studio character-motion sample rig.json motion.json signal --at 0.82 --out pose.json --require-solved
ink-studio character-motion retarget rig.json motion.json signal other-rig.json retarget.json --out baked.json --report transfer.json --require-solved
```

Retargeting maps joints by name (or an explicit `{source,target}` list),
scales root travel/contacts by `scale`, and bakes solved keys at `fps`.

---

## 6. Practical notes

- **Pivot placement is the rig.** `pivot` at the part centre makes limbs
  swing around their middles. Put it at the anatomical joint (shoulder,
  hip, neck base) in rest coordinates.
- **Rest pose first, always.** Slices, tags and pivots are measured at
  rest. A vertex/splat belongs to exactly the parts you tagged it with;
  overlapping solids bake into the field and their splats sort by tag, so
  tag deliberately (un-tagged splats simply never move).
- **Slices cost bones, not splats.** `slices: 6` on a spine is cheap on the
  GPU; use slices/grid only where smooth bending is needed. Loose `pieces`
  gives rigid chunks with no sharing (debris).
- **Constraint order matters**: pose channels first, then deform maps, then
  `look`/`reach`/`pin`/`distance`/`onPath`. Seed a limb pose before
  `reach`, or the solver starts from straight.
- **Channels rest at 0 or 1** depending on kind (section 2.2). Setting
  `stretch: 0` would collapse a part; neutral is 1.
- **Deterministic seeking**: clips are functions of `t` (plus explicit state
  objects), so `--t` stills, previews and playback all evaluate the same
  pose. Avoid accumulating state in `pose` unless you also handle seeks.
- **Splat slots**: render passes (part-motion etc.) assume splat slots keep
  their meaning between samples - don't rebuild the world between frames
  of one shot; pose the same baked world.
- **JSON cache caution**: `K.puppet` is a runtime object attached to the
  live world. A world saved via `script/cache.js` (see
  `analysis/model-caching.md`) stores baked splats; whether a puppet bound
  before/after decode survives your pipeline is worth testing explicitly
  before relying on it - the verified path is rigging the in-process build.
- **Limits are real**: Path B solves within declared joint limits and
  reports clamped controls; widen the interval in the template/instance
  rather than fighting the solver.

## 7. Quick checklist for rigging a new model

1. Model in rest pose; `tag` every moving piece.
2. `S.bake()` + `B.finish()`.
3. `const tags = K.deform.tags(S)` (capture before bake), map tags to parts.
4. `K.puppet(world, { parts, pose })` with pivots at joints, parents set,
   `slices`/`grid` only where bending is needed.
5. In `pose(t, dt, puppet)`: sample a clip or write channels -> add deform
   maps -> apply `look`/`reach`/`pin` constraints.
6. Verify with two stills at different `--t` and a viewer orbit.
7. Need IK contacts/retarget/media reuse instead? Switch to Path B
   (`character-rig assemble/solve/bind/preview`, `character-motion`).
