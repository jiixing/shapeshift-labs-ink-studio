// cache.js - bake the moebius-desert scene once and write it as JSON, so
// viewer.html can start from the cache instead of rebuilding (see
// analysis/model-caching.md).
//
//   node project/moebius-desert/script/cache.js
//   node project/moebius-desert/script/cache.js --params '{"splatDetail":2}' --out project/moebius-desert/out/moebius-desert-2x.world.json
//
// Default output: project/moebius-desert/out/moebius-desert.world.json (1x).
// The viewer only loads that 1x file; other levels use their own file or the
// live build behind the detail buttons.
const fs = require('node:fs');
const path = require('node:path');
const { encode } = require('./world-json.js');

const root = path.resolve(__dirname, '..', '..', '..');
const studio = require(root);
const kit = studio.load();
const scene = require(path.join(root, 'project/moebius-desert/moebius-desert.js'))(kit);

const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? fallback : process.argv[i + 1];
};
const params = JSON.parse(arg('params', '{}'));
const scale = params.splatDetail ?? 1;
const out = arg('out', path.join(
  root, 'project/moebius-desert/out',
  scale === 1 ? 'moebius-desert.world.json' : `moebius-desert-${scale}x.world.json`
));

const started = Date.now();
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
console.log(`wrote ${out}`);
console.log(`${world.count} splats, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB, baked in ${Date.now() - started} ms`);
