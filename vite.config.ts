import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        // Keep the rendering library cacheable when the personal site changes.
        manualChunks: { 'three-engine': ['three', 'three/addons/environments/RoomEnvironment.js'] },
      },
    },
  },
});
