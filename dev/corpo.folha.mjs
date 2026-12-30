import { Extra } from '../src/wings/draw/extra.ts'
import { CLOSE, FUSE, LOOK, NIGHT, RIM } from '../src/wings/draw/signs.ts'
import { twist } from '../src/wings/draw/turn.ts'
import { Limb, blend, twine, undone } from '../src/wings/beasts/limb.ts'
import { readFileSync } from 'node:fs'
import { attitude, rotate } from '../src/wings/math.ts'
import { Face } from '../src/wings/beasts/breu/face.ts'
import { box, drive, raster } from './corpo.coisas.mjs'
import { Canvas, MOODS, Shadow, hex, openStudio, paintFlock, sheet } from './dragoes.raster.mjs'

const args = process.argv.slice(2)
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const [width, height] = flag('size', '640x480').split('x').map(Number)
const studio = await openStudio()
const { rig } = studio.stage.casts.get('breu').puppet
const bone = (name) => rig.index(name)
if (args.includes('--poses')) Object.assign(rig.tips, JSON.parse(readFileSync(flag('poses'), 'utf8')))
studio.zooBones = Object.fromEntries(studio.stage.zoo.meta.species.breu.bones.map((row) => [row[0], row.slice(2)]))
const face = new Face()
face.bind(bone)
const blank = { ...face, gaze: [0, 0, -1] }
const WINGS = ['wing1', 'wing2', 'wing3', 'wing4', 'fin2', 'ray2', 'fin3', 'ray3', 'fin4', 'ray4']
globalThis.CLAY = args.includes('--clay')
const S = 8.2
const SOLE = 3.9
const NECK = ['neck1', 'neck2', 'neck3', 'neck4', 'head']
const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'blade']
const PIVOT = { chest: [0, 0.2, -0.7], hips: [0, 0.2, 1.1] }
const minus = (a, b) => a.map((v, i) => v - b[i])
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const limb = (upper, lower, a, b, c, foot, hold) => {
  const one = minus(b, a)
  const two = minus(c, b)
  const t = [one[0] + two[0], one[1] + two[1], one[2] + two[2]]
  const k = (one[0] * t[0] + one[1] * t[1] + one[2] * t[2]) / (t[0] ** 2 + t[1] ** 2 + t[2] ** 2)
  const pole = one.map((v, i) => v - t[i] * k)
  return { limb: new Limb(bone(upper), bone(lower), one.map((v) => v / S), two.map((v) => v / S), cross(t, pole)), pole, socket: a, ankle: minus(c, foot), rest: foot, hold }
}
const LEGS = []
for (const [side, s] of [['R', 1], ['L', -1]]) {
  LEGS.push({ ...limb(`fore1${side}`, `fore2${side}`, [1.15 * s, -0.35, -2.1], [1.95 * s, -1.75, -1.35], [1.95 * s, -3.3, -2.35], [1.95 * s, -SOLE, -3.1], 'chest'), names: ['fore1', 'fore2', 'fore3'].map((n) => bone(n + side)), key: 'fore', s })
  LEGS.push({ ...limb(`hind1${side}`, `hind2${side}`, [1.0 * s, 0.1, 2.5], [1.95 * s, -1.55, 1.2], [1.9 * s, -2.35, 3.3], [1.9 * s, -SOLE, 2.0], 'hips'), names: ['hind1', 'hind2', 'hind3'].map((n) => bone(n + side)), key: 'hind', s })
}
const AIR = { fore: [-0.72, 1.35, -0.9], hind: [-0.95, -0.35, -0.6] }

