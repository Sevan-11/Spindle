import { defineConfig } from 'vite';

// Multi-chunk build with relative base ('./') for clean GitHub Pages subpath hosting
// and long-lived browser caching of the Three.js vendor chunk separately from game code.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'three-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
