# Yomi Source Extraction and Ink Studio Integration

- **Date:** 2026-11-29
- **Source:** `game/orig/yomi.html`
- **Extracted entry point:** `game/src/index.html`

## Result summary

The monolithic Yomi prototype has been split into 24 files under `game/src/` without changing its JavaScript behavior.

- The 22 extracted JavaScript files concatenate byte-for-byte to the original inline script: **8,780,621 bytes**.
- All 22 files pass `node --check`.
- The extracted page loads and renders in Chrome with no page, HTTP, or GPU errors.
- Both the title screen and an entered combat room were smoke-tested.
- `game/orig/yomi.html` was left unchanged.

The most important integration finding is:

> **Yomi does not import or load the Ink Studio package at runtime.** It is a self-contained game build with its own WebGL2 renderer, asset decoder, camera, lighting, audio, UI, and simulation. Its Ink Studio relationship is compatibility with the **16-float splat data layout** and a **copied/derived PixelLook GLSL resolve**, not a library dependency.

## Extracted file map

The split follows the module markers already present in the original HTML. Files are loaded as classic scripts so top-level `const`, `let`, and function declarations continue to share one global lexical environment, exactly as they did in the inline script.

| File | Responsibility | Main globals | Original lines |
| --- | --- | --- | --- |
| `src/index.html` | New entry point and ordered script includes | — | New |
| `src/style.css` | Global page/canvas styles | — | 7–12 |
| `src/config.js` | Palette and embedded PixelLook GLSL | `PALETTE`, `PIXELLOOK_GLSL` | 21–22 |
| `src/asset-manifest.js` | Model/part metadata | `ASSET_MANIFEST` | 23 |
| `src/asset-data.js` | Base64 gzip model payload | `ASSET_DATA` | 24 |
| `src/store.js` | localStorage and desktop-save adapter | `STORE` | 25–56 |
| `src/i18n.js` | English/Japanese strings and translation | `I18N`, `t` | 57–119 |
| `src/settings.js` | Player settings and persistence | `SETTINGS` | 120–136 |
| `src/render.js` | Custom WebGL2 splat renderer | `DENSITY`, `GFX` | 137–713 |
| `src/math.js` | Minimal column-major matrix helpers | `MX` | 714–750 |
| `src/assets.js` | Gzip/binary decoder, GPU upload, static splat transform | `ASSETS`, `bakeInto` | 751–846 |
| `src/font.js` | 5×7 bitmap font | `FONT` | 847–905 |
| `src/splat2d.js` | Splat-based HUD text, bars, panels, and HTML-text sampling | `SPL` | 906–1209 |
| `src/audio.js` | Web Audio SFX, procedural instruments, and adaptive music | `SFX` | 1210–1950 |
| `src/data.js` | Kami, boons, foes, biomes, rewards, and shrine upgrades | `KAMI`, `BOONS`, `FOES`, `BIOMES`, etc. | 1951–2167 |
| `src/world.js` | Room generation, collision, static chunks, and water | `WORLD` | 2168–2580 |
| `src/fx.js` | Particles, decals, slash arcs, floating text, and shake | `FX` | 2581–2864 |
| `src/gibs.js` | Splat-body breakup and simulated debris | `GIBS` | 2865–2981 |
| `src/entities.js` | Model drawing, foes, projectiles, pickups, and shared entity logic | `drawModel`, `makeFoe`, `updateFoe`, etc. | 2982–4329 |
| `src/player.js` | Player state, combat, weapons, movement, and drawing | `PLAYER`, `makePlayer`, `hurtPlayer`, etc. | 4330–5105 |
| `src/bosses.js` | Boss construction and behavior | `BOSS`, `makeBoss`, `bossTick` | 5106–5989 |
| `src/game.js` | Run lifecycle, rooms, rewards, save metadata, and frame render | `G`, `GAME`, `setZoom`, `later` | 5990–6703 |
| `src/ui.js` | Shrine, settings, boons, map, pause/death/win, HUD, touch UI | `ICONS`, `UI` | 6704–7595 |
| `src/main.js` | Keyboard/mouse/touch/gamepad input, startup, main loop, test hooks | `INPUT`, bootstrap IIFE | 7596–7920 |

