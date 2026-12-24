import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: false,
  server: {
    host: '127.0.0.1',
    fs: { deny: ['**/.git/**', '**/.local/**', '**/.env*', '**/*.{crt,pem}'] },
    watch: { ignored: ['**/.local/**', '**/delivery/**', '**/test-results/**'] },
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    modulePreload: mode === 'offline' ? false : { polyfill: false },
    // The compat build carries the full 3 MB WASM binary as base64. Keep it independently cacheable.
    chunkSizeWarningLimit: 4400,
    rolldownOptions: {
      output: {
        codeSplitting:
          mode === 'offline'
            ? false
            : {
                groups: [
                  { name: 'physics', test: /node_modules[\\/]@dimforge[\\/]rapier3d-compat[\\/]/ },
                  { name: 'three', test: /node_modules[\\/]three[\\/]/ },
                ],
              },
      },
    },
  },
}))
