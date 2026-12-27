import { Field } from '../src/wings/beasts/field.ts'
import { BREU_BONES, BreuBody } from '../src/wings/beasts/breu/body.ts'
import { Canvas, MOODS, assets, openStudio, paintFlock, sheet } from './dragoes.raster.mjs'

const args = process.argv.slice(2)
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const [width, height] = flag('size', '400x300').split('x').map(Number)
const cols = Number(flag('cols', 6))
const chosen = MOODS[flag('mood', 'dia')]
const mood = { ...chosen, sun: [-Math.abs(chosen.sun[0]), chosen.sun[1], -Math.abs(chosen.sun[2])], sea: flag('mood', 'dia') === 'noite' ? [0.05, 0.07, 0.2] : [0.72, 0.62, 0.42] }
const studio = await openStudio()
const field = await Field.open(assets, { height: () => -50, water: () => 0 })
const floor = () => 0
const ground = (wish, more) => ({
  still: true,
  run(one, dt, t) {
    Object.assign(one.wish, { stand: 1, power: 0, crouch: 0.1 }, wish)
    more?.(one, dt, t)
    one.walk(dt, floor)
  }
})
const face = (x, y, z) => (one, dt) => one.look(x, y, z, dt)

export const SCENES = {
  voa: { frames: 6, every: 0.18, view: [-48, 14, 17], run: (one, dt) => { one.wish.power = 0.95; one.ahead(dt) } },
  voafrente: { frames: 6, every: 0.18, view: [-12, 6, 17], run: (one, dt) => { one.wish.power = 0.95; one.ahead(dt) } },
  plana: { frames: 3, every: 0.4, view: [-140, 24, 18], run: (one, dt) => { one.wish.power = 0.12; one.ahead(dt) } },
  baixo: { frames: 3, every: 0.4, view: [150, -38, 18], run: (one, dt) => { one.wish.power = 0.2; one.wish.stars = 1; one.ahead(dt) } },
  mergulha: { frames: 3, every: 0.3, view: [-60, 10, 14], run: (one, dt) => { Object.assign(one.wish, { power: 0, tuck: 1, hunt: 1 }); one.ahead(dt) } },
  freia: { frames: 3, every: 0.3, view: [-30, 4, 16], run: (one, dt) => { Object.assign(one.wish, { power: 0.8, flare: 1 }); one.ahead(dt) } },
  parado: { frames: 2, every: 0.8, view: [-40, 9, 11], ...ground({}, face(-6, 2, -12)) },
  lado: { frames: 2, every: 0.8, view: [-90, 4, 13], ...ground({}, face(0, 2, -12)) },
  senta: { frames: 2, every: 0.8, view: [-50, 8, 11], ...ground({ sit: 1, perk: 1, tilt: 0.35, pupil: 1 }, face(-9, 2, -9)) },
  deita: { frames: 2, every: 0.8, view: [-50, 14, 11], ...ground({ lie: 1 }, face(-9, 1, -9)) },
  dorme: { frames: 2, every: 1.5, view: [-60, 22, 11], ...ground({ lie: 1, curl: 1, lids: 1, perk: -0.4, droop: 0.4 }, (one, dt) => one.gaze.aim(one.flyer.yaw + 2.2, -0.35, 2, 1, dt)) },
  dormea: { frames: 2, every: 1.5, view: [-60, 16, 13], ...ground({ lie: 1, curl: 0.85, lids: 1, perk: -0.3, droop: 0.6, night: 1, stars: 1, glow: 0.5 }, (one, dt) => one.gaze.aim(one.flyer.yaw + 2.2, -0.35, 2, 1, dt)) },
  dormeb: { frames: 2, every: 1.5, view: [-60, 16, 13], ...ground({ lie: 1, curl: 0.85, lids: 1, perk: -0.3, droop: 0.6, night: 1, stars: 1.2, wrap: 0.35, glow: 0.5 }, (one, dt) => one.gaze.aim(one.flyer.yaw + 2.2, -0.35, 2, 1, dt)) },
  dormec: { frames: 2, every: 1.5, view: [-60, 16, 13], ...ground({ lie: 1, curl: 0.85, lids: 1, perk: -0.3, droop: 0.6, night: 1, stars: 1.2, spread: 0.45, glow: 0.7 }, (one, dt) => one.gaze.aim(one.flyer.yaw + 2.2, -0.35, 2, 1, dt)) },
  dormed: { frames: 2, every: 1.5, view: [-60, 16, 13], ...ground({ lie: 1, curl: 0.5, lids: 1, perk: -0.3, droop: 0.6, night: 1, stars: 1.2, spread: 0.8, glow: 0.7 }, (one, dt) => one.gaze.aim(one.flyer.yaw + 2.2, -0.35, 2, 1, dt)) },
  brinca: { frames: 2, every: 0.24, view: [-56, 10, 12], ...ground({ bow: 1, wag: 1, perk: 1, pupil: 1.1, grin: 1, jaw: 0.3 }, face(-7, 1.4, -12)) },
  espreita: { frames: 2, every: 0.5, view: [-46, 8, 11], ...ground({ crouch: 1.1, hunt: 1, wag: 0.3 }, face(-7, 1, -12)) },
  costas: { frames: 2, every: 0.4, view: [-50, 30, 14], ...ground({ over: 1, squint: 1, grin: 1 }, face(-8, 1, -8)) },
  abre: { frames: 2, every: 0.5, view: [-22, 6, 15], ...ground({ spread: 1, stars: 1, slant: 0.6, jaw: 0.7, snarl: 0.7, rear: 0.4 }, face(-4, 3, -12)) },
  embrulha: { frames: 6, every: 0.07, warm: 0.4, view: [-46, 10, 13], run: (one, dt, t) => { Object.assign(one.wish, { power: 0.2, wrap: 1, night: 1, stars: 1 }); one.ahead(dt) } },
  casulo: { frames: 1, every: 0.07, warm: 2, view: [-46, 10, 13], run: (one, dt) => { Object.assign(one.wish, { power: 0.2, wrap: 1, night: 1, stars: 1, lids: 1 }); one.ahead(dt) } },
  casulof: { frames: 1, every: 0.07, warm: 2, view: [-8, 14, 13], run: (one, dt) => { Object.assign(one.wish, { power: 0.2, wrap: 1, night: 1, stars: 1, lids: 1 }); one.ahead(dt) } },
  casulol: { frames: 1, every: 0.07, warm: 2, view: [-90, 0, 13], run: (one, dt) => { Object.assign(one.wish, { power: 0.2, wrap: 1, night: 1, stars: 1, lids: 1 }); one.ahead(dt) } },
  costaslado: { frames: 2, every: 0.4, view: [-95, 7, 12], ...ground({ over: 1, squint: 1, grin: 1 }, face(-8, 1, -8)) },
  galopa: { frames: 6, every: 0.1, view: [-80, 6, 13], still: true, run: (one, dt) => { Object.assign(one.wish, { stand: 1, power: 0, perk: 0.4, grin: 0.8 }); one.flyer.spot[2] -= dt * 15; one.gallop(dt, floor, 15); one.ahead(dt) } },
  anda: { frames: 6, every: 0.18, view: [-70, 8, 12], still: true, run: (one, dt) => { Object.assign(one.wish, { stand: 1, power: 0 }); one.flyer.spot[2] -= dt * 2.4; one.walk(dt, floor); one.ahead(dt) } },
  sacode: { frames: 6, every: 0.14, warm: 1, view: [-40, 9, 11], ...ground({}, (one, dt, t) => { if (t === 0) one.shake(); one.ahead(dt) }) },
  carrega: { frames: 6, every: 0.14, view: [-46, 9, 11], ...ground({ fork: 1, slant: 0.8, hunt: 0.6, crouch: 0.5, glow: 1, spread: 0.6 }, (one, dt, t) => { one.charge = Math.min(1, t / 0.7); one.look(-9, 3, -14, dt) }) }
}