`asset-data.js` is generated content and contains one approximately 8.3 MB line. It should not be hand-edited.

## Load order and dependency constraints

`src/index.html` preserves the original source order. That order matters because the game deliberately uses shared globals rather than ES-module imports.

Important constraints:

- `config.js` must precede `render.js`, which inserts `PIXELLOOK_GLSL` into its resolve shader.
- `asset-manifest.js` and `asset-data.js` must precede `assets.js`.
- `render.js` must precede `assets.js`, `world.js`, `fx.js`, `gibs.js`, and all drawing code because they call `GFX`.
- `store.js` and `i18n.js` must precede `settings.js`.
- `settings.js` is safe before `audio.js`: `SETTINGS.apply()` checks `typeof SFX !== 'undefined'` and is called only after all scripts load.
- `assets.js` must precede `world.js`, `entities.js`, `player.js`, and `bosses.js`.
- `font.js` must precede `splat2d.js` and HUD code.
- `data.js`, `world.js`, `fx.js`, `gibs.js`, `entities.js`, and `player.js` form the main gameplay dependency chain.
- `player.js` and `bosses.js` refer to `G`, which is declared later in `game.js`; those references are inside functions and are resolved only when gameplay runs.
- `game.js` refers to `UI`, which is declared later in `ui.js`; these are also call-time dependencies.
- `main.js` must remain last because it starts input listeners, loads assets, initializes systems, and enters the animation loop.

This is why the extraction uses classic scripts instead of converting each file to an ES module. A module conversion would require an explicit dependency-injection or import graph and careful handling of the late-bound `G`/`UI` references.

The dependency graph also contains call-time cycles that cannot be made strictly eager-dependency-first:

- `WORLD.build()` calls `waterSurface()`, which reads `FX.PCOL`; `FX` also uses `WORLD.walkable`.
- `GIBS.burst()` calls `drawFoe()` from `entities.js`; entity code also uses `GIBS`.
- Entities and bosses call `G`, `GAME`, and `UI`; game and UI code call back into entities.
- `audio.js` installs a music scheduler that reads `G` only after `game.js` has loaded.
- `ui.js` eagerly reads `#ui`, injects its DOM/CSS, and attaches listeners; `main.js` eagerly attaches input listeners.

Startup order in `main.js` is therefore significant: `GFX.init()` precedes `ASSETS.load()`, `FX`/`GIBS` initialize before `GAME.init()`, and `UI.shrine()` runs only after `INPUT` exists. The scripts remain at the end of `<body>` so the required DOM nodes already exist.

## Ink Studio integration verdict

### Runtime dependency: none

Verified in the original and extracted source:

- no `import` statements;
- no `require()` calls;
- no external Ink Studio script or module URL;
- no `KIT`, `makeBuilder`, `makeSculpt`, `createRenderer`, or `PixelLook` object access;
- no `fetch()` of Ink assets or runtime modules;
- no Ink world object, look graph, stage, or palette API.

The only Ink Studio runtime-looking reference is a comment in `src/assets.js` pointing to `bake/export.js`. That file does not exist in this checkout.

### What Yomi shares with Ink Studio

#### 1. Native 16-float splat rows

Yomi consumes the same row layout defined in `src/builder.js`:

```text
[x, y, z, density]
[c00, c01, c02, packedRGB]
[c11, c12, c22, kindAndFlags]
[phase, speed, range, extra]
```

The game uploads each row as four `vec4` vertex attributes with a 64-byte stride in `src/render.js`. Packed RGB uses the same little-endian channel packing:

```text
r + g * 256 + b * 65536
```

This is a direct data-contract dependency on Ink Studio's native representation.

#### 2. Covariance-based Gaussian rendering

