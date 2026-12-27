import { registerHooks } from 'node:module'
import './dragoes.hook.mjs'

const shared = new URL('../shared/', import.meta.url).href

registerHooks({
  resolve(name, context, next) {
    if (name.startsWith('@shared/')) return { url: shared + name.slice(8), format: 'json', importAttributes: { type: 'json' }, shortCircuit: true }
    return next(name, context)
  }
})
