import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

const shared = new URL('../shared/', import.meta.url).href

registerHooks({
  resolve(name, context, next) {
    if (name.startsWith('@shared/')) return next(shared + name.slice(8), { ...context, importAttributes: { type: 'json' } })
    if (/^\.\.?\//.test(name) && context.parentURL) {
      const url = new URL(name, context.parentURL)
      for (const end of ['.ts', '/index.ts']) if (!existsSync(fileURLToPath(url)) && existsSync(fileURLToPath(url.href + end))) return next(url.href + end, context)
      if (name.endsWith('.json')) return next(name, { ...context, importAttributes: { type: 'json' } })
    }
    return next(name, context)
  }
})