The custom vertex and fragment shaders implement the same underlying anisotropic Gaussian model:

- project world covariance into screen space;
- form a 2D conic;
- draw an instanced screen-space quad;
- evaluate the Gaussian with `exp(-0.5 * quadratic)`;
- composite using density/alpha and depth.

Yomi's implementation is local to `src/render.js`; it does not call `src/webgl/renderer.mjs`.

#### 3. PixelLook resolve algorithm

`src/config.js` contains an embedded GLSL derivative of Ink Studio's PixelLook resolve. Shared concepts include:

- weighted RGB distance `[0.30, 0.55, 0.15]`;
- palette entry 0 excluded for solid samples;
- 2×2 supersample coverage;
- palette-label voting;
- contour detection;
- darkened contour ink;
- 4×4 Bayer dithering;
- a `PIXEL_NATIVE` host override.

The game injects this string into its own resolve shader with:

```js
RS.replace('__PIXELLOOK__', PIXELLOOK_GLSL)
```

It is a copied/forked snapshot, not a live import of `PixelLook.glsl`.

#### 4. Motion-kind conventions

The vertex shader recognizes Ink-style motion kinds including flicker, falling, rising, shimmer, orbit, bob, pulse, sway, rooted sway, and fluttering fall. The current embedded assets only exercise kinds `0`, `2`, `3`, `6`, `7`, and `11`.

### What Yomi does not use

| Ink Studio capability | Yomi behavior |
| --- | --- |
| `createRenderer` / packaged WebGL2 renderer | Replaced by local `GFX`. |
| `makeBuilder`, `makeSculpt`, `builder.finish` | No runtime SDF authoring or baking. |
| `KIT.stage`, animation graphs, time domains | Replaced by game-specific state and update loops. |
| `PixelLook` JavaScript API | Only a GLSL string derivative is embedded. |
| `CameraLens`, camera rigs, camera staging | Custom orthographic yaw/pitch/target camera. |
| Ink lighting, PBR, surface materials, relighting | Custom ambient plus up to 12 radial lights. |
| Render graph, mixed-resolution composite, deep outputs | Custom pixel/fine render targets and HUD canvases. |
| `SplatCodec` IRC1 | Custom fixed-row game codec. |
| Gaussian PLY/SPZ/glTF importers | Assets are already-baked custom model rows. |
| Ink audio/music/show-control modules | Custom Web Audio and procedural music implementation. |

### PixelLook drift

The embedded PixelLook is not identical to the current library implementation in `src/pixel-look.js`:

- Yomi hardcodes a 48-entry palette loop.
- Current Ink WebGL uses a 64-entry scene palette.
- Current PixelLook has optimized contour-only control flow.
- Yomi computes the native result first and then overwrites it for contour pixels.
- Yomi specializes `pixelNative` for its own vignette and hurt-color behavior.

The algorithms are related, but Ink Studio changes will not automatically propagate into the game.

## Asset pipeline

### Payload statistics

The embedded asset payload contains:

| Quantity | Value |
| --- | ---: |
| Models | 86 |
| Model parts | 146 |
| Native splat rows | 515,025 |
| Rows with motion extras | 5,249 |
| Base64 characters | 8,324,624 |
| Gzip bytes | 6,243,466 |
| Decompressed bytes | 12,402,592 |

The decompressed size exactly matches the encoded row layout:

```text
515,025 × 24 + 5,249 × 8 = 12,402,592
```

### Custom row encoding

Each ordinary row is 24 little-endian bytes:

| Offset | Size | Encoding |
| ---: | ---: | --- |
| 0 | 6 | Three signed `int16` positions divided by 1024 |
| 6 | 12 | Six binary16 covariance values |
| 18 | 3 | Packed RGB bytes |
| 21 | 1 | Density byte divided by 200; values above 0.99 clamp to 1 |
| 22 | 2 | `uint16` kind/flags |

Rows whose `kindAndFlags % 16 !== 0` have four additional binary16 motion values. Those extras are stored after all ordinary rows in each part, in row order.

