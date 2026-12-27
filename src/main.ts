import { again } from './core/net'
import { Sketch } from './opening/sketch'

const canvas = document.querySelector('canvas')!
const query = new URLSearchParams(location.search)
const sketch = query.has('go') ? null : new Sketch(matchMedia('(prefers-reduced-motion: reduce)').matches)
if (sketch) canvas.after(sketch.element)
const { boot } = await again(() => import('./boot'))
await boot({ canvas, query, sketch })
