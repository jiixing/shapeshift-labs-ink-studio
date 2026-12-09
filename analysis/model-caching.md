# Caching a baked model as JSON

Goal: bake a scene once (in Node), write the resulting world to a `.json`
file, and have the viewer load that file at startup instead of running the
scene's `build()` again.

Status: the format and the loader below were tested end to end on
`project/creature-1` and `project/boolean-op`. The cached creature render is
**pixel-identical** to the live build (central 600x600 region, 0 differing
pixels), and the cache loads in about **7 ms** where the bake takes about
**1 s**.

---

## 1. What a bake produces

`scene.build(seed)` (or `build(seed, params)`) returns a `world`: a plain
object holding the baked splats plus everything the renderer reads.

For `creature-1` at the default settings:

| Field | Type | Size | Meaning |
| --- | --- | --- | --- |
| `data` | `Float32Array` | `212224` = `13264 * 16` | The splats, 16 floats each |
| `count` | number | `13264` | Number of splats |
| `renderMetadata` | object | - | `normals` (`Float32Array` 3 per splat), `objectIds` / `materialIds` (`Uint32Array` 1 per splat), `objects`, `materials`, `muteEmission` |
| `moving`, `back` | `Int32Array` | `0` | Motion grouping (empty here) |
| `bg` | array | 3 | Background colour |
| `pal` | array | 17 | Palette hex colours |
| `palName`, `dither`, `fog`, `outline`, `radius` | - | - | Render look |
| `cam` | object | - | `{ target, dist, pitch, yaw }` |
| `detail` | number | 4 | Art detail |
| `seed` | number | - | Scene seed |

`finish()` can also attach optional typed arrays: `attr`, `pix`, `ramps`,
`rampOff`, `pats`, `fine`, `moving`, `back`, `surfaceData`, `surfaces`,
`opticalSplats`, `curveStations`, `paintDecals`, `renderSdfs`, and more. Any
cache must preserve them all.

Every top-level value in the creature and boolean worlds is either a plain
JSON value, an array, or a typed array. `JSON.stringify(world)` succeeds, which
also proves there are no cycles or `BigInt`s.

---

## 2. What plain JSON loses

`JSON.stringify` turns a `Float32Array` into `{"0": ..., "1": ...}`, which the
renderer cannot read, and it turns `undefined` into a dropped key, `Infinity`
and `NaN` into `null`, and functions into nothing (or `null` inside arrays).

So a cache needs:

1. A **tag** for every typed array, with its bytes carried as base64.
2. A check for **functions** and other unrepresentable values (see section 8).
3. A **format header** with a version, scene id, seed and build parameters, so
   a stale cache is never loaded silently.

---

## 3. The format

```json
{
  "format": "ink-studio/world-json",
  "version": 1,
  "scene": "creature-1",
  "seed": 7,
  "params": { "splatDetail": 1 },
  "builtAt": "2026-12-09T14:03:00.000Z",
  "world": {
    "count": 13264,
    "data": { "$t": "f32", "d": "AAAAAAAA..." },
    "renderMetadata": {
      "normals": { "$t": "f32", "d": "..." },
      "objectIds": { "$t": "u32", "d": "..." },
      "materialIds": { "$t": "u32", "d": "..." }
    },
    "pal": ["#f4f4f0", "..."],
    "cam": { "target": [0, 1.55, -0.15], "dist": 8.2, "pitch": 0.06, "yaw": 0 }
  }
}
```

Typed-array tags: `f32`, `f64`, `i32`, `u32`, `i16`, `u16`, `i8`, `u8`, `u8c`.

---

## 4. `world-json.js` - the codec

This is the code the round-trip and pixel tests ran with, plus two guards (a
throw on functions, a `$n` tag for non-finite numbers) that never fire on the
tested worlds.

