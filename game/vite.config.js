import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('./src', import.meta.url));
const virtualId = '\0yomi-game.js';
const files = [
  'config.js',
  'asset-manifest.js',
  'asset-data.js',
  'store.js',
  'i18n.js',
  'settings.js',
  'render.js',
  'math.js',
  'assets.js',
  'font.js',
  'splat2d.js',
  'audio.js',
  'data.js',
  'world.js',
  'fx.js',
  'gibs.js',
  'entities.js',
  'player.js',
  'bosses.js',
  'game.js',
  'ui.js',
  'main.js'
];

export default defineConfig({
  root,
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
    // The embedded model payload is about 8.3 MB; this game intentionally builds as one chunk.
    chunkSizeWarningLimit: 10000
  },
  server: { host: true },
  preview: { host: true },
  plugins: [{
    name: 'yomi-classic-script-bundle',
    resolveId(id) {
      if (id === '/@yomi-game.js') return virtualId;
    },
    load(id) {
      if (id !== virtualId) return;
      for (const file of files) this.addWatchFile(resolve(root, file));
      return files.map(file => readFileSync(resolve(root, file), 'utf8')).join('\n');
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return {
          html: html.replace(/<script src="[^"]+"><\/script>/g, ''),
          tags: [{ tag: 'script', attrs: { type: 'module', src: '/@yomi-game.js' }, injectTo: 'body' }]
        };
      }
    }
  }]
});
