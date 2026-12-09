// render.js - render creature-1 from several angles into ../out
//
// Run from anywhere:
//   node project/creature-1/script/render.js
//   node project/creature-1/script/render.js 256    (custom square size)
//
// Each view is written as project/creature-1/out/creature-1-<view>.png
// using the ink-studio CLI and the CPU renderer.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const here = __dirname;
const project = path.resolve(here, '..');
const root = path.resolve(project, '..', '..');
const cli = path.join(root, 'cli', 'ink-studio.js');
const scene = path.join(project, 'creature-1.js');
const out = path.join(project, 'out');
const size = String(Number(process.argv[2]) || 512);

fs.mkdirSync(out, { recursive: true });

const views = [
  { name: 'front', yaw: 0 },
  { name: 'three-quarter', yaw: Math.PI / 4 },
  { name: 'side', yaw: Math.PI / 2 },
  { name: 'back', yaw: Math.PI }
];

for (const view of views) {
  const file = path.join(out, `creature-1-${view.name}.png`);
  execFileSync(process.execPath, [
    cli, 'render', scene,
    '--colored',
    '--ortho', 'on',
    '--px', '2',
    '--zoom', '1.6',
    '--target', '0,1.65,-0.15',
    '--yaw', String(view.yaw),
    '--w', size, '--h', size,
    '--out', file
  ], { cwd: root, stdio: 'inherit' });
}
