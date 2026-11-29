# Ink Studio: Top-Level Project Analysis

- **Reviewed:** 2026-11-28
- **Commit:** `0eff6d14`
- **Package:** `@shapeshift-labs/ink-studio` `0.1.0` (`private: true`)
- **Scope:** all 571 top-level guides in `docs/`, all 73 generated public-reference files, the README, representative source and tests, build scripts, package metadata, and CI configuration.

## Contents

- [Executive summary](#executive-summary)
- [Project footprint](#project-footprint)
- [What the project is](#what-the-project-is)
- [Architecture](#architecture)
- [Core scene lifecycle and data model](#core-scene-lifecycle-and-data-model)
- [Feature-domain analysis](#feature-domain-analysis)
- [Runtime and backend matrix](#runtime-and-backend-matrix)
- [The different graph systems](#the-different-graph-systems)
- [Time, determinism, and replay](#time-determinism-and-replay)
- [Packaging and public API](#packaging-and-public-api)
- [Documentation system](#documentation-system)
- [Validation and test evidence](#validation-and-test-evidence)
- [Prioritized findings](#prioritized-findings)
- [Operational boundaries and risks](#operational-boundaries-and-risks)
- [Recommended reading path](#recommended-reading-path)
- [Method and confidence](#method-and-confidence)

## Executive summary

Ink Studio is best understood as a **large integrated authoring and runtime toolkit**, not as a single renderer or a conventional application.

Its center is a signed-distance-field (SDF) and Gaussian-splat pipeline:

```text
JavaScript / JSON / retained documents / graphs
                    |
                    v
          SDF, mesh, curve, atlas
                    |
                    v
       surface sampling and splat bake
                    |
                    v
       packed world data + animation stage
                    |
                    v
       CPU / WebGL 2 / specialized WebGPU
                    |
                    v
       PNG, APNG, EXR, GLB, replay, bundles
```

Around that core, the project also implements:

- retained scene, pixel, mesh, and material authoring;
- procedural geometry, terrain, growth, patterns, and image processing;
- typed procedural/media graphs and editable material graphs;
- fixed-tick world simulation, agents, logistics, physics, ecology, and story;
- animation, puppets, cloth, hair, destruction, and motion review;
- offline audio DSP, mixing, music composition, instruments, spatial audio, and live show control;
- asset interchange, project packaging, checkpoints, replay, review, and delivery tooling.

The most important architectural property is not raw feature count. It is the repeated use of **stable IDs, versioned documents, typed ports, revisions, hashes, immutable snapshots, explicit budgets, and preview-before-commit workflows** across otherwise very different domains.

The primary engineering risk is the opposite side of that breadth: the public surface is enormous, several runtimes have different capabilities, and the build/test system can hide source drift or fail for platform-specific reasons. The project is highly capable as a toolkit, but it is not yet a low-risk drop-in dependency for an external team.

### High-level assessment

| Area | Assessment |
| --- | --- |
| Core architecture | Coherent SDF/splat pipeline with clear authoring, runtime, rendering, and delivery layers. |
| Feature breadth | Exceptional; geometry, simulation, audio, story, and production tooling live in one package. |
| Data and replay contracts | Strong emphasis on identity, validation, checkpoints, and deterministic ordering. |
| Browser/headless parity | Explicitly managed, but not pixel-identical; WebGL and WebGPU cover different subsets. |
| Documentation | Extensive and unusually detailed about limits, but difficult to navigate and partly generated rather than semantic. |
| Tests | Large suite and strong core self-test; full-suite CI and Windows portability are incomplete. |
| Maintainability | Many small feature modules, but also very large dispatcher/renderer/editor files and implicit global load order. |
| Release readiness | Package is private and `0.1.0`; API stability and distribution policy are not yet established. |

## Project footprint

Counts below are physical files/lines in the current checkout, not estimates of unique features.

| Area | Files | Lines | Notes |
| --- | ---: | ---: | --- |
| `src/` | 1,483 | 316,378 | 1,474 JS/MJS files plus shaders, CSS, HTML, and related assets. |
| `src/kit/` | 1,129 | — | Shared plain-script modules populating `KIT`. |
| `cli/` | 696 | 120,478 | Node adapters, commands, render/export, review, and integration tools. |
| `tests/` | 1,232 test files | 168,054 | Plus fixtures and supporting files. |
| Top-level `docs/*.md` | 571 | 85,953 | Hand-written guides; largest are `pixel-art-authoring.md`, `procedural.md`, `mesh-uv.md`, `headless-authoring.md`, and `headless-worlds.md`. |
| `docs/reference/` | 73 | 67,979 | 71 generated Markdown pages, `index.json`, and `pixel-command-schema.json`. |
| `examples/` | 1,724 | 188,220 | Runnable scenes, demos, assets, and review workbenches. |
| `demos/` | 1 | 1,656 | The bundled demo collection. |
| `scripts/` | 30 | 2,578 | Build, reference generation, checks, and benchmarks. |

Additional scale indicators:

- `studio.files()` assembles **1,326 inputs**: 197 explicitly listed core files plus 1,129 kit modules.
- The generated search index contains **16,380 entries**, including **13,719 API rows**, 576 graph operations, 13 patch nodes, 243 subcommands, 181 commands, 848 usage rows, and 572 guide entries.
- The API reference contains 5,654 functions, 3,075 namespaces, 4,429 values, and 559 aliases. It is a structural inventory, not 13,719 independent functions.
- The repository has 1,905 commits from 2026-11-16 through the reviewed commit on 2026-11-28.
- The source is MIT licensed, while `private: true` prevents accidental registry publication.
- There are no declared runtime or development dependencies in `package.json`. Optional workflows explicitly rely on host tools such as FFmpeg, Blender, REAPER, CLAP, Python MaterialX/USD packages, Chrome, PyTorch, or a WebGPU runtime.

### Built artifact sizes

All four build targets were generated successfully into a temporary directory:

| Artifact | Raw size | Gzip size | Role |
| --- | ---: | ---: | --- |
| `dist/ink-studio.browser.js` | 15.11 MB | 4.11 MB | Full classic-script authoring toolkit. |
| `dist/ink-studio.bake.js` | 3.17 MB | 0.88 MB | Reduced sculpt/bake/render profile. |
| `dist/ink-studio.node.cjs` | 15.17 MB | 4.13 MB | Precompiled Node toolkit and demos. |
| `dist/ink-studio.player.mjs` | 6.8 KB | 2.3 KB | Baked-frame playback only. |

The size difference between the full and bake profiles is intentional, but the full bundle is a material loading cost for browser applications. The concatenated global-script design is not organized for conventional tree-shaking.

## What the project is

### Primary users

The toolkit is aimed at developers and technical artists who need to:

- author stylized 3D scenes without adopting a full game engine;
- build custom browser or headless tools around a renderer;
- generate and edit geometry, pixel art, materials, animation, and audio procedurally;
- run deterministic simulations and inspect or branch their results;
- produce reviewable stills, loops, atlases, models, soundtracks, and portable project packages.

### What it is not

- **Not a turnkey editor application.** Browser hosts provide editor UI, input handling, and frame advancement.
- **Not a general-purpose physically based renderer.** It combines stylized splat rendering, selected PBR/OpenPBR paths, and CPU reference effects.
- **Not a drop-in WebGPU replacement for WebGL.** WebGPU is an opt-in compute/Gaussian/pixel-processing path.
- **Not a secure sandbox for untrusted JavaScript or native plug-ins.** Scene code, configuration, task recipes, and CLAP binaries are trusted inputs.
- **Not pixel-identical across CPU and WebGL.** The project documents and reports differences rather than guaranteeing equality.
- **Not a stable published dependency yet.** The package is private, version `0.1.0`, and has no TypeScript declaration files.

## Architecture

### Layered view

```text
+------------------------------------------------------------------------+
| Authoring and host tools                                               |
| CLI, scene editor, pixel editor, material editor, project bundles,     |
| review tools, publishing, external format adapters                     |
+------------------------------------------------------------------------+
                                  |
                                  v
+------------------------------------------------------------------------+
| Authored intent                                                       |
| JS/JSON dioramas, retained documents, typed graphs, world manifests,   |
| story documents, audio recipes, asset registries                      |
+------------------------------------------------------------------------+
                                  |
                                  v
+------------------------------------------------------------------------+
| Compilation and realization                                            |
| procedural generators -> SDF/mesh/curve -> sampling/bake -> packed     |
| worlds; world runtime -> systems/state/events/checkpoints               |
+------------------------------------------------------------------------+
                                  |
                                  v
+------------------------------------------------------------------------+
| Presentation                                                           |
| stage/time domains, camera, palette, materials, optics, render graph,  |
| CPU rasterizer, WebGL 2 renderer, WebGPU Gaussian/compute renderer     |
+------------------------------------------------------------------------+
                                  |
                                  v
+------------------------------------------------------------------------+
| Exchange and delivery                                                  |
| PNG/APNG/EXR/WAV, GLB/glTF, Gaussian PLY/SPZ, MaterialX, raster and    |
| sprite manifests, replay JSON, project/story/sound packs               |
+------------------------------------------------------------------------+
```

### Repository map

| Path | Responsibility |
| --- | --- |
| `src/builder.js` | Seeded generation, palettes, splat storage, metadata, and world finalization. |
| `src/sculpt.js` | Base SDF solids, material evaluation, sampling, baking, and retained surface data. |
| `src/kit/k*.js` | Foundational toolkit: math, stage, motion, shapes, art, fields, voxels, particles, light, matter, meshes, data, animation, deformation, characters, curves, and forms. |
| `src/kit/p*.js` | Procedural geometry, authoring, materials, graphs, simulation, world runtime, story, and related systems. |
| `src/kit/par-*.js` | Procedural raster, animation, and audio graph operations. |
| `src/kit/paq-*.js` | Typed image/material graph operations and OpenPBR contracts. |
| `src/kit/pu*.js` | Fixed-tick world runtime and built-in world systems. |
| `src/*.js` | Cross-cutting rendering, optics, color, stability, materials, splat metadata, and authoring helpers. |
| `cli/` | Filesystem, codec, rendering, publishing, review, simulation, and host integrations. |
| `src/webgl/` | Interactive WebGL 2 renderer and browser UI/input modules. |
| `src/webgpu/` | WGSL compute graphs, Gaussian rendering/streaming, contours, and pixel processing. |
| `src/show/` | Live audio, timecode, capture, and show-control browser modules. |
| `scripts/` | Builds, generated reference, source guard, and benchmark tools. |
| `tests/` | Unit, integration, CLI, numerical, and selected browser tests. |
| `examples/`, `demos/`, `lab/`, `materials/` | Runnable documentation, demonstrations, experiments, and content. |

### Module system

The core toolkit is mostly **plain script source**, not a conventional ES-module dependency tree:

1. `src/kit/k0-math.js` declares `KIT`.
2. Other files attach namespaces and functions through IIFEs and side effects.
3. `index.js` concatenates an explicit core list followed by alphabetically sorted kit files.
4. Browser, Node, ESM, and CommonJS outputs are produced by appending export wrappers.

There is no `src/kit/index.js`. Load order is therefore an implicit dependency contract. The current prefixes and filenames encode a great deal of that ordering.

This approach keeps the browser toolkit dependency-free and usable as a classic script, but it makes dependency validation, tree-shaking, isolated testing, and safe file moves harder.

## Core scene lifecycle and data model

### Required construction order

The documented lifecycle is part of the runtime contract:

1. Create `makeBuilder(seed, palette)` and `makeSculpt(builder)`.
2. Install rigs, deform tags, light capture, and other bake hooks **before** baking the affected solids.
3. Add solids and call `S.bake()`.
4. Allocate particle pools, cloth, hair, and other reserved splat systems **before** `B.finish()`.
5. Call `B.finish()` with camera, palette, detail, and rendering metadata.
6. Attach stage systems, puppets, or other animation drivers to the finished world.
7. The host calls `world.anim.update(dt, time)` before rendering.

Static scenery should normally be baked before moving objects when it must not contain holes or baked shadows from those objects.

These ordering rules are easy to violate because JavaScript does not encode them in types. They are also a common source of integration errors for new hosts.

### Packed splat representation

A world stores packed rows in `world.data`, a `Float32Array` with 16 floats per splat:

```text
[x, y, z, density]
[c00, c01, c02, packedRGB]
[c11, c12, c22, kind]
[phase, speed, range, extra]
```

The six covariance components describe the splat's shape. This native row format is Ink's own runtime contract; imported PLY, SPZ, GSZ, and Gaussian glTF data are decoded and packed into it rather than rendered in their source layout.

Additional world fields and sidecar arrays carry data such as:

- normals and authored shading normals;
- object and material IDs;
- target selectors and render provenance;
- pixel patterns, fine tiles, footprints, and optical parameters;
- rig/bone references and surface metadata;
- palette, camera, look, timeline, water, atmosphere, and environment settings.

The base row is compact, but the complete world can contain many parallel typed arrays. Toolkit mutation APIs exist to keep covariance, color, metadata, and changed-row tracking consistent.

### Animation stage

`K.stage(world)` adds:

- an ordered system list;
- a normalized stage clock;
- a copy of the base splat data;
- a 512-splat-row dirty bitmap;
- a painter queue;
- rigs, sockets, pools, and interaction dispatch.

Without shared time domains, the stage clamps individual deltas to 0.05 seconds. Reproducible simulation therefore requires fixed forward steps, not arbitrary render-frame deltas.

The browser renderer can upload only changed 512-splat rows. Passing `changedRows: []` explicitly means no base-world rows changed; omitting the field requests a full upload.

### Coordinate and unit conventions

Integration code must preserve several conventions:

- world geometry is generally Y-up;
- raster and screen coordinates are top-left based;
- image/UV `(0,0)` is commonly the top-left edge, with texel centers at half-integers;
- grid arrays are commonly X-fastest, then Y, then Z;
- time ranges and sample windows are usually half-open;
- audio addresses are zero-based samples;
- clip pose rotations are commonly degrees, while matrix and many geometry rotations use radians.

Contact systems also use different normal directions and clocks: contact marks use interface time, caused marks use rest-space geometry, contact exciters use audio-sample time, and conditional weather distinguishes authored seconds from committed ticks. Cross-system integration requires explicit conversion rather than reusing records blindly.

These conventions are documented per module, but there is no single universal units system for every scene quantity.

## Feature-domain analysis

### 1. Geometry, procedural generation, and surfaces

**Purpose.** Author geometry as SDFs, meshes, curves, atlases, and procedural fields, then bake or export it.

**Main APIs.**

- Core sculptor: `ball`, `box`, `lathe`, `torus`, `tube`, `rock`, `ground`, joins, cuts, shells, warps, extrusion, revolution, and mesh import.
- `KIT.procedural`: noise, fields, sampling, terrain, watersheds, routes, shape grammars, tiling, growth, fracture, construction, materials, and dual-surface extraction.
- Retained mesh topology: polygon rings, shared edges, face-corner UVs, stable element IDs, and derived render triangles.
- Curves: families, arc-length sampling, closest-point queries, splats, ribbons, subdivision, recursive curves, and quaternion interpolation.
- Surface systems: paint, decals, brushwork, engraving, stippling, mosaics, relief, textiles, and topological carriers.

**Representative guides.**

- [Procedural primitives](../docs/procedural.md)
- [Mesh topology](../docs/mesh-topology.md)
- [Mesh UV](../docs/mesh-uv.md)
- [Curve analysis](../docs/curve-analysis.md)
- [Surface materials](../docs/surface-materials.md)
- [Textured surfaces](../docs/textured-surfaces.md)

**Important limits.**

- Implicit/meshing detail is bounded by sampling resolution; thin features and singular/nonmanifold intersections can be missed.
- Several surface projections have seams or singularities and require art direction.
- Retained paint and material correspondence can require recapture after major topology or UV changes.
- Procedural work is usually governed by explicit cell, sample, vertex, and work budgets.

### 2. Pixel art, materials, optics, and rendering

**Purpose.** Resolve the scene into a native art grid, apply materials and optics, stabilize the result, and export diagnostic or final images.

**Main APIs.**

- `PixelLook`, palette ramps, tone/stipple, dithering, remaps, curves, LUTs, and color stacks.
- Surface finish layers, custom footprints, edge sprites, detail budgets, stable detail, and stable transparency.
- PBR materials, OpenPBR contracts, typed material channels, and editable material graphs.
- Reflections, water, atmosphere, clouds, fog, lighting, shadows, and bounce probes.
- Render graph, mixed-resolution composition, render grids, deep compositing, diagnostic buffers, and shot review.

**Representative guides.**

- [Tone and stipple](../docs/pixel-look.md)
- [Art-pixel passes](../docs/art-passes.md)
- [Shared PBR materials](../docs/pbr-materials.md)
- [Editable material graph](../docs/editable-material-graph.md)
- [Scene optics](../docs/scene-optics.md)
- [Render graph](../docs/render-graph.md)
- [Standard render comparison suite](../docs/render-suite.md)

**Important limits.**

- CPU and WebGL share inputs and selected algorithms, not a single raster pipeline.
- WebGL scene palette resolve uses the first 64 swatches; headless can resolve a larger authored palette.
- WebGL analytic fog supports a bounded number of volumes and omits some shaped density, cutout, regional, and coupled water/air behavior.
- `no-known-differences` in the compatibility report does not mean pixel equality.
- Advanced OpenPBR transport and material controls include stylized or approximate paths; they are not a complete spectral transport solver.

### 3. Animation, characters, and motion

**Purpose.** Drive packed splats through clips, rigs, procedural bodies, constraints, deformation, and reviewable animation workflows.

**Main APIs.**

- `K.rig`, `K.puppet`, `K.creature`, `K.character`.
- `K.anim`: clips, easing, layers, machines, faces, paths, steering, tracks, and support.
- Deformation maps, skinning, XPBD cloth/hair/rope, destruction, rubble, and material solvers.
- Motion matching, retargeting, motion layers, Motion FX, Motion Review, authored contacts, pose correctives, and the headless animation timeline.

**Representative guides.**

- [Animation events](../docs/animation-events.md)
- [Animation timeline](../docs/animation-timeline.md)
- [Motion review](../docs/motion-review.md)
- [Motion retargeting](../docs/motion-retarget.md)
- [Authored contacts](../docs/authored-contacts.md)
- [Cloth review](../docs/cloth-review.md)

**Important limits.**

- Bound puppet playback is generally forward-only; backward seeking requires reset or an appropriate snapshot.
- Many systems need matching topology, stable row identity, or retained rest data.
- Retargeting and contact solving still require visual review for strongly different proportions or ambiguous grips.

### 4. World simulation, agents, and story

**Purpose.** Advance declarative fixed-tick worlds with typed systems, commands, events, queries, checkpoints, and replay.

**Main runtime pieces.**

- Versioned world manifests and registered operator revisions.
- Typed inputs/outputs, physical quantities, contracts, and multi-rate schedules.
- Transactional commands, conservative transfer accounts, and deterministic event envelopes.
- Queries over one published revision, with explicit `ok`, `missing`, `outside`, `dry`, or `unavailable` states.
- Immutable checkpoints, forks, run records, replay verification, and first-divergence debugging.
- Node and browser workers for eligible deterministic partitions.

**Built-in domain breadth includes:**

- shallow/thermal/enclosed water, pipes, ventilation, power, logistics, and construction;
- mechanics, support, navigation, crowds, formations, reservations, and agent orders;
- boarding, carrying, portals/place travel, targeted interactions, puzzles, boundary conditions, branched domains, and discretization;
- material cells, bonds, fracture, deformables, contact effects, sediment, and atmosphere;
- facts, knowledge, beliefs, memories, relationships, obligations, and site history;
- incidents, questlets, arcs, casting, commitments, handoffs, settlement, and cleanup.

**Representative guides.**

- [Headless worlds](../docs/headless-worlds.md)
- [Simulation models](../docs/simulation-models.md)
- [Simulation checkpoints](../docs/simulation-checkpoints.md)
- [Simulation workers](../docs/simulation-workers.md)
- [First-divergence debugging](../docs/first-divergence.md)
- [Story documents](../docs/story-documents.md)
- [World access](../docs/world-access.md)

**Important limits.**

- Many solvers are intentionally approximate or domain-specific.
- Cohort/aggregate levels preserve selected quantities but suspend individual behavior until detail is reconstructed.
- Portable replay requires compatible implementations, recipes, revisions, and custom systems.
- Worker parallelism does not move commands, transfer settlement, queries, or publication off the host.

### 5. Retained authoring, assets, and interchange

**Purpose.** Preserve editable intent separately from generated buffers and package it for relocation or handoff.

**Main APIs.**

- `KIT.authoring.document`: stable entities, transactions, undo/redo, derived parts, overrides, promotion, suppression, and autosave adapters.
- Scene editor: selection, transforms, materials, modifiers, sculpt tools, mesh topology, tilesets, prefabs, and incremental bakes.
- Pixel editor: indexed documents, layers, cels, selections, palette edits, source bindings, and guarded commits.
- Asset registries and revision manifests with IDs, revisions, and SHA-256 pins.
- Project bundles for dioramas, takes, simulation experiments, and story packs.

**Interchange coverage includes:**

- OBJ, glTF, GLB, raster manifests, and sprite atlases;
- Gaussian PLY, SPZ, GSZ, and Gaussian glTF;
- MaterialX, OpenEXR, texture formats, and optional host AxF adapters;
- scene replay, self-contained HTML embeds, and portable sound packs.

**Representative guides.**

- [Headless scene editor](../docs/scene-editor.md)
- [Native pixel-art authoring](../docs/pixel-art-authoring.md)
- [Project bundles](../docs/project-bundles.md)
- [Asset interchange](../docs/asset-interchange.md)
- [Registered material baking](../docs/registered-material-bake.md)
- [WebGPU graphs and Gaussian import](../docs/webgpu-graphs.md)

**Important limits.**

- Portability does not include arbitrary JavaScript functions, live GPU resources, or unregistered custom operators.
- External group and asset references must retain their pins or bundled files.
- Some format conversions are deliberately lossy and provide strict/reporting modes rather than silent success.

### 6. Audio, music, and live show control

**Purpose.** Treat sound as a first-class authored and runtime system rather than a final export afterthought.

**Main APIs.**

- Native PCM graph operations, mixer, racks, inserts, sends, sidechains, latency compensation, and stems.
- Sample capture/editing, kits, instrument building, slice composition, and sound recipes.
- Music composition, harmony, groove, performance, arrangement, adaptive playback, rehearsal, and critique.
- Spatial audio, acoustic queries, early reflections, room responses, binaural profiles, and directional emitters.
- Web Audio/AudioWorklet playback, MIDI/LTC/Link/timecode, projection mapping, OSC, DMX, and sACN bridging.

**Representative guides.**

- [Audio mixer](../docs/audio-mixer.md)
- [Music production](../docs/music-production.md)
- [Music live adaptive](../docs/music-live-adaptive.md)
- [Spatial audio](../docs/spatial-audio.md)
- [Acoustic queries](../docs/acoustic-queries.md)
- [Live show control](../docs/show-control.md)

**Important limits.**

- Offline and live mixer capability differs; live inserts must satisfy causal and snapshot requirements.
- Acoustics is a bounded three-band, straight-segment, single-path estimator, not full-wave or multipath simulation.
- Live show timing is application-timed, not hardware-genlocked.
- CLAP and external codecs are trusted host-provided native capabilities.
- Audio quality, loudness, DAW interoperability, and device behavior require target-environment review.

### 7. Review, staging, and delivery

**Purpose.** Make changes inspectable and outputs reproducible.

The project includes tools for:

- reference clips, match cuts, subject reframing, silhouette repair, and lighting approval;
- flash/flicker, loop, shimmer, readability, palette, and protected-detail checks;
- shot recipes, take clocks, audiovisual takes, and aligned simulation review;
- parameter sweeps, seed matrices, branch comparison, fixtures, and minimization;
- scene exports, reels, review HTML, APNG/PNG sequences, WAV stems, and optional video.

Representative guides:

- [Shot approval](../docs/shot-approval.md)
- [Render suite](../docs/render-suite.md)
- [Flash and flicker review](../docs/flash-flicker-review.md)
- [Audiovisual takes](../docs/audiovisual-takes.md)
- [Scene publishing](../docs/scene-publishing.md)
- [Simulation performance budgets](../docs/simulation-performance-budgets.md)

## Runtime and backend matrix

| Runtime | Primary role | Important differences |
| --- | --- | --- |
| Node/CPU | Reference authoring, simulation, software rendering, file I/O, review, and delivery. | Broadest documented composition path; many advanced effects are headless-only or differ from WebGL. |
| WebGL 2 | Interactive canvas rendering and browser UI integrations. | Uses a separate GPU pipeline; 64-swatch scene resolve, bounded analytic fog, and explicit compatibility gaps. |
| WebGPU | WGSL compute graphs, Gaussian rendering/streaming, contours, and Pixel Processor. | Not the full Ink scene renderer; secure context/device required; WebGL interop requires explicit readback/upload. |
| Node workers | Parallel eligible fixed-tick systems or graph jobs. | Host retains commands, transfers, queries, and deterministic publication order. |
| Browser workers | Same asynchronous partition model using ES-module workers. | Requires explicit bundle/module URLs and one active advance per run. |
| Web Audio/show | Live sound, capture, timecode, and device control. | Browser permissions, device support, latency, and lack of hardware genlock remain host concerns. |

### Shared rendering contract

`src/render-contract.js` is the authoritative cross-backend input layer. It aligns:

- camera and projection settings;
- animation, camera, sky, and interface clocks;
- palette, tone, curves, LUTs, and color stacks;
- selected material/lit stage rules;
- compatibility diagnostics.

It deliberately does **not** align every raster pass. Known differences include deep compositing, programmable exposure, motional coverage, spatial stage masks, per-pixel staged color, combined surface finishes, live lighting, density-field fog, depth bands, regional fog, volume cutouts, and coupled water/air integration.

Hosts should use `describeRenderFrame`, `renderer.describeFrame`, compatibility reports, and `strictContract` where portable output is required.

## The different graph systems

Several similarly named graph APIs serve different purposes:

| Graph | Purpose |
| --- | --- |
| Procedural/media graph | Portable typed DAG for raster, geometry, animation, audio, simulation, and scene operations. |
| Editable material graph | Versioned authoring document over graph operations, with controls, instances, presets, subgraphs, resources, and output usages. |
| Render graph | Ordered screen-space passes after the scene draw: masks, grades, distortion, composite, history, feedback, and related effects. |
| WebGPU graph | GPU resource DAG of WGSL compute passes with explicit buffers, textures, bindings, and readback. |
| Task graph | CLI execution of native artifact tasks with dependencies, caching, and worker hosting. |

Treating these as interchangeable is a common integration mistake. A material graph can feed a procedural graph or render-graph input, but each has its own execution, validation, clock, and portability rules.

## Time, determinism, and replay

### Three time models

1. **Stage time:** real-time systems, normally clamped per update and suitable for forward playback.
2. **Shared time domains:** independent simulation, animation, camera, and interface clocks, including fixed-step child clocks, pause, rate, freeze, and slow cues.
3. **Take/world time:** exact rational relationships among picture frames, simulation ticks, musical positions, and PCM samples.

The take clock is the correct layer for sample-accurate audiovisual delivery. Presentation seconds alone are not sufficient for compressed-audio, retime, or subframe event work.

### Determinism requirements

Reproducible runs generally require:

- a fixed seed and stable IDs;
- fixed forward steps or a fixed world tick;
- ordered commands and events;
- matching operator/asset revisions;
- the same custom system implementations;
- restoration of matching scene, clock, and simulation checkpoints.

Worker count is a run option, not part of the world definition. The host applies worker results in deterministic order.

### Checkpoints and seeking

- `run.checkpoint()` returns an immutable snapshot.
- Forks reuse unchanged state while keeping independent queues and solver instances.
- Standalone JSON checkpoints and content-addressed block stores are supported.
- Run records can retain submissions, actions, schedules, observations, causal evidence, and ending state.
- `sim verify` replays evidence and reports divergence.
- Block stores are append-only and must travel with their references.
- Backward stage seeking is not implicit; restore state or rebuild the scene.

### Performance governance

The project has explicit budgets for cells, samples, vertices, events, history, voices, queue depth, prepared bytes, work per block, and deadlines. These are valuable contracts, but they are allocation/work limits rather than universal frame-rate guarantees.

Hardware-specific results, such as the M4 Pro table in [world scaling](../docs/world-scaling.md), should be treated as reproduction targets, not portable performance promises.

## Packaging and public API

### Entry points

| Entry | Purpose |
| --- | --- |
| `index.js` | CommonJS package API, bundle generation, toolkit loading, rendering/import/export, and many CLI-backed APIs. |
| `webgl.mjs` | Browser package entry; WebGL renderer plus browser UI, audio, simulation-worker, and re-exported WebGPU/show APIs. |
| `webgpu.mjs` | Specialized WebGPU compute and Gaussian APIs. |
| `show-control.mjs` | Live audio/show control. |
| `cli/ink-studio.js` | Command-line authoring, rendering, simulation, review, and delivery. |

### Build profiles

- **development:** full authoring toolkit.
- **bake:** direct sculpting/baking plus selected rig, material, light, and render modules.
- **playback:** self-contained baked-frame player.

The bake profile is a hard-coded allowlist in `index.js`; changes to module dependencies require corresponding profile review.

### Node loading caveat

`load()` prefers an existing `dist/ink-studio.node.cjs` unless `INK_STUDIO_DEVELOPMENT=1` is set. Installed packages should use the prebuilt file, but source checkouts can silently execute an older bundle.

This is a deliberate packaging optimization with a significant developer-experience side effect: source, tests, docs, and runtime can disagree until the Node artifact is rebuilt.

### API scale

The generated reference reports:

- 12,482 `KIT` API rows;
- 7,301 `KIT.procedural` rows;
- 1,310 `KIT.world` rows;
- 534 Node package rows;
- 609 loaded-toolkit rows;
- 65 WebGL, 12 WebGPU, 14 show-control, and 3 player rows.

Much of the bulk is graph metadata and nested registry content. There are 5,492 bracket-notation API IDs and 753 API family headings.

The reference is useful for discovery, but it does not provide return types, thrown errors, lifecycle contracts, or complete semantic documentation. Those remain in the guides.

## Documentation system

### Strengths

- 571 guides cover workflows, contracts, limits, and runnable examples.
- Guides repeatedly document hard budgets, coordinate systems, ordering rules, and unsupported combinations.
- The public reference is generated from live CLI/API/graph state rather than maintained entirely by hand.
- The generator checks local links and anchors; the reference audit found 17,403 generated Markdown links internally consistent.
- Every built-in graph operation has a runnable example.
- The pixel command schema publishes 23 command variants, 149 definitions, and 31 examples.
- Search combines curated catalog entries, generated API/CLI records, and guide text.

### Weaknesses and inconsistencies

1. **The reference is structural, not semantic.** It has no general return/error/lifecycle model, and 5,988 API rows have no guide link.
2. **Non-finite values serialize incorrectly.** Twelve OpenPBR bounds using `Infinity` or `-Infinity` appear as `number = null` in both Markdown and `index.json`. For example, `KIT.procedural.openPbr.inputs.coat_ior.max` is published as `null` even though the source uses `Infinity`.
3. **Duplicate machine IDs exist.** Three usage IDs each occur three times, differing only by title. Consumers keying solely by `id` can overwrite rows.
4. **Returned-object coverage is hard-coded.** Ten constructed interfaces are sampled; many `node.create*` factories expose only a signature.
5. **Graph descriptions are incomplete.** 187 of 589 operations have no description, and 37 have no guide link.
6. **CLI structure is only partially introspected.** Nine dispatcher families receive structured subcommand records; other nested commands remain raw usage text.
7. **Some guides lack generated backlinks.** `world-access.md` and `world-scaling.md` have no non-guide generated backlinks.
8. **The README has accumulated append-only material.** It contains duplicate mosaic guidance at lines 1349 and 1355, and feature blurbs continue after the License section.
9. **The generated guide index wording overstates the page.** It says titles and headings are indexed, but `guides.md` lists titles; heading data lives in `index.json` and runtime search.
10. **The reference check is platform-sensitive.** It compares exact bytes while Git is configured for CRLF checkout and the generator writes LF.
11. **Some guide/source contracts have drifted.** `docs/contour-ribbons.md:73` says `maxCells` can reach 1,000,000, while `src/kit/p51-contour-ribbons.js:49` rejects values above 500,000. `docs/comparison-views.md:25` says `comparison.measure` returns a bare `Float32Array`, while `src/kit/p23-comparison-views.js:132-137` returns `{w, h, values}`. `docs/curve-splats.md:925-926` also describes the disabled path as a legacy WebGL Gaussian fallback even though the current WebGL renderer has an analytic finite-curve pass.
12. **Two additional API descriptions are imprecise.** `docs/procedural.md:3243-3245` describes the chunk builder arguments positionally, while `src/kit/p26-procedural-chunks.js:109-117` passes one options object containing `signal`, `quality`, `previous`, and `previousQuality`. `docs/materialisation.md:215-216` names attached/airborne statistics, while `src/kit/ks-materialisation.js:11,1205-1208` exposes `home`, `waiting`, `drifting`, `gathering`, `settled`, and `hidden` modes.

The documentation is a major product asset, but it needs a stable information architecture and stronger semantic validation before it can serve as a dependable external API contract.

## Validation and test evidence

Validation was performed on Windows with Node `v24.22.3`.

| Check | Result | Interpretation |
| --- | --- | --- |
| `npm run lint` | Pass (`clean`) | Source comment guard passes. |
| `npm test` | Blocked in `pretest` | `docs:check` reports all 73 generated reference files changed, so unit tests and CLI self-test do not start through the normal script. |
| Newline diagnosis | Platform-specific | 72 generated files match their LF Git blobs exactly; the remaining `index.json` difference comes from CRLF embedded in introspected function signatures. The working tree uses CRLF, `core.autocrlf=true`, and there is no `.gitattributes`. |
| `node scripts/build.js node` | Pass | Rebuilt the ignored Node bundle from current source. |
| Targeted integration tests after rebuild | 16/17 pass | The remaining failure is `EPERM` creating a Windows symlink in `aligned-simulation-review.test.js`. |
| `node cli/ink-studio.js selftest` | All 195 pass | Core math, SDF, rendering, materials, animation, simulation, mesh, and demo checks pass. |
| All build profiles | Pass | Browser, bake, Node, and playback artifacts generated successfully in a temporary directory. |
| Full direct unit suite | Timed out after 20 minutes | The run was terminated before an aggregate pass/fail summary; it is not treated as validation. |

Before rebuilding, direct tests loaded a pre-existing Node bundle from 2026-11-23 and produced many undefined-API/schema failures. Those results were discarded. Rebuilding fixed the sampled failures, confirming that the normal pretest rebuild is essential.

### Test and CI observations

- The repository has 1,232 test files, but the sole GitHub workflow runs selected reference/render tests and selected Chrome smoke tests, not the full suite.
- The full direct suite did not finish within a 20-minute analysis limit, reinforcing the need for CI shards and a faster unit-test entry point.
- CI uses Ubuntu and Node 22; the package claims Node 18 or later, but no Node 18 job is present.
- There is no Windows CI job, which leaves the CRLF docs gate and symlink behavior uncovered.
- `npm test` does not run `npm run lint`.
- Visual baselines are created explicitly with `snap`; no baseline image set is bundled.
- Several browser tests skip unless `INK_TEST_CHROME` is configured.
- The package's `format` script invokes Prettier, but Prettier is not declared as a development dependency.

## Prioritized findings

### 1. High: the documented `npm test` entry point fails on a normal Windows CRLF checkout

**Rule:** reproducible build/test contract.
**Location:** `scripts/reference.js:253-274`, `package.json:35`, missing `.gitattributes`.

The generator writes LF and the checker compares exact bytes. Git converts checked-out files to CRLF, so all generated files appear stale even when content is semantically current. This also blocks the pretest Node rebuild and can make subsequent direct tests execute an old bundle.

**Minimum fix:**

- normalize line endings before comparison, or enforce LF for generated reference files with `.gitattributes`;
- add a Windows CI job;

```js
const normalize = text => text.replace(/\r\n/g, '\n');
const unchanged = normalize(existing) === normalize(generated);
```

### 2. High: source checkouts can silently run a stale prebuilt toolkit

**Rule:** build correctness and developer feedback.
**Location:** `index.js:73-88`, `package.json:35-36`.

When `dist/ink-studio.node.cjs` exists, `load()` uses it regardless of source freshness unless development mode is explicitly enabled. A failed pretest therefore changes the meaning of later direct test runs.

**Minimum fix:**

- make tests load source or rebuild Node before every test process;
- in development checkouts, validate the prebuilt bundle against source mtime/hash;
- provide a platform-neutral unit-test script that does not depend on the docs gate.

### 3. High: full-suite and platform coverage do not match the size of the public surface

**Rule:** risk-based test coverage.
**Location:** `.github/workflows/documentation.yml`, `package.json`.

The project has 1,232 test files, but CI runs a selected subset on one OS and one modern Node version. Windows and Node 18 behavior is not exercised.

**Minimum fix:**

- shard the full unit suite in CI;
- add a Windows lane after fixing the CRLF gate;
- add Node 18 and Node 22 lanes;
- run lint in the same required workflow.

### 4. Medium: generated API data can mislead machine consumers

**Rule:** data correctness and validation.
**Location:** `scripts/reference.js`, `src/kit/paq-openpbr.js:11-48`, `docs/reference/api-kit-procedural-n-s.md`.

`JSON.stringify` converts non-finite numeric bounds to `null`. Duplicate usage IDs and incomplete returned-object samples create additional machine-consumer ambiguity.

**Minimum fix:**

- encode unbounded numeric bounds explicitly or omit them;
- add tests for non-finite values, duplicate IDs, alias targets, and returned-interface coverage;
- give index entries a composite stable key rather than assuming `id` alone is unique.

### 5. Medium: implicit global load order is a fragile dependency system

**Rule:** modularity and build safety.
**Location:** `index.js:25-43`, `src/kit/k0-math.js`, sorted `src/kit/*.js` concatenation.

The toolkit has no central module dependency graph. A renamed or newly added file can execute before the globals it needs. The full bundle also carries side effects that limit tree-shaking.

**Minimum fix:**

- add a build-time dependency/load-order check for required globals;
- document ordering constraints next to `files()`;
- avoid a big-bang module rewrite; improve validation first and split modules only where touched.

### 6. Medium: several central files are too large for safe routine change

**Rule:** cognitive complexity and single responsibility.
**Location:** `cli/ink-studio.js` (6,009 lines), `cli/render.js` (4,363), `cli/pixel-art.js` (3,828), `src/sculpt.js` (3,140), `src/kit/kc-data.js` (2,983), `src/webgl/renderer.mjs` (2,540).

These files combine dispatch, validation, rendering, state, and many feature branches. They are covered by tests, but the cost of understanding a local change is high.

**Minimum fix:**

- split command dispatch and render-pass setup along existing seams;
- avoid unrelated cleanup in feature patches;
- require focused tests for each extracted unit.

### 7. Medium: documentation breadth has outgrown its navigation

**Rule:** maintainability and DRY documentation.
**Location:** `README.md`, `docs/`, `catalog.json`, `docs/reference/`.

There are 571 guides, 16,380 reference entries, 738 unique CLI flags in help, and only 123 curated catalog entries. The README duplicates content and mixes overview with appended feature notes.

**Minimum fix:**

- keep the README as a stable overview and lifecycle guide;
- use the catalog/reference for exhaustive discovery;
- deduplicate appended blurbs and assign ownership to major guide families;
- treat this report as the top-level map rather than rewriting every guide.

### 8. Medium: backend capability differences are documented but not universally enforced

**Rule:** integration safety.
**Location:** `src/render-contract.js`, `src/webgl/renderer.mjs`, `docs/browser-renderer.md`.

The compatibility report is strong, but a host can still request unsupported combinations unless it opts into strict behavior. WebGL's 64-swatch and fog limits can silently alter a delivered look.

**Minimum fix:**

- make export/publish preflight produce a compatibility report by default;
- fail delivery on unsupported combinations when the target backend is known;
- test representative scenes on the actual playback device.

### 9. Low: formatting and type support are not reproducible for consumers

**Rule:** tooling and API usability.
**Location:** `package.json:40`, absence of `*.d.ts`.

Prettier is not installed by the package, and the large JavaScript API has no declaration files. The generated reference partly compensates but does not provide editor-grade types.

**Minimum fix:**

- declare and pin the formatter as a dev dependency;
- if external consumption is intended, publish types for a supported core subset rather than attempting to type all 13,719 reference rows.

### 10. Medium: release policy does not match the API surface

**Rule:** compatibility governance.
**Location:** `package.json` (`private`, `0.1.0`), many `version: 1` portable formats.

The implementation is broad and evolving, while package versioning does not communicate which APIs or formats are stable.

**Minimum fix:**

- define a supported public subset and deprecation policy;
- separate experimental namespaces from stable delivery APIs;
- add compatibility tests for portable format versions before external distribution.

## Operational boundaries and risks

### Trust model

- JavaScript scenes, `ink-studio.config.js`, task recipes, custom graph operations, and CLAP plug-ins execute trusted code.
- They should not be loaded from untrusted users without process/container isolation.
- JSON formats have extensive validation, but validation is not a sandbox for host callbacks or native adapters.

### Portability

- Portable bundles carry data and pinned assets, not arbitrary live functions or GPU handles.
- Custom simulation systems require the same factories during capture and replay.
- A subsystem checkpoint does not necessarily include host actor/camera poses, render history, external clocks, or source assets.
- Checkpoint stores and project bundles must retain referenced files and relative layout.
- Asset conversion can be intentionally lossy; strict mode and receipts are part of the contract.

### Performance

- The full browser bundle is approximately 15 MB raw.
- Stage/world structures can duplicate or retain large typed arrays.
- Explicit work budgets prevent unbounded allocation but do not guarantee real-time performance.
- Worker copy costs can outweigh parallelism for small or tightly coupled systems.
- Hardware-specific benchmark results must be re-measured on target devices.

### Visual and audio fidelity

- CPU/WebGL parity is not exact.
- WebGPU does not cover the full scene feature set.
- Gaussian relighting, material recovery, acoustics, and several solvers are approximations.
- Typography supports a bounded horizontal TrueType subset, not full complex-script shaping.
- FFmpeg, REAPER, CLAP, MaterialX/USD, and audio-device behavior require external validation.

### Maintenance

- The high commit velocity is useful for feature development but increases the chance of generated artifacts, docs, and tests drifting apart.
- The current package is best treated as a source-distributed toolkit until build/test portability and API stability improve.

## Recommended reading path

### If you only read five documents

1. [README: scene lifecycle and splat data](../README.md#scene-lifecycle-and-splat-data)
2. [Browser renderer and shared contract](../docs/browser-renderer.md#shared-rendering-contract)
3. [Procedural primitives](../docs/procedural.md)
4. [Headless worlds](../docs/headless-worlds.md)
5. [Project bundles](../docs/project-bundles.md)

### By role

**Renderer/graphics integrator**

- `README.md` → `docs/browser-renderer.md` → `docs/art-passes.md` → `docs/pixel-look.md` → `docs/surface-materials.md` → `docs/scene-optics.md` → `src/render-contract.js`.

**Technical artist/authoring-tool developer**

- `docs/scene-editor.md` → `docs/pixel-art-authoring.md` → `docs/mesh-topology.md` → `docs/mesh-uv.md` → `docs/material-graph-ports.md` → `docs/project-bundles.md`.

**Simulation developer**

- `docs/headless-worlds.md` → `docs/simulation-models.md` → `docs/simulation-checkpoints.md` → `docs/simulation-workers.md` → `docs/first-divergence.md` → `src/kit/pu2-world-run.js`.

**Audio/AV developer**

- `docs/take-clock.md` → `docs/audio-mixer.md` → `docs/music-production.md` → `docs/spatial-audio.md` → `docs/show-control.md`.

**Story/system designer**

- `docs/story-documents.md` → `docs/agent-orders.md` → `docs/world-access.md` → `docs/portable-story-packs.md` → `docs/story-rehearsal.md`.

## Method and confidence

### Review method

- Read all 571 top-level guides by domain.
- Inventoried and parsed all 73 generated reference files; read the generator, helper scripts, reference tests, and representative API/graph/CLI/schema pages in full.
- Cross-checked major claims against core source, package metadata, build scripts, and CI.
- Ran lint, build, docs freshness, Node self-test, and targeted integration checks.
- Rebuilt the ignored Node bundle before interpreting direct test failures.

### Confidence levels

- **High:** repository structure, package/build model, core data layout, lifecycle ordering, backend contract, and documented format conventions.
- **Medium:** behavior of major subsystems based on guides plus targeted source inspection.
- **Low without further work:** exhaustive API-by-API correctness, pixel parity across drivers, audio quality, external DAW/codec interoperability, hardware performance, and every demo/benchmark result.

### Not checked

- Every graph operation or CLI flag was not executed.
- No full browser/GPU visual comparison, audio listening test, DAW round trip, CLAP run, or hardware calibration was performed.
- No security penetration test or exhaustive numerical validation was performed.
- The untracked `game/` directory was left untouched.

The report is an architecture and maintainability analysis, not a certification that every documented feature works identically in every environment.