export const STANCES = {
  bind: { high: SOLE },
  tall: { high: 4.45, pitch: 0.05, wings: { fold: 1 }, neck: [0.3, 0.2, -0.08, -0.34, -0.34], tail: [0.2, 0.12, 0, -0.1, -0.1, -0.1] },
  stand: { high: 3.7, wings: { fold: 1 }, neck: [0.22, 0.14, -0.1, -0.3, -0.24], tail: [0.16, 0.08, -0.04, -0.1, -0.1, -0.1] },
  cloak: { high: 2.9, pitch: 0.02, wings: { cloak: 1 }, neck: [-0.46, -0.34, -0.12, 0.3, 0.6], tail: [0.16, 0.05, -0.08, -0.12, -0.08, -0.06], feet: { fore: [0.15, 0.2], hind: [0.35, 0.2] } },
  tower: { high: 4.3, pitch: 0.27, wings: { raise: 0.62, flare: 0.38 }, neck: [-0.1, -0.24, -0.3, -0.22, 0.4], tail: [0.34, 0.22, 0.1, 0, -0.06, -0.1], feet: { fore: [0.35, 0.5, 3.0], hind: [0.3, -0.3] } },
  raise: { high: 3.8, pitch: 0.05, wings: { raise: 1 }, neck: [0.24, 0.28, 0.0, -0.4, -0.42], tail: [0.16, 0.06, -0.06, -0.1, -0.1, -0.1] },
  glide: { high: 0, wings: {}, neck: [-0.16, -0.1, -0.06, 0.02, 0.12], tail: [-0.02, 0.02, 0.02, 0, -0.02, 0], air: AIR },
  dive: { high: 0, pitch: -0.75, wings: { dive: 1 }, neck: [-0.26, -0.1, 0.0, 0.08, 0.16], tail: [0.02, 0.02, 0, 0, 0, 0], air: AIR },
  flare: { high: 0, pitch: 0.6, wings: { flare: 1 }, neck: [-0.05, -0.15, -0.25, -0.25, -0.2], tail: [0.12, 0.1, 0.08, 0.02, 0, 0], air: { fore: [0.35, 0.2, 0.1], hind: [0.25, -0.2, 0.2] } }
}
export const SHOTS = {
  frente: { stance: 'bind', at: [0, 5.95, -9.6], view: [0, 1, 7.2], fov: 34 },
  tres: { stance: 'bind', at: [0, 5.95, -9.4], view: [-40, 6, 7.6], fov: 34 },
  lado: { stance: 'bind', at: [0, 6.1, -8.9], view: [-90, 2, 8.6], fov: 34 },
  baixo: { stance: 'bind', at: [0, 5.8, -9.3], view: [-24, -22, 7.6], fov: 34 },
  cima: { stance: 'bind', at: [0, 6, -9], view: [-140, 36, 8.4], fov: 34 },
  olho: { stance: 'bind', at: [-0.4, 6.1, -9.7], view: [-42, 2, 3.6], fov: 34 },
  manto: { stance: 'cloak', at: [0, 3, -1.5], view: [-34, 5, 30], fov: 40 },
  mantofrente: { stance: 'cloak', at: [0, 3.2, 0], view: [-4, 3, 30], fov: 40 },
  mantolado: { stance: 'cloak', at: [0, 3, 0.6], view: [-90, 4, 32], fov: 40 },
  dobrado: { stance: 'stand', at: [0, 3.2, 0.4], view: [-48, 7, 34], fov: 40 },
  dobradolado: { stance: 'stand', at: [0, 3.2, 1], view: [-90, 4, 34], fov: 40 },
  erguido: { stance: 'raise', at: [0, 6.5, 0], view: [-24, 2, 44], fov: 44 },
  ventre: { stance: 'glide', at: [0, 0, 0.8], view: [160, -46, 50], fov: 40, air: true },
  atras: { stance: 'glide', at: [0, 0, 0.8], view: [160, 13, 46], fov: 40, air: true },
  mergulho: { stance: 'dive', at: [0, 0, 0], view: [-62, 4, 40], fov: 40, air: true },
  letras: { stance: 'tower', at: [0, 6.2, 0], eye: [0, 2, -27.5], view: [0, 0, 30], fov: 62, walls: [[[0, 0, -2.6], [14, 3, 1.6], '#f4f1ea']] },
  topo: { stance: 'glide', at: [0, 0, 1], view: [180, 88, 56], fov: 40, air: true },
  perfil: { stance: 'bind', at: [0, 3, 1], view: [-90, 3, 38], fov: 40 }
}

