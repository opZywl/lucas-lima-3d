import { Canvas, MOODS, openStudio, paintFlock, sheet } from './dragoes.raster.mjs'
import { Field } from '../src/wings/beasts/field.ts'
import { assets } from './dragoes.raster.mjs'

const args = process.argv.slice(2)
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const [width, height] = flag('size', '360x270').split('x').map(Number)
const cols = Number(flag('cols', 6))
const chosen = MOODS[flag('mood', 'dia')]
const mood = { ...chosen, sun: [-Math.abs(chosen.sun[0]), chosen.sun[1], -Math.abs(chosen.sun[2])] }
const studio = await openStudio()
const flat = { height: () => -50, water: () => 0 }
const field = await Field.open(assets, flat)
const { TAPES } = await import('./dragoes.tapes.mjs')
const images = []
for (const name of (args[0] ?? 'cruzeiro').split(',')) {
  const tape = TAPES[name]({ studio, field })
  const { frames = cols, every = 0.1, warm = 1, view = [-60, 10, 7], fov = 40 } = tape
  for (let t = 0; t < warm; t += 1 / 60) tape.step(1 / 60, 0)
  for (let f = 0; f < frames; f++) {
    for (let k = 0, n = Math.round(every * 60); k < n; k++) tape.step(1 / 60, f * every + k / 60)
    const canvas = new Canvas(width * 2, height * 2, mood)
    canvas.sea = tape.sea ?? null
    const [yaw, pitch, away] = typeof view === 'function' ? view(f / frames) : view
    const at = tape.at()
    const a = ((yaw * Math.PI) / 180) - (tape.follow === false ? 0 : tape.heading?.() ?? 0)
    const e = (pitch * Math.PI) / 180
    const eye = [at[0] + Math.sin(a) * Math.cos(e) * away, at[1] + Math.sin(e) * away, at[2] - Math.cos(a) * Math.cos(e) * away]
    canvas.look(eye, at, fov)
    studio.camera.position.set(...eye)
    studio.stage.begin()
    studio.stage.sight.sees = () => true
    tape.show(studio.stage)
    paintFlock(canvas, studio)
    studio.stage.end()
    images.push(await canvas.image(0.5))
  }
}
await sheet(images, cols, flag('out', 'notes/dragoes/pose.jpg'))
process.exit(0)
