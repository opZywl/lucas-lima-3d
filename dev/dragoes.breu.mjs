import { BREU_BONES, BreuBody } from '../src/wings/beasts/breu/body.ts'
import { Field } from '../src/wings/beasts/field.ts'
import { box, drive, raster } from './corpo.coisas.mjs'
import { Canvas, MOODS, Shadow, assets, hex, openStudio, paintFlock, sheet } from './dragoes.raster.mjs'

const args = process.argv.slice(2)
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const [width, height] = flag('size', '480x340').split('x').map(Number)
const cols = Number(flag('cols', 4))
const chosen = MOODS[flag('mood', 'dia')]
const mood = { ...chosen, sun: [-Math.abs(chosen.sun[0]), chosen.sun[1], -Math.abs(chosen.sun[2])] }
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
const wall = (x, z) => (z > -3.42 && z < -2.42 && Math.abs(x) < 6 ? 3.28 : 0)
const clasp = (wish, more) => ({
  still: true,
  floor: wall,
  things: (out) => box(out, [0, 0, -2.92], [12, 3.28, 1], 0, hex('#d8cfe6')),
  run(one, dt, t) {
    Object.assign(one.wish, { stand: 1, power: 0, crouch: 0.1, slant: 1, squint: 0.4 }, wish)
    more?.(one, dt, t)
    one.walk(dt, wall)
  }
})
const nest = (out) => {
  for (let i = 0; i < 40; i++) {
    const [a, b] = [i, i + 1].map((k) => (k / 40) * Math.PI * 2)
    out.push([[0, 0.02, 0], [Math.sin(a) * 9, 0.02, Math.cos(a) * 9], [Math.sin(b) * 9, 0.02, Math.cos(b) * 9], [0, 1, 0], hex('#b9cbe8'), 0])
  }
}
const sleep = { ...ground({ lie: 1, curl: 1, lids: 1, perk: -0.3, slant: 0.4 }, (one, dt) => one.ahead(dt, 0.4, -0.35, 1.4)), things: nest }
const face = (x, y, z) => (one, dt) => one.look(x, y, z, dt)
const wakes = (one, dt, t) => {
  if (t < 0) {
    sleep.run(one, dt, t)
    return
  }
  const k = Math.min(1, t / 0.85)
  const loud = t < 0.85 ? 0 : Math.min(1, (t - 0.85) / 0.2) * (t > 2.4 ? Math.max(0, 1 - (t - 2.4) / 0.4) : 1)
  Object.assign(one.wish, { stand: 1, power: 0, slant: 1, glow: 1.4 + 0.8 * k, snarl: 1, hunt: 1 }, t < 0.85 ? { spread: 0.15 * k, lie: Math.max(0, 1 - k / 0.7), crouch: 0.9 - 0.8 * k, jaw: 0.3 * k } : { spread: 0.42 * loud + 0.1, cloak: 0.45 * loud, crouch: 0.1, rear: 0.7 * loud, jaw: loud, lean: -0.2 * loud })
  one.look(-9, 1.5, -26, dt, 9)
  one.walk(dt, floor)
}

const CLOAK = { stand: 1, crouch: 0.85, spread: 0.72, cloak: 1, glow: 1.5, slant: 1, squint: 0.4, snarl: 0.55, jaw: 0.08, pupil: 0, perk: -0.2, hunt: 0.7 }
const FALLS = 1.15
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const plunge = (one, dt, t) => {
  const { flyer, wish } = one
  const { spot, velocity } = flyer
  const k = (t + FALLS) / FALLS
  if (k < 0) {
    spot[1] = 48
    one.ahead(dt)
    return
  }
  if (k < 1) {
    const drop = (1 - k) ** 1.7
    const to = [0, 3.07 + 44 * drop, 9 * drop]
    for (let i = 0; i < 3; i++) {
      velocity[i] = (to[i] - spot[i]) / dt
      spot[i] = to[i]
    }
    flyer.speed = Math.hypot(...velocity)
    const brake = smooth(0.36, 0.72, k)
    flyer.pitch += (-0.5 + 0.92 * brake - flyer.pitch) * (1 - Math.exp(-9 * dt))
    Object.assign(wish, { tuck: 1 - brake, power: 0.5 * brake, flare: 1.1 * brake, stand: 1 - k < 0.2 / FALLS ? 1 : 0, glow: 1.6, snarl: 0.6, slant: 1 })
    one.look(-9, 1.5, -26, dt, 8)
    return
  }
  if (!one.down) {
    one.down = true
    velocity.fill(0)
    flyer.speed = 0
    one.plant(floor)
    one.spring(9)
  }
  Object.assign(wish, CLOAK, { crouch: 0, rear: 0.3 })
  one.look(-9, 1.5, -26, dt, 6)
  one.walk(dt, floor)
}

