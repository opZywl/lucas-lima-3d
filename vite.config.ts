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
      const seen = new Set<string>()
      const hint = (attrs: Record<string, string | true>) => ({ tag: 'link', attrs, injectTo: 'head' as const })
      const chunk = (name: string, more = {}): ReturnType<typeof hint>[] => {
        const file = files.find((file) => file.type === 'chunk' && file.name === name)
        if (file?.type !== 'chunk') this.error(`o pedaco ${name} sumiu: rever a lista de adiantados em vite.config.ts`)
        const names = [file.fileName, ...file.imports].filter((name) => !seen.has(name) && seen.add(name))
        const styles = names.flatMap((name) => { const part = bundle?.[name]; return part?.type === 'chunk' ? [...(part.viteMetadata?.importedCss ?? [])] : [] }).filter((name) => !seen.has(name) && seen.add(name))
        return [...names.map((name) => hint({ rel: 'modulepreload', crossorigin: true, href: `./${name}`, ...more })), ...styles.map((name) => hint({ rel: 'preload', as: 'style', crossorigin: true, href: `./${name}` }))]
      }
      const wasm = files.find((file) => file.fileName.includes('rapier') && file.fileName.endsWith('.wasm'))?.fileName
      return [
        ...chunk('boot'),
        ...chunk('world'),
        ...(wasm ? [hint({ rel: 'preload', as: 'fetch', type: 'application/wasm', crossorigin: true, href: `./${wasm}` })] : []),
        ...['solids', 'veils', 'weather', 'life', 'wings', 'progress', 'happenings', 'shores'].flatMap((name) => chunk(name, { fetchpriority: 'low' }))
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
