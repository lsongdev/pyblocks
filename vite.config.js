import { defineConfig } from 'vite';
import { readdir, readFile } from 'node:fs/promises';
import { VitePWA } from 'vite-plugin-pwa';

const blocklyMedia = new URL('./node_modules/blockly/media/', import.meta.url);

// Copy Blockly's static media into the offline-capable production bundle.
function offlineAssets() {
  return {
    name: 'offline-assets',
    async generateBundle() {
      for (const file of await readdir(blocklyMedia)) {
        this.emitFile({ type: 'asset', fileName: `blockly-media/${file}`, source: await readFile(new URL(file, blocklyMedia)) });
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    offlineAssets(),
    VitePWA({
      // Let updates wait until all app windows close; never reload an active editor.
      registerType: 'prompt',
      manifest: {
        id: './',
        name: 'PyBlocks',
        short_name: 'PyBlocks',
        description: 'Build MicroPython programs with blocks and connect to your board.',
        start_url: './#/editor',
        scope: './',
        display: 'standalone',
        theme_color: '#55448c',
        background_color: '#f2f1fa',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,gif,cur,mp3,txt}'],
        // Serve the firmware directory on demand, including its notices.
        globIgnores: ['**/node_modules/**/*', 'firmware/**'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: null,
        ignoreURLParametersMatching: [/^utm_/, /^fbclid$/],
      },
    }),
  ],
});
