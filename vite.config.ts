import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  base: './',
  resolve: { alias: { '@': path('./src'), '@shared': path('./shared') } },
  build: {
    target: 'es2023',
    assetsInlineLimit: 2048,
    chunkSizeWarningLimit: 4000,
    license: { fileName: 'licenses.md' }
  },
  server: {
    port: 5199,
    strictPort: true,
    hmr: false,
    watch: { ignored: ['**/assets-src/**', '**/blender/**', '**/notes/**', '**/dist/**', '**/public/**'] }
  },
  preview: { port: 5198, strictPort: true }
})