const quat = new Float32Array(4)
const back = new Float32Array(4)
const flat = new Float32Array(4)
const seat = new Float32Array(3)
const joint = new Float32Array(3)
const chain = new Float32Array(4)
const full = new Float32Array(4)
const own = new Float32Array(4)
const target = new Float32Array(3)
const hold = new Float32Array(4)

export function bend(puppet, stance, at) {
  const { q } = puppet
  const weights = stance.wings ?? {}
  for (const [side, m] of [['R', 1], ['L', -1]]) WINGS.forEach((name, i) => {
    const o = bone(name + side) * 4
    const sum = [0, 0, 0, 1 - Object.values(weights).reduce((x, y) => x + y, 0)]
    for (const [key, w] of Object.entries(weights)) {
      const row = rig.tips[key].slice(i * 4, i * 4 + 4)
      const sign = row[3] < 0 ? -1 : 1
      sum[0] += row[0] * w * sign
      sum[1] += row[1] * w * m * sign
      sum[2] += row[2] * w * m * sign
      sum[3] += row[3] * w * sign
    }
    const long = Math.hypot(...sum)
    for (let k = 0; k < 4; k++) q[o + k] = sum[k] / long
  })
  const three = (v) => (Array.isArray(v) ? v : [v, 0, 0])
  NECK.forEach((name, i) => twist(puppet, bone(name), ...three(stance.neck?.[i] ?? 0)))
  TAIL.forEach((name, i) => twist(puppet, bone(name), ...three(stance.tail?.[i] ?? 0)))
  for (const [name, turn] of Object.entries(stance.bones ?? {})) twist(puppet, bone(name), ...turn)
  for (const leg of LEGS) {
    if (stance.air) {
      stance.air[leg.key].forEach((turn, i) => twist(puppet, leg.names[i], turn, 0, i ? 0 : leg.s * 0.06))
      continue
    }
    const [out, along, up = 0, tip = 0] = stance.feet?.[leg.key] ?? [0, 0]
    attitude(0, stance.pitch ?? 0, stance.roll ?? 0, quat)
    undone(quat, 0, back)
    attitude(0, tip, 0, flat)
    rotate(flat, 0, ...leg.ankle, seat, 0)
    rotate(back, 0, leg.rest[0] + leg.s * out + seat[0], up + seat[1] - at[1], leg.rest[2] + along + seat[2], target, 0)
    const pivot = PIVOT[leg.hold]
    for (let k = 0; k < 4; k++) hold[k] = q[bone(leg.hold) * 4 + k]
    rotate(hold, 0, leg.socket[0] - pivot[0], leg.socket[1] - pivot[1], leg.socket[2] - pivot[2], joint, 0)
    leg.limb.reach(puppet, (target[0] - joint[0] - pivot[0]) / S, (target[1] - joint[1] - pivot[1]) / S, (target[2] - joint[2] - pivot[2]) / S, ...leg.pole, 1, hold)
    twine(hold, 0, q, leg.names[0] * 4, chain, 0)
    twine(chain, 0, q, leg.names[1] * 4, full, 0)
    undone(full, 0, chain)
    twine(back, 0, flat, 0, full, 0)
    twine(chain, 0, full, 0, own, 0)
    blend(q, leg.names[2] * 4, ...own, 1)
  }
}

