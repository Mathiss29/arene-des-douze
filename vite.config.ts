import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Phaser allégé (src/phaserLeger.js) : on part des sources de Phaser, dont les options se choisissent par des drapeaux
// `typeof WEBGL_RENDERER`… (remplacés par Webpack chez Phaser). On fait le même remplacement, au build et en dév.
const DRAPEAUX: Record<string, boolean> = {
  WEBGL_RENDERER: true, CANVAS_RENDERER: true, FEATURE_SOUND: true, WEBGL_DEBUG: false, PLUGIN_CAMERA3D: false, PLUGIN_FBINSTANT: false,
};
// « if (typeof WEBGL_RENDERER) { … } » devient un simple bloc « { … } » (un require sous condition serait mal converti par Rollup),
// et un bloc du haut du fichier qui ne fait que des « var x = require(…) » perd ses accolades (sinon la minification perd la variable).
const drapeauxPhaser = (code: string) => code
  .replace(/if \(typeof (WEBGL_RENDERER|CANVAS_RENDERER|FEATURE_SOUND)\)(\s*\{)/g, '$2')
  .replace(/^\{((?:\s*var \w+ = require\('[^']+'\);)+)\s*\}/gm, '$1')
  .replace(/typeof (WEBGL_RENDERER|CANVAS_RENDERER|FEATURE_SOUND|WEBGL_DEBUG|PLUGIN_CAMERA3D|PLUGIN_FBINSTANT)\b/g, (_, d) => String(DRAPEAUX[d]));
const estPhaser = (id: string) => /node_modules[\\/]phaser[\\/]src[\\/].*\.js$/.test(id);

// Les planches (AVIF) sont sur le R2 de Diablofus, qui n'autorise en CORS que diablofus.com et mathiss29.github.io.
// En dév, Vite les relaie sous /r2 (même origine, donc pas de CORS). En ligne, le build lit VITE_ASSETS_URL.
export default defineConfig({
  base: './',
  resolve: { alias: [{ find: /^phaser$/, replacement: fileURLToPath(new URL('./src/phaserLeger.js', import.meta.url)) }] },
  plugins: [{ name: 'drapeaux-phaser', enforce: 'pre', transform: (code, id) => (estPhaser(id) ? drapeauxPhaser(code) : undefined) }],
  optimizeDeps: {
    esbuildOptions: {
      plugins: [{
        name: 'drapeaux-phaser',
        setup: (b) => b.onLoad({ filter: /node_modules[\\/]phaser[\\/]src[\\/].*\.js$/ }, async (a) => ({
          contents: drapeauxPhaser(await (await import('node:fs/promises')).readFile(a.path, 'utf8')), loader: 'js',
        })),
      }],
    },
  },
  build: {
    target: 'es2022',
    // Phaser à part : il ne change presque jamais, le navigateur le garde en cache d'une mise en ligne à l'autre ;
    // seul le code du jeu (bien plus petit) est retéléchargé après une mise à jour.
    chunkSizeWarningLimit: 1500,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/phaser') ? 'phaser' : undefined) } },
  },
  server: {
    proxy: {
      '/r2': {
        target: 'https://assets.diablofus.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/r2/, ''),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
