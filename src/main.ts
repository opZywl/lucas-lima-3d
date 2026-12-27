import { again } from './core/net'
import { Sketch } from './opening/sketch'

const canvas = document.querySelector('canvas')!
const query = new URLSearchParams(location.search)
const sketch = query.has('go') ? null : new Sketch(matchMedia('(prefers-reduced-motion: reduce)').matches)
if (sketch) canvas.after(sketch.element)

try {
  const { boot } = await again(() => import('./boot'))
  await boot({ canvas, query, sketch })
} catch (error) {
  console.error(error)
  const retry = document.createElement('button')
  retry.className = 'lost'
  retry.textContent = /^pt/i.test(navigator.language) ? 'A conexão caiu. Tentar de novo' : 'The connection dropped. Try again'
  retry.onclick = () => location.reload()
  document.querySelector('#ui')!.append(retry)
}
