import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // 拆分 Three 核心、加载器/后处理与动效库，提高浏览器长期缓存命中率并降低单包体积
        manualChunks(id) {
          if (id.includes('node_modules/three/examples')) return 'three-addons';
          if (id.includes('node_modules/three/build')) return 'three-core';
          if (id.includes('node_modules/postprocessing')) return 'postfx';
          if (id.includes('node_modules/gsap') || id.includes('node_modules/lenis')) return 'motion';
          return undefined;
        },
      },
    },
  },
});