const swims = (deep, wish = {}) => ({
  still: true,
  run(one, dt) {
    Object.assign(one.wish, { stand: 1, lie: 1, power: 0, perk: 1, pupil: 1, grin: 0.8, wag: 1 }, wish)
    const under = () => -deep
    one.flyer.spot[2] -= dt * 9
    one.plant(under)
    one.walk(dt, under)
    one.look(one.flyer.spot[0] - 14, 2.5, one.flyer.spot[2] + 4, dt)
  }
})
for (const deep of [0.4, 0.8, 1.2, 1.6]) {
  SCENES[`nada${deep * 10}`] = { frames: 1, every: 0.2, view: [-50, 12, 12], ...swims(deep) }
  SCENES[`nadatras${deep * 10}`] = { frames: 1, every: 0.2, view: [-160, 9, 14], ...swims(deep) }
}

const images = []
for (const name of (args[0] ?? 'voa').split(',')) {
  const { frames, every, view, run, still = false, warm = 2.2 } = SCENES[name]
  const one = new BreuBody(field, studio.stage.bones('breu', BREU_BONES))
  one.dark = flag('mood', 'dia') === 'noite' ? 1 : 0
  one.flyer.place(0, still ? 1.7 : 0, 0, 0)
  if (still) {
    one.settle(1)
    one.plant(floor)
  }
  const tick = (dt, t) => {
    one.easy()
    run(one, dt, t)
    one.update(dt)
  }
  if (warm) for (let t = 0; t < warm; t += 1 / 60) tick(1 / 60, name === 'carrega' ? 0 : -1)
  for (let f = 0; f < frames; f++) {
    if (f) for (let k = 0, n = Math.round(every * 60); k < n; k++) tick(1 / 60, (f - 1) * every + k / 60)
    else if (name === 'sacode') tick(1 / 60, 0)
    const canvas = new Canvas(width * 2, height * 2, mood)
    canvas.sea = still ? 0 : null
    const [yaw, pitch, away] = view
    const at = [one.flyer.spot[0], one.flyer.spot[1] + 0.3, one.flyer.spot[2]]
    const a = (yaw * Math.PI) / 180 - one.flyer.yaw
    const e = (pitch * Math.PI) / 180
    const eye = [at[0] + Math.sin(a) * Math.cos(e) * away, at[1] + Math.sin(e) * away, at[2] - Math.cos(a) * Math.cos(e) * away]
    canvas.look(eye, at, Number(flag('fov', 44)))
    studio.camera.position.set(...eye)
    studio.stage.begin()
    studio.stage.sight.sees = () => true
    one.show(studio.stage)
    paintFlock(canvas, studio)
    studio.stage.end()
    images.push(await canvas.image(0.5))
  }
}
await sheet(images, cols, flag('out', 'notes/breu/pose.jpg'))
process.exit(0)