const jobs = JSON.parse(flag('jobs', '[["frente"],["tres"],["lado"],["baixo"]]'))
const images = []
for (const [name, more = {}] of jobs) {
  const shot = { ...SHOTS[name], ...more }
  const chosen = MOODS[shot.mood ?? flag('mood', 'dia')]
  const flip = shot.sun ?? 1
  const mood = { ...chosen, sun: [-Math.abs(chosen.sun[0]) * flip, chosen.sun[1], (shot.back ? 1 : -1) * Math.abs(chosen.sun[2])] }
  globalThis.TINT = shot.tint ?? flag('tint', 'gelo')
  const stance = { ...STANCES[shot.stance], ...shot.pose }
  const canvas = new Canvas(width * 2, height * 2, mood)
  const base = shot.base ?? 0
  const spot = shot.fly ? [0, shot.fly, 0] : shot.air ? [0, 0, 0] : [0, base + stance.high, 0]
  canvas.sea = shot.air && !shot.fly ? (shot.deep ?? -60) : 0
  if (!shot.air || shot.fly) canvas.floor = hex(shot.floor ?? '#8d8598')
  const [yaw, pitch, away] = shot.view
  const { at } = shot
  const a = (yaw * Math.PI) / 180
  const e = (pitch * Math.PI) / 180
  const eye = shot.eye ?? [at[0] + Math.sin(a) * Math.cos(e) * away, at[1] + Math.sin(e) * away, at[2] - Math.cos(a) * Math.cos(e) * away]
  if ((!shot.air || shot.fly) && eye[1] < 0.6) eye[1] = 0.6
  studio.camera.position.set(...eye)
  const extra = new Extra('breu', 0)
  const s = extra.signs
  const { fold = 0, cloak = 0 } = stance.wings ?? {}
  s.set([6 * Math.min(1, fold + cloak * 0.92), 6 * fold, 0, 0], CLOSE)
  Object.assign(face, blank, stance.face)
  s.set([shot.night ?? 0, shot.veins ?? 0, 0, 0.3], NIGHT)
  s.set([1.3, 0.05, 0, 1], FUSE)
  s.set([shot.glow ?? 1, 1, shot.rim ?? 1, 0], LOOK)
  s.set([1, 1, 1, 1], RIM)
  face.write(s)
  studio.stage.begin()
  studio.stage.sight.sees = () => true
  studio.stage.draw(extra, ...spot, S, 0, stance.pitch ?? 0, stance.roll ?? 0, (puppet) => {
    bend(puppet, stance, [0, stance.high, 0])
    face.pose(puppet)
  })
  if (shot.far) {
    const kin = studio.stage.casts.get('breu')
    studio.runs.length = 0
    studio.runs.push([extra.row, kin.parts.body[1]])
  }
  if (args.includes('--measure')) {
    const low = [9e9, 9e9, 9e9]
    const top = [-9e9, -9e9, -9e9]
    paintFlock({ triangle: (p) => { for (let i = 0; i < 9; i++) { low[i % 3] = Math.min(low[i % 3], p[i]); top[i % 3] = Math.max(top[i % 3], p[i]) } } }, studio)
    const { puppet } = studio.stage.casts.get('breu')
    const { bones } = studio.stage.board
    const places = {}
    attitude(0, stance.pitch ?? 0, stance.roll ?? 0, quat)
    for (const name of ['neck1', 'head', 'nose', 'wing1R', 'wing2R', 'wing3R', 'blade']) {
      const o = bone(name) * 12
      const rest = JSON.parse(JSON.stringify(rig.bones?.[bone(name)] ?? 0))
      const b = studio.zooBones[name]
      const v = [0, 1, 2].map((r) => bones[o + r * 4] * b[0] + bones[o + r * 4 + 1] * b[1] + bones[o + r * 4 + 2] * b[2] + bones[o + r * 4 + 3])
      rotate(quat, 0, ...v, seat, 0)
      places[name] = [...seat].map((v, i) => +(v * S + spot[i]).toFixed(2)).join(' ')
    }
    console.log(name, 'min', low.map((v) => v.toFixed(2)).join(' '), 'max', top.map((v) => v.toFixed(2)).join(' '), JSON.stringify(places))
  }
  const things = []
  if (shot.car) drive(things, shot.car.slice(0, 3), ((shot.car[3] ?? 0) * Math.PI) / 180)
  for (const [spot_, size, tone] of shot.walls ?? []) box(things, spot_, size, 0, hex(tone))
  canvas.shadow = new Shadow(mood.sun, [spot[0], spot[1], spot[2]], 24)
  paintFlock(canvas.shadow, studio)
  raster(canvas.shadow, things)
  canvas.look(eye, at, shot.fov ?? 40)
  raster(canvas, things)
  const count = paintFlock(canvas, studio)
  if (images.length === 0) console.log('triangulos', count)
  images.push(await canvas.image(0.5))
}
await sheet(images, Number(flag('cols', Math.min(images.length, 2))), flag('out', 'notes/corpo/folha.jpg'))
process.exit(0)
