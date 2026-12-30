import { again, reachable } from './core/net'
import { offer } from './core/rescue'
import { Sketch } from './opening/sketch'

const RENEWED = 'lucas-lima-3d:renewed'
const ENTRY = 'lucas-lima-3d:entry'
const canvas = document.querySelector('canvas')!
const query = new URLSearchParams(location.search)
const first = () => {
  try {
    const before = sessionStorage.getItem(RENEWED)
    sessionStorage.setItem(RENEWED, '1')
    return !before
  } catch {
    return false
  }
}
try {
  sessionStorage.removeItem(ENTRY)
} catch {}

const sketch = query.has('go') ? null : new Sketch(matchMedia('(prefers-reduced-motion: reduce)').matches)
if (sketch) canvas.after(sketch.element)

try {
  const { boot } = await again(() => import('./boot'))
  await boot({ canvas, query, sketch })
} catch (error) {
  console.error(error)
  if (first() && (await reachable())) location.reload()
  offer('The connection dropped. Try again', 'A conexão caiu. Tentar de novo')
}
