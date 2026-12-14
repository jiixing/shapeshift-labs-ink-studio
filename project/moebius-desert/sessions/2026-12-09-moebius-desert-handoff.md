# Handoff - moebius-desert scene, JSON cache and viewer

Date: 2026-12-09
Project: `project/moebius-desert`

## Goal

Recreate the "Moebius Monolith Ruin" sample world from
`others/splat-shader-demo/src/splats/worlds/moebiusDesert.js` as a native
Ink Studio scene in `project/moebius-desert/`, using this project's sculpt
primitives instead of the demo's `SplatBuilder` random scatter. Then add a
bake-to-JSON cache so the viewer starts from a file instead of rebuilding.
Upstream animation (flutter/orbit/bob) was expressly not ported.

## Deliverables

| Path | Status | What it is |
| --- | --- | --- |
| `project/moebius-desert/moebius-desert.js` | done, verified | Parametric Ink Studio scene. All dimensions, palette, materials, light and camera are in `CONFIG`. |
| `project/moebius-desert/script/cache.js` | done, verified | Bakes the scene in Node and writes `out/moebius-desert.world.json`. `--params '{"splatDetail":2}'` writes a `-2x` file. |
| `project/moebius-desert/script/world-json.js` | done, verified | Lossless world codec: typed arrays tagged+base64 (`$t`), non-finite numbers (`$n`), throws on functions. Node `require` and browser (`window.__worldJson`) dual-use. |
| `project/moebius-desert/viewer.html` | done, verified | Realtime WebGL viewer (creature-1 pattern). Loads the JSON cache first, falls back to a live build. 1x/2x splat-detail buttons. |
| `project/moebius-desert/script/serve.js` | done, verified | Static server for the repo root plus in-memory `/ink-studio.browser.js` bundle. Default port 5557, override with `PORT`. |
| `project/moebius-desert/out/moebius-desert.world.json` | generated (8.25 MB) | Baked 1x world, 73,625 splats. Regenerate after any model change. |
| `project/moebius-desert/out/front.png`, `three-quarter.png` | generated | Orthographic verification stills (zoom 0.85). |
| `project/moebius-desert/out/viewer.png`, `viewer-cached.png` | generated | Hemuli viewer screenshots, live build vs JSON cache (pixel-identical). |
| `analysis/recreate-moebius.md` | done | Call-by-call porting map (demo `SplatBuilder` -> Ink primitives) and the draft the scene was built from. |
| `analysis/model-caching.md` | done | The JSON cache format, codec, loader pattern and measured results. |

## What the scene shows

A desert monolith ruin on rolling dunes: a stepped sandstone altar dais,
twin ochre pylons with glowing teal inlay stripes, a great stone arch
spanning them, a teal portal halo inside it, a levitating obsidian crystal
(faceted `d8`, stretched) with a golden ring around it, six ruined pillars
with two coral banners, distant stepped mesas, and two celestial moons
(gold and lavender) over the horizon. Coordinates: +Y up, camera at +Z
looking toward -Z, so yaw 0 is the hero view. `duneH` flattens into a
plateau under the altar, exactly as in the upstream world.

## How to run

```sh
# regenerate the JSON cache (after any edit to moebius-desert.js)
node project/moebius-desert/script/cache.js

# live viewer (uses the cache when present and valid, builds live otherwise)
node project/moebius-desert/script/serve.js
# open http://localhost:5557/project/moebius-desert/viewer.html

# stills from the repository root
node cli/ink-studio.js render project/moebius-desert/moebius-desert.js --colored \
  --ortho on --px 2 --w 1280 --h 720 --zoom 0.85 --target 0,3.4,0 \
  --out project/moebius-desert/out/front.png

node cli/ink-studio.js stats project/moebius-desert/moebius-desert.js
```

## How the port maps (summary)

Full table in `analysis/recreate-moebius.md` section 2:

- `addBox` -> `S.box` with **half-sizes**; `rotY` -> `o.ax` yaw frame (`yawAx` helper).
- `addCylinder` -> `S.lathe` (base centre, `[rBottom, rTop]` profile; caps built in).
- `addBlob` -> `S.ball` ellipsoid; the crystal is `S.regular('d8')` + `S.warp(stretch)`.
- `addArch` -> `S.extrude` of a half-annulus outline (rectangular section, as upstream).
- `addTerrain` -> `S.terrain` with the same `duneH`; the colour mix becomes material `rf(x,y,z)` ramp picks.
- Hand-rolled `push` loops -> `S.tube` loops (halo, golden ring) and segmented thin boxes (banners).
- `shade()` lighting -> `S.sun` from `CONFIG.light`, scalar `S.amb`/`S.sky`, material ramps; emissive via `{ em: true, v }`.
- No upstream animation, floaters, dust, or audio emitters in the port.

## JSON cache

- Format: `ink-studio/world-json` v1 packet (`scene`, `seed`, `params`,
  `builtAt`, encoded `world`). See `analysis/model-caching.md`.
- Viewer validation: format, version, scene id, seed, `splatDetail` 1, and
  `data.length === count * 16` after decode. Anything off -> live build.
- The cache only covers 1x. The 2x button rebuilds live in the browser
  (`scene.build(seed, { splatDetail: 2 })`) and clears `viewer.cached`.
- `viewer.cached` / `viewer.splatDetail` / `viewer.world` are exposed on
  `window.viewer` for tooling (hemuli evals).

## Verification done

- `stats`: 73,625 splats at 1x, no warnings, ~2.5 s build.
- Front and three-quarter ortho stills rendered and eyeballed: arch, halo,
  crystal+ring, pylons/inlays, pillars, banners, mesas, moons all present.
- Viewer in headless Chromium (hemuli): loads clean, no page/GPU errors,
  non-blank. Cached screenshot is pixel-identical to the live-build
  screenshot (0 differing pixels in the canvas region).
- Cache removed -> viewer falls back to a live build (same splat count);
  only the browser's own 404 resource log line appears.
- 2x button rebuilds in-browser: 274,849 splats in ~4.3 s.

## Known differences / limits

- **Stale-cache risk**: validation checks scene/seed/params, not the scene
  source. Regenerate with `script/cache.js` after editing the model.
- **Cache size/format**: 8.25 MB uncompressed JSON, little-endian byte
  order assumed. Local use only; `serve.js` does not gzip.
- **Terrain cost**: 36x36 ground. 2x is fine (~275k splats total); 3x+ is
  heavy and deliberately not offered in the viewer (available via
  `--params` if really needed).
- **Animation**: none. Ring/crystal/banners are static.
- **Sky**: single background colour (palette 0, warm horizon) instead of
  the upstream gradient. Per-splat continuous colour quantises to palette
  ramps.
- **Banners** are five segmented strips following the upstream wave, not
  one warped sheet; they read as flat slabs up close.
- The lowest dais step is partly buried by the dune plateau - this matches
  the upstream numbers (terrain height at centre ~0.5 vs dais top 0.425).
- Terrain is infinite (`br = 1e9`), so model export (`S.modelBounds`)
  refuses this scene; render/viewer use is unaffected.

## Notes

- Nothing is committed; all of the above is in the working tree.
- The 15 MB browser toolkit bundle is generated by `serve.js` on demand
  and is not committed. The 8.25 MB world JSON is a build artifact - decide
  at commit time whether to keep it or gitignore `out/*.world.json` and
  regenerate.
- Related docs: `analysis/modelling-primitives.md` (primitive reference),
  `analysis/model-caching.md` (cache format), `analysis/recreate-moebius.md`
  (port map), `project/sessions/2026-12-09-creature-1-handoff.md` (sibling
  project pattern this one follows).