The manifest supplies `name`, `pivot`, `n`, `na`, byte `off`, and local `min`/`max`. The loader derives `Float32Array` rows and uploads them through `GFX.buffer`.

This is **not** Ink Studio's `SplatCodec` format. There is no `IRC1` header, block structure, or per-column coding.

### Missing exporter

`src/assets.js` says:

```text
Unpacks the baked Ink Studio splats (see bake/export.js)
```

No `bake/export.js` exists in the repository. The package build scripts create Ink Studio distribution bundles, not Yomi's custom 24-byte model rows. The original authoring inputs and exact export settings therefore cannot be recovered from this checkout alone.

### Runtime asset use

1. Decode all model parts at startup.
2. Keep decoded `Float32Array` rows and GPU buffers.
3. Generate room layouts from `BIOMES` and `WORLD`.
4. Group static scenery into 6×6-world-unit chunks.
5. Transform and merge parts with `bakeInto`, including `M C Mᵀ` covariance transformation.
6. Clip floor splats claimed by procedural water.
7. Generate water rows at runtime.
8. Update particle, decal, and gib buffers dynamically.

The decoded model rows occupy approximately 33 MB as Float32 data, with another approximately 33 MB expected for static GPU copies, before room chunks, effects, and transient decompression buffers.

## Runtime rendering path

```text
startup
  GFX.init(canvas, PALETTE)
  resize
  ASSETS.load()
  FX.init()
  GIBS.init()
  GAME.init()
  SETTINGS.apply()
  UI.shrine()

frame
  INPUT.read()
  GAME.update(dt, input)
  GAME.render()
    update custom orthographic camera
    flush FX and gibs
    GFX.begin()
    draw visible static chunks
    draw decals, urns, pickups, merchant
    draw foes, player, projectiles
    draw gibs and particles
    GFX.end()
  UI.drawHUD()
  UI.updateButtons()
  requestAnimationFrame(frame)
```

### Pixel-art mode

- Scene target is `2 × OW` by `2 × OH`.
- Opaque cores write depth.
- Fragment shaders apply hard/soft Gaussian thresholds and Bayer dithering.
- The resolve shader runs the embedded PixelLook-compatible palette resolve.
- The resolved `OW × OH` image is blitted to the canvas.

### Fine/smooth mode

Fine mode is the default unless the saved setting disables it.

- Scene and resolve targets are `OW × OH`.
- If `EXT_color_buffer_float` is available, draws are recorded and replayed:
  1. opaque depth pass;
  2. additive `RGBA16F` Gaussian accumulation weighted by `a³`;
  3. optional transparent-particle overlay.
- Resolve computes average color, coverage `1 - exp(-A.a × 14)`, background compositing, soft depth outlines, vignette, and hurt color.
- Without float render targets, the game falls back to direct rendering.

### Camera and lighting

The camera is a custom orthographic camera with:

- yaw, pitch, target;
- internal pixels per world unit;
- snapped target to reduce shimmer;
- depth normalization over `30..90`.

Lighting is custom:

- scalar or RGB ambient;
- up to 12 radial lights;
- quadratic radial falloff;
- emissive rows bypass local lighting.

This is not Ink's carried-light, PBR, surface, or relighting pipeline.

## Coupling risks

### 1. Unversioned custom asset contract

The game depends on exact row order, position scale, binary16 covariance, density scale, RGB packing, kind/flag values, extra-row placement, offsets, and pivots. There is no format version, exporter, or comprehensive loader validation. An exporter change can silently corrupt every model.

### 2. Renderer and PixelLook forks can drift

Yomi carries its own renderer and PixelLook snapshot. Library improvements or fixes do not reach the game automatically. The 48-color game resolve and current 64-color Ink resolve are already different.

### 3. New Ink asset features are not supported

Yomi only implements a subset of current Ink kind/flag semantics. New assets using no-outline, glass, birth/wet timing, wind, ASCII, or unsupported motion kinds will not preserve Ink behavior.

