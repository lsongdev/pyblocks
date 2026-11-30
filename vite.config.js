import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { readdir, readFile } from 'node:fs/promises';
import { VitePWA } from 'vite-plugin-pwa';

// Pin the shared API, not the independently deployed website's current version.
const resizableUrl = 'https://raw.githubusercontent.com/lsongdev/scripts/acc3e822678301b1f8185bd5f1d7385061b3d7ec/dom/resizable.js';
const blocklyMedia = new URL('./node_modules/blockly/media/', import.meta.url);

// Bundle the shared module in standalone builds too, so offline resizing works.
function offlineAssets() {
  return {
    name: 'offline-assets',
    resolveId(id) {
      if (id === 'shared-panel-resizable') return '\0shared-panel-resizable';
    },
    async load(id) {
      if (id !== '\0shared-panel-resizable') return;
      const response = await fetch(resizableUrl);
      if (!response.ok) throw new Error(`Cannot bundle panel resizing: HTTP ${response.status}`);
      const source = await response.text();
      if (!/export\s+function\s+bindSplitter\s*\(/.test(source)) throw new Error('Shared panel resizing module does not export bindSplitter');
      return source;
    },
    async generateBundle() {
      for (const file of await readdir(blocklyMedia)) {
        this.emitFile({ type: 'asset', fileName: `blockly-media/${file}`, source: await readFile(new URL(file, blocklyMedia)) });
      }
    },
  };
}

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      input: {
        home: fileURLToPath(new URL('./index.html', import.meta.url)),
        editor: fileURLToPath(new URL('./editor.html', import.meta.url)),
        projects: fileURLToPath(new URL('./projects.html', import.meta.url)),
      },
    },
  },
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
        start_url: './editor.html',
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
        // Firmware is bundled as static files, fetched on demand, never precached.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Each HTML page is precached separately; do not serve the home page for editor navigation.
        navigateFallback: null,
        // The editor reads id from the real URL; all IDs share its cached HTML.
        ignoreURLParametersMatching: [/^id$/, /^utm_/, /^fbclid$/],
      },
    }),
  ],
});
