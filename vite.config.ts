import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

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
      if (!wasm) this.error('o wasm da fisica sumiu: rever a lista de adiantados em vite.config.ts')
      const asked = JSON.stringify(['./assets/data/portfolio.json', `./${wasm}`])
      return [
        { tag: 'script', children: `window.__ahead=Object.fromEntries(${asked}.map(n=>{const u=new URL(n,document.baseURI).href,a=fetch(u);a.catch(()=>{});return[u,a]}))`, injectTo: 'head-prepend' as const },
        ...chunk('boot'),
        ...chunk('world'),
        ...['solids', 'veils', 'weather', 'life', 'wings', 'progress', 'happenings', 'shores'].flatMap((name) => chunk(name, { fetchpriority: 'low' }))
      ]
    }
  }
})

const marks = () => {
  const root = path('./public/assets')
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map(({ parentPath, name }) => join(parentPath, name))
  const mark = (file: string) => createHash('sha1').update(readFileSync(file)).digest('base64url').slice(0, 6)
  return Object.fromEntries(files.map((file) => [relative(root, file).replaceAll('\\', '/'), file] as const).filter(([name]) => !/^(fonts|data|audio)\//.test(name)).map(([name, file]) => [name, mark(file)]))
}

export default defineConfig(({ command }) => ({
  base: './',
  define: command === 'build' ? { 'import.meta.env.VITE_MARKS': JSON.stringify(marks()) } : {},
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
}))
