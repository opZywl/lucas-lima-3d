import { registerHooks } from 'node:module'
import './santuario.hook.mjs'

registerHooks({
  resolve(name, context, next) {
    if (name.endsWith('.css')) return { url: 'data:text/javascript,export default 0', shortCircuit: true }
    const found = next(name, context)
    return found.url.startsWith('file:') && found.url.endsWith('.json') ? { ...found, format: 'json', importAttributes: { type: 'json' }, shortCircuit: true } : found
  }
})