```js
// world-json.js - lossless JSON for a baked Ink Studio world.
const TAGS = {
  f32: Float32Array, f64: Float64Array,
  i32: Int32Array, u32: Uint32Array,
  i16: Int16Array, u16: Uint16Array,
  i8: Int8Array, u8: Uint8Array, u8c: Uint8ClampedArray
};
const NAME = Object.fromEntries(Object.entries(TAGS).map(([k, C]) => [C.name, k]));

// Node: Buffer. Browser: atob/btoa.
const base64 = {
  encode: bytes => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64'),
  decode: text => Uint8Array.from(Buffer.from(text, 'base64'))
};

function encode(value) {
  if (ArrayBuffer.isView(value)) return { $t: NAME[value.constructor.name], d: base64.encode(value) };
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) if (v !== undefined) out[k] = encode(v);
    return out;
  }
  if (typeof value === 'function') throw new Error('world-json: cannot encode a function');
  if (typeof value === 'number' && !Number.isFinite(value)) return { $n: String(value) };
  return value;
}

function decode(value) {
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === 'object') {
    if (typeof value.$t === 'string') {
      const C = TAGS[value.$t], bytes = base64.decode(value.d);
      return new C(bytes.buffer, bytes.byteOffset, bytes.byteLength / C.BYTES_PER_ELEMENT);
    }
    if (typeof value.$n === 'string') return Number(value.$n);
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = decode(v);
    return out;
  }
  return value;
}
```

In the browser, replace `base64` with:

```js
const base64 = {
  encode: bytes => btoa(String.fromCharCode(...bytes)), // chunk it for large arrays
  decode: text => Uint8Array.from(atob(text), ch => ch.charCodeAt(0))
};
```

The tested browser loader used the same `decode` shape with `atob` (and no
`$n` branch).

Notes:

- Bytes are copied verbatim, so this assumes the machine that reads the cache
  uses the same byte order as the machine that wrote it (little-endian on every
  mainstream platform). The tags record element type, not endianness.
- Shared references become separate copies after decoding. For world data
  (read-only arrays) that is harmless.
- `undefined` keys are dropped; reading a missing key gives `undefined` again.

---

## 5. Saving the cache

A small script next to the scene, e.g. `project/creature-1/script/cache.js`:

```js
// cache.js - bake the scene once and write it as JSON.
//
//   node project/creature-1/script/cache.js
//   node project/creature-1/script/cache.js --params '{"splatDetail":2}' --out project/creature-1/out/creature-1-2x.world.json
const fs = require('node:fs');
const path = require('node:path');
const { encode } = require('./world-json.js');

const root = path.resolve(__dirname, '..', '..', '..');
const studio = require(root);
const kit = studio.load();
const scene = require(path.join(root, 'project/creature-1/creature-1.js'))(kit);

const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? fallback : process.argv[i + 1];
};
const params = JSON.parse(arg('params', '{}'));
const out = arg('out', path.join(root, 'project/creature-1/out/creature-1.world.json'));

const world = scene.build(scene.seed, params);
const packet = {
  format: 'ink-studio/world-json',
  version: 1,
  scene: scene.id,
  seed: scene.seed,
  params,
  builtAt: new Date().toISOString(),
  world: encode(world)
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(packet));
console.log(`wrote ${out} (${world.count} splats, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB)`);
```

For `boolean-op` the same script works with its paths and `scene.build(seed)`
(it ignores the extra params argument).

---

## 6. Loading it in the viewer

The viewer already evaluates the scene module to get `scene`. Keep that (it is
cheap), but skip `scene.build()` when a valid cache is present:

```js
const FORMAT = 'ink-studio/world-json', VERSION = 1;

const valid = (packet, scene) =>
  packet?.format === FORMAT && packet.version === VERSION &&
  packet.scene === scene.id && packet.seed === scene.seed &&
  packet.world?.count > 0 && packet.world.data?.$t === 'f32';

async function loadCachedWorld(scene) {
  try {
    const packet = await (await fetch('out/creature-1.world.json')).json();
    if (!valid(packet, scene)) return null;
    const world = decode(packet.world);
    return world.data.length === world.count * 16 ? world : null;
  } catch {
    return null; // no cache, bad JSON, or offline: fall through to the build
  }
}

let world = await loadCachedWorld(scene);
const cached = !!world;
if (!world) world = scene.build(scene.seed);
```

