import { defineConfig, type Plugin } from 'vite'
import { fileURLToPath } from 'node:url'

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const PACKED = /\{module_or_path:\w+\.toByteArray\("[A-Za-z0-9+/=]+"\)\.buffer\}/

const rapier = (): Plugin => ({
  name: 'rapier-stream',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    if (!/rapier3d-compat[\\/]dist[\\/]rapier\.mjs$/.test(id.split('?')[0])) return
    if (!PACKED.test(code)) this.error('o pacote da fisica mudou: rever a troca do wasm em vite.config.ts')
    return { code: `import { streamed } from ${JSON.stringify(path('./src/physics/stream.ts'))}\n${code.replace(PACKED, '{module_or_path:streamed()}')}`, map: null }
  }
})

const ahead = (): Plugin => ({
  name: 'ahead',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(_, { bundle }) {
      const files = Object.values(bundle ?? {})
      const world = files.find((file) => file.type === 'chunk' && file.name === 'world')?.fileName
      const wasm = files.find((file) => file.fileName.includes('rapier') && file.fileName.endsWith('.wasm'))?.fileName
      return [
        ...(world ? [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${world}` }, injectTo: 'head' as const }] : []),
        ...(wasm ? [{ tag: 'link', attrs: { rel: 'preload', as: 'fetch', type: 'application/wasm', crossorigin: true, href: `./${wasm}` }, injectTo: 'head' as const }] : [])
      ]
    }
  }
})

export default defineConfig({
  base: './',
  plugins: [rapier(), ahead()],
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
    watch: { ignored: ['**/assets-src/**', '**/blender/**', '**/notes/**', '**/dist/**', '**/tools/**'] }
  },
  preview: { port: 5198, strictPort: true }
})