The current payload avoids those unsupported features, so this is a future-content risk rather than a demonstrated defect in the bundled assets.

### 4. Latent kind-5 covariance divergence

Yomi's kind-5 orbit rotates position but not covariance. Current Ink rotates both. No current embedded row uses kind 5, but newly baked orbiting splats could have incorrectly oriented ellipses.

### 5. Hardcoded 2× sampling assumptions

`DENSITY` is replaced into a `DENSITY_F` token, but that token is not otherwise used. PixelLook and target code hardcode `p * 2` and 2× supersampling, so changing `DENSITY` alone does not change the sampling contract.

### 6. Duplicate source copies

`game/orig/yomi.html` and `game/src/` now contain the same logic in different forms. The extraction is exact today, but future edits can diverge unless one copy is designated as canonical or a regeneration/check script is added.

### 7. Startup and browser requirements

The game requires:

- WebGL2;
- `DecompressionStream('gzip')`;
- optional float render targets for the full fine Gaussian path.

It also parses an 8.3 MB base64 string and expands it before allocating decoded model data.

## Validation performed

### Structural equivalence

The script `src` attributes from `game/src/index.html` were read in order and concatenated. The result matched the original inline script exactly:

```text
scripts: 22
exact: true
original bytes: 8,780,621
extracted bytes: 8,780,621
```

### Syntax

Every extracted JavaScript file passed:

```sh
node --check <file>
```

### Browser smoke tests

The extracted page was run through Hemuli with Chrome on an NVIDIA RTX 3060 using WebGL2.

Title-screen result:

- `ok: true`
- no `pageErrors`
- no `gpuErrors`
- no `httpErrors`
- state: `title`
- 86 models loaded
- nonblank frame with 901 distinct colors

Gameplay-entry result using the existing `window.__jump` test hook:

- `ok: true`
- no `pageErrors`
- no `gpuErrors`
- no `httpErrors`
- state: `play`
- room kind: `combat`
- player present
- 1,951 splats submitted in the sampled frame

These checks validate the extraction and startup path, not full gameplay balance, every room, every boss, audio quality, or long-running stability.

## Running the extracted game

### Vite

From `game/`:

```sh
npm install
npm run dev
```

Build and preview the production bundle:

```sh
npm run build
npm run preview
```

`vite.config.js` uses `src/` as the Vite root and writes production output to `game/dist/`. A small plugin concatenates the classic-script files in their original order into one virtual module, preserving shared globals while allowing Vite to bundle the result. Node `^20.19.0 || >=22.12.0` is required by Vite 8.4.0.

### Plain static server

From `game/src/`, serve the directory over HTTP:

```sh
cd game/src
python -m http.server 8080
```

Then open:

```text
http://localhost:8080/
```

The original single-file build remains at `game/orig/yomi.html`.

## Recommended next steps

1. **Choose a canonical source.** Prefer `game/src/` for future edits and keep `orig/` as an archival input, or add a regeneration/check script.
2. **Recover and version the exporter.** The custom asset format is the largest reproducibility gap. Add a format version and validate offsets, counts, `na`, finite values, and payload length before upload.
3. **Keep the renderer fork explicit.** Document supported kinds/flags and add a content-validation step for new baked assets.
4. **Do not migrate to `createRenderer` as part of this extraction.** Yomi's camera, lighting, fine-mode accumulation, UI, and effects are specialized; migration would be a separate project.
5. **Add a small smoke test.** Load `src/index.html`, assert `window.__err` is absent, enter a room with `window.__jump`, and verify `G.state === 'play'`.
6. **If modularization is needed later,** start with pure data/utility modules and explicit imports. Do not convert all files to ES modules without addressing the late-bound `G`/`UI` dependencies.

## Scope not changed

- No gameplay logic was rewritten.
- No assets were rebaked or regenerated.
- No Ink Studio package code was imported.
- No settings, save data, controls, balance, or content were changed.
- The original HTML was preserved.