export const SCENES = {
  furo: { frames: 2, every: 0.1, warm: 1.4, view: [-20, 2, 17], aim: [7, 8.5, 0], still: false, from: -0.25, run: plunge },
  desaba: { frames: 20, every: 0.1, warm: 1.4, view: [-44, 5, 40], still: false, from: -0.35, run: plunge },
  voa: { frames: 8, every: 0.2, view: [-48, 10, 46], run: (one, dt) => { one.wish.power = 0.95; one.ahead(dt) } },
  voafrente: { frames: 4, every: 0.4, view: [-14, 4, 46], run: (one, dt) => { one.wish.power = 0.95; one.ahead(dt) } },
  plana: { frames: 2, every: 0.6, view: [-140, 24, 46], run: (one, dt) => { one.wish.power = 0.12; one.ahead(dt) } },
  baixo: { frames: 2, every: 0.6, view: [150, -38, 48], run: (one, dt) => { one.wish.power = 0.2; one.ahead(dt) } },
  mergulha: { frames: 2, every: 0.4, view: [-60, 10, 40], run: (one, dt) => { Object.assign(one.wish, { power: 0, tuck: 1, hunt: 1 }); one.ahead(dt) } },
  freia: { frames: 2, every: 0.5, view: [-30, 4, 46], run: (one, dt) => { Object.assign(one.wish, { power: 0.8, flare: 1 }); one.ahead(dt) } },
  parado: { frames: 2, every: 1.6, view: [-40, 7, 32], ...ground({}, face(-8, 2, -22)) },
  lado: { frames: 2, every: 1.6, view: [-90, 4, 34], ...ground({}, face(0, 3, -30)) },
  capa: { frames: 2, every: 1.6, view: [-34, 6, 30], ...ground({ cloak: 1, crouch: 1, hunt: 0.4 }, face(-4, 1.5, -24)) },
  capafrente: { frames: 2, every: 1.6, view: [-4, 5, 30], ...ground({ cloak: 1, crouch: 1, hunt: 0.4 }, face(0, 1.5, -24)) },
  capalado: { frames: 2, every: 1.6, view: [-90, 5, 32], ...ground({ cloak: 1, crouch: 1, hunt: 0.4 }, face(0, 1.5, -24)) },
  senta: { frames: 2, every: 0.8, view: [-50, 6, 32], ...ground({ sit: 1, perk: 1, tilt: 0.35 }, face(-18, 5, -20)) },
  deita: { frames: 2, every: 0.8, view: [-50, 12, 32], ...ground({ lie: 1 }, face(-18, 2, -20)) },
  dorme: { frames: 2, every: 1.8, warm: 5, view: [-50, 16, 30], ...sleep },
  dormecima: { frames: 1, every: 1.8, warm: 5, view: [0, 86, 34], ...sleep },
  dormefrente: { frames: 1, every: 1.8, warm: 5, view: [-8, 9, 28], ...sleep },
  dormetras: { frames: 1, every: 1.8, warm: 5, view: [120, 14, 30], ...sleep },
  dormerosto: { frames: 2, every: 0.8, warm: 5, view: [-70, 9, 11], aim: [-4.6, 1.2, -1.6], ...sleep },
  acorda: { frames: 12, every: 0.25, warm: 6, view: [-52, 9, 30], still: true, things: nest, run: wakes },
  acordacima: { frames: 12, every: 0.25, warm: 6, view: [-30, 60, 34], still: true, things: nest, run: wakes },
  bracos: { frames: 1, every: 0.8, warm: 3, view: [-3, 3, 26], ...ground({ cloak: 1, crouch: 0, rear: 0.3, slant: 1, snarl: 0.5, hunt: 0.6 }, face(0, 2, -26)) },
  bracoslado: { frames: 1, every: 0.8, warm: 3, view: [-55, 5, 30], ...ground({ cloak: 1, crouch: 0, rear: 0.3, slant: 1, snarl: 0.5, hunt: 0.6 }, face(0, 2, -26)) },
  dobrado: { frames: 1, every: 0.8, warm: 3, view: [-3, 3, 26], ...ground({ slant: 1, snarl: 0.5, hunt: 0.6 }, face(0, 2, -26)) },
  espreita: { frames: 2, every: 0.5, view: [-46, 6, 30], ...ground({ bow: 1, hunt: 1, wag: 0.6, spread: 0.2 }, face(-7, 1, -24)) },
  costas: { frames: 2, every: 0.4, view: [-50, 24, 34], ...ground({ over: 1, squint: 1, grin: 1 }, face(-8, 1, -18)) },
  abre: { frames: 8, every: 0.13, warm: 1.4, view: [-22, 5, 46], ...ground({}, (one, dt, t) => { if (t >= 0) Object.assign(one.wish, { spread: 1, slant: 0.6, jaw: 0.8, snarl: 0.7, rear: 0.4 }); one.look(-6, 3, -30, dt) }) },
  ruge: { frames: 2, every: 0.5, view: [-26, 4, 34], ...ground({ cloak: 1, crouch: 0.6, jaw: 1, snarl: 1, hunt: 1, slant: 0.7 }, face(-4, 2, -24)) },
  galopa: { frames: 8, every: 0.12, view: [-80, 5, 34], still: true, run: (one, dt) => { Object.assign(one.wish, { stand: 1, power: 0 }); one.flyer.spot[2] -= dt * 15; one.gallop(dt, floor, 15); one.ahead(dt) } },
  anda: { frames: 8, every: 0.22, view: [-70, 7, 32], still: true, run: (one, dt) => { Object.assign(one.wish, { stand: 1, power: 0 }); one.flyer.spot[2] -= dt * 3.4; one.walk(dt, floor); one.ahead(dt) } },
  arrasta: { frames: 8, every: 0.25, view: [-60, 7, 32], still: true, run: (one, dt) => { Object.assign(one.wish, { stand: 1, power: 0, cloak: 1, crouch: 0.9 }); one.flyer.spot[2] -= dt * 2.6; one.walk(dt, floor); one.ahead(dt) } },
  sacode: { frames: 6, every: 0.18, warm: 1, view: [-40, 7, 32], ...ground({}, (one, dt, t) => { if (t === 0) one.shake(); one.ahead(dt) }) },
  muro: { frames: 2, every: 0.6, view: [-24, 3, 21], ...clasp({ snarl: 0.8 }, face(-6, 2, -26)) },
  muroperto: { frames: 1, every: 0.6, view: [-38, 8, 10], ...clasp({ snarl: 1 }, face(-6, 2, -26)) },
  punho: { frames: 1, every: 0.6, view: [-30, 4, 7], aim: [-3.7, 9.6, -1.9], ...ground({}, face(-8, 2, -22)) },
  carrega: { frames: 6, every: 0.18, view: [-34, 4, 32], ...ground({ slant: 0.8, hunt: 0.6, crouch: 0.6, glow: 1, cloak: 1 }, (one, dt, t) => { one.charge = Math.min(1, t / 0.9); one.look(-9, 3, -24, dt) }) },
  pousa: { frames: 8, every: 0.2, warm: 1.2, view: [-44, 5, 40], still: false, run: (one, dt, t) => { const k = Math.min(1, Math.max(0, t / 0.9)); one.flyer.spot[1] = 12 + (4.45 - 12) * k; one.flyer.pitch = 0; if (k >= 1 && !one.down) { one.down = true; one.plant(floor); one.spring(6) } Object.assign(one.wish, { power: 0.9 * (1 - k), flare: k < 1 ? 1 : 0, stand: k > 0.75 ? 1 : 0, spread: k > 0.75 && t < 1.3 ? 1 : 0 }); if (one.down) one.walk(dt, floor); else one.plant(floor); one.ahead(dt) } }
}

