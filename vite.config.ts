import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: {
    assetsInlineLimit: 500000,
    cssCodeSplit: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  server: { proxy: { '/ws': { target: 'ws://localhost:3000', ws: true } } },
})