Everything after that (camera from `world.cam`, `createRenderer`, the draw
loop) is unchanged. If the viewer has splat-detail buttons, the cache only
covers the initial level; other levels still call `scene.build(seed,
{ splatDetail })` (and can write or fetch their own cache file).

The cache file must be served over HTTP (the existing `serve.js` already
serves `.json`; opening `viewer.html` as `file://` will make `fetch` fail and
fall back to the build).

---

## 7. Measured results

On this machine:

| Scene | Plain `JSON.stringify(world)` | Tagged JSON | gzip | brotli |
| --- | --- | --- | --- | --- |
| creature-1 | 6,038,539 B | **1,486,864 B** | 685,600 B | 633,370 B |
| boolean-op | 7,621,399 B | **2,007,438 B** | 715,907 B | 534,504 B |

The tagged form is about 4x smaller than plain JSON because each float is
stored as 4 raw bytes instead of a key plus decimal text.

Load cost for the 1.49 MB creature cache: `JSON.parse` 4.1 ms, decode 2.5 ms
(about **7 ms** total). The bake it replaces is about **1 s** for creature-1 at
1x, and about **13 s** at 4x.

Correctness: the cached viewer and the live viewer were screenshotted with
hemuli at the same camera; the central 600x600 region had **0 differing
pixels** (max channel delta 0). The round-trip comparison also checks every
typed array element and every scalar in the world.

---

## 8. Limits and pitfalls

- **Functions cannot be cached.** Materials may carry `rf`, `sdfPaint`,
  `surfaceState.locate/apply`, procedural textures, or custom light functions.
  The creature and boolean worlds carry none, but many richer scenes do. The
  codec above throws rather than silently dropping them; the viewer catches
  that and rebuilds. If you want to cache such a scene, either (a) keep
  rebuilding it, (b) drop only fields you have verified the renderer ignores,
  or (c) cache a named-function table and reattach the functions from the scene
  module on load (more machinery, and the functions must be deterministic).
- **Stale caches are the main risk.** Always check `scene`, `seed` and the
  build parameters, and regenerate when the scene source changes. A content
  hash of the `.js` file in the packet is the robust version; a timestamp plus
  a manual rebuild is the simple one.
- **`NaN` / `Infinity`** in plain fields are tagged as `$n` above; without that
  guard JSON turns them into `null`.
- **`BigInt`** makes `JSON.stringify` throw. The world has none today.
- **Don't commit generated caches** unless you actually want them in the
  deployment; they are build artifacts and change whenever the model changes.
- **The cache is post-`finish()`.** Runtime compilation that `finish()` did
  (looks, environments, shadow art, engraving bindings) is already baked into
  the saved world, so loading it skips those steps too. That is the point, but
  it also means the cache is only valid for the code revision that produced it.

---

## 9. Alternatives

- **Minimal viewer payload**: save only `data`, `count`, `pal`, `bg`, `cam`,
  `detail`, `dither`, `radius`, `moving`, `back` and the metadata the viewer
  actually uses. Smaller, but each omitted field is a silent look change.
- **gzip/brotli**: keep the JSON on disk, let the server compress it (the
  measured sizes above show 2-3x less transfer). `serve.js` does not compress
  today.
- **Binary splat formats**: `src/gaussian-splats.mjs` and
  `src/gaussian-gltf.mjs` already read/write standard splat formats (PLY, SPZ,
  glTF) if you want an interchange format instead of a JSON cache. JSON is
  easier to inspect and version, which is why it is the right default here.

---

## 10. Recommended layout

```
project/creature-1/
  creature-1.js
  viewer.html
  script/
    serve.js
    cache.js
    world-json.js
  out/
    creature-1.world.json        (generated, usually gitignored)
```

Then:

```sh
node project/creature-1/script/cache.js
node project/creature-1/script/serve.js
# open http://localhost:5555/project/creature-1/viewer.html
```

The viewer starts from the JSON; if the file is missing or stale it bakes from
`creature-1.js` as before.