const images = []
for (const word of (args[0] ?? 'voa').split(',')) {
  const [name, few] = word.split(':')
  const { frames, every, view, run, still = false, warm = 2.4, floor: under = floor, things: around, aim, from = null } = SCENES[name]
  const one = new BreuBody(field, studio.stage.bones('breu', BREU_BONES))
  one.dark = flag('mood', 'dia') === 'noite' ? 1 : 0
  one.flyer.place(0, still ? 4.45 : 0, 0, 0)
  if (still) {
    one.settle(1)
    one.plant(under)
  }
  const tick = (dt, t) => {
    one.easy()
    run(one, dt, t)
    one.update(dt)
    studio.stage.begin()
    studio.stage.sight.sees = () => true
    one.show(studio.stage)
  }
  for (let t = 0; t < warm; t += 1 / 60) tick(1 / 60, from === null ? (name === 'carrega' ? 0 : -1) : from - warm + t)
  const total = Number(few ?? frames)
  for (let f = 0; f < total; f++) {
    if (f) for (let k = 0, n = Math.round(every * 60); k < n; k++) tick(1 / 60, (from ?? 0) + (f - 1) * every + k / 60)
    const canvas = new Canvas(width * 2, height * 2, mood)
    const grounded = still || ['pousa', 'desaba', 'furo'].includes(name)
    canvas.sea = grounded ? 0 : -60
    if (grounded) canvas.floor = hex('#8d8598')
    const [yaw, pitch, away] = view
    const [sx, sy, sz] = one.flyer.spot
    const at = aim ? [sx + aim[0], aim[1], sz + aim[2]] : [sx, grounded ? 4 : sy + 0.3, sz]
    const a = (yaw * Math.PI) / 180 - one.flyer.yaw
    const e = (pitch * Math.PI) / 180
    const eye = [at[0] + Math.sin(a) * Math.cos(e) * away, Math.max(grounded ? 0.8 : -99, at[1] + Math.sin(e) * away), at[2] - Math.cos(a) * Math.cos(e) * away]
    studio.camera.position.set(...eye)
    studio.stage.begin()
    studio.stage.sight.sees = () => true
    one.show(studio.stage)
    const things = []
    if (grounded) drive(things, [sx - 6.5, 0, sz - 11], 2.5)
    around?.(things)
    canvas.shadow = new Shadow(mood.sun, [sx, sy, sz], 24)
    paintFlock(canvas.shadow, studio)
    raster(canvas.shadow, things)
    canvas.look(eye, at, Number(flag('fov', 42)))
    raster(canvas, things)
    paintFlock(canvas, studio)
    studio.stage.end()
    images.push(await canvas.image(0.5))
  }
}
await sheet(images, cols, flag('out', 'notes/corpo/pose.jpg'))
process.exit(0)
