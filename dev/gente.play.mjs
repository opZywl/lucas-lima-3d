import sharp from 'sharp'
import { BONES } from '../src/people/body/bones.ts'
import { loadFolk, Sheet } from './gente.raster.mjs'
import { createTown, flatland } from './gente.town.mjs'

const args = process.argv.slice(2)
const flag = (name, normal) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? normal : args[i + 1]
}
const folk = loadFolk()
const out = new Float32Array(BONES * 12)
const spot = (x, z, pose = 'idle', yaw = 0, more = {}) => ({ at: [x, more.y ?? 0, z], yaw, pose, biome: more.biome ?? 'lucas', ...more })
const ramp = (x, z) => Math.max(0, Math.min(3, -z * 0.35))
const bench = { shape: 'box', at: [0, 0.23, 0.05], half: [0.8, 0.23, 0.24] }
const stairs = Array.from({ length: 9 }, (_, i) => ({ shape: 'box', at: [0, 0.09 * (i + 1), -1 - i * 0.36], half: [1.2, 0.09 * (i + 1), 0.18] })).concat([{ shape: 'box', at: [0, 0.81, -6.2], half: [1.2, 0.81, 2] }])
const drive = (town, speed) => (dt) => town.drive(speed, dt)

export const SCENES = {
  kick: { plan: { spots: [], games: [{ kind: 'kick', at: [0, 0], biome: 'lucas', players: [[-3, -0.4], [3, 0.6]], young: true }] }, car: [15, 0, 0], from: 1.1, every: 0.2, yaw: 0.3, span: 5 },
  catch: { plan: { spots: [], games: [{ kind: 'catch', at: [0, 0], biome: 'serra', players: [[0, -2.9], [2.6, 1.6], [-2.6, 1.6]] }] }, car: [15, 0, 0], from: 1.1, every: 0.2, yaw: 0.3, span: 5.4 },
  volley: { plan: { spots: [spot(-5.6, -1.9, 'idle', -1.7, { biome: 'praia' }), spot(-2.6, 1.4, 'cheer', -1.36, { biome: 'praia' }), spot(-5.9, 2.3, 'clap', -1.4, { biome: 'praia' }), spot(5.4, 2, 'idle', 1.4, { biome: 'praia' }), spot(2.8, -1.2, 'cheer', 1.7, { biome: 'praia' }), spot(6.1, -2.4, 'idle', 1.7, { biome: 'praia' })], games: [{ kind: 'volley', at: [0, 0], biome: 'praia', claim: 7.5, across: [1, 0] }] }, solids: [{ shape: 'box', at: [0, 1.6, 0], half: [0.03, 0.5, 4] }], car: [15, 0, 0], from: 1.1, every: 0.22, yaw: 0.25, span: 8.5 },
  snow: { plan: { spots: [], games: [{ kind: 'snow', at: [0, 0], biome: 'natal', players: [[-3.6, -2.4], [-3.2, 2.6], [3.4, 2.4], [3.8, -2.2]], young: true }] }, car: [15, 0, 0], from: 2, every: 0.2, yaw: 0.3, span: 6.5 },
  dodge: { plan: { spots: [spot(0, 0, 'idle', 0.4)] }, car: [0.3, 16, 0], run: (town) => drive(town, 11), from: 0.62, every: 0.1, yaw: 2.6, span: 3.2, follow: true },
  phone: { plan: { spots: [spot(0, 0, 'phone', 0.4)] }, car: [-0.4, 16, 0], run: (town) => drive(town, 11), from: 1, every: 0.13, yaw: 1.9, span: 4 },
  kid: { plan: { spots: [spot(0, 0, 'ball', 0.4, { pose: 'idle' })] }, child: true, car: [0.2, 16, 0], run: (town) => drive(town, 11), from: 0.7, every: 0.13, yaw: 1.2, span: 4 },
  hit: { plan: { spots: [spot(0, 0, 'idle', 0.4)] }, car: [3.4, 8, 0], run: (town) => (dt, t) => { if (t > 0.42) town.car.forward.set(-0.8, 0, -0.6); town.drive(13, dt) }, from: 0.45, every: 0.16, yaw: 0.6, span: 5.5, follow: true },
  fall: { plan: { spots: [spot(0, 0, 'idle', 0.4)] }, car: [9, 0, 0], run: (town) => (dt, t) => { if (t > 0.3 && !town.done) { town.done = true; town.mind.news.boom({ x: 1.6, z: 0.6 }, 4) } }, from: 0.25, every: 0.42, yaw: 0.6, span: 3.2, follow: true },
  boom: { plan: { spots: [spot(0, 0, 'talk', 1.57), spot(-1.1, 0, 'talk', -1.57), spot(-4.5, 1, 'phone', 1)] }, car: [14, 0, 0], run: (town) => (dt, t) => { if (t > 0.3 && !town.done) { town.done = true; town.mind.news.boom({ x: 2, z: 0.4 }, 4) } }, from: 0.3, every: 0.2, yaw: 0.2, span: 7.5 },
  sit: { plan: { spots: [spot(0, 0, 'sit', 0, { seat: 0.46 })] }, solids: [bench], car: [9, 0, 0], run: (town) => (dt, t) => { if (t > 0.2 && !town.done) { town.done = true; const p = town.people[0]; p.actor.x = 1.6; p.actor.z = -2; p.actor.yaw = 1; p.base = 0; p.mode = 'react'; p.script = [{ act: p.actor.act, low: 0, high: 0 }]; p.line = 0; p.left = 0 } }, from: 0.5, every: 0.28, yaw: 0.8, span: 3 },
  stairs: { plan: { walks: [{ path: [[0, 2], [0, -6]], loop: false, count: 1, biome: 'serra' }], spots: [] }, solids: stairs, car: [9, 0, 0], from: 1, every: 0.45, yaw: 1.57, span: 4.6, center: [0, 1.4, -2.4] },
  slope: { plan: { walks: [{ path: [[0, 2], [0, -7]], loop: false, count: 1, biome: 'serra' }], spots: [spot(1.5, -3, 'idle', 0, { y: 1.05 }), spot(3, -3, 'sitGround', 0, { y: 1.05 }), spot(4.6, -3, 'lie', 1.57, { y: 1.05 })] }, height: ramp, car: [9, 6, 0], from: 1, every: 0.6, yaw: 0.9, span: 5.5, center: [2, 1.5, -2.6] },
  pair: { plan: { walks: [{ path: [[-3, 0], [3, 0], [3, -5], [-3, -5]], loop: true, count: 4, biome: 'natal' }], spots: [] }, car: [9, 5, 0], from: 1, every: 0.6, yaw: 0.4, span: 7, center: [0, 1, -2.5] },
  trio: { plan: { spots: [spot(0, 0.7, 'talk', 0), spot(-0.75, -0.4, 'talk', -1.9), spot(0.75, -0.4, 'talk', 1.9)] }, car: [15, 0, 0], from: 0.5, every: 0.7, yaw: 0.5, span: 3 },
  horn: { plan: { spots: [spot(0, 0, 'idle', 0), spot(1.3, 0.2, 'phone', 0.5), spot(-1.4, 0.4, 'idle', -0.3)] }, car: [0, -9, 3.14], run: (town) => (dt, t) => { if (t > 0.3 && !town.done) { town.done = true; town.mind.news.horn() } }, from: 0.3, every: 0.22, yaw: 0, span: 3.6 },
  wreck: { plan: { spots: [spot(5, 3, 'idle', 0), spot(-5, 4, 'phone', 0.5), spot(-6, -3, 'talk', -0.3), spot(6, -3, 'idle', 1), spot(0, -9, 'idle', 1)] }, car: [0, 0, 0.6], run: (town) => (dt, t) => { if (t > 0.3 && !town.done) { town.done = true; town.mind.news.wreck({ x: 0, z: 0 }) } }, from: 0.2, every: 0.62, yaw: 0.5, span: 11, pitch: 0.4 },
  skate: { plan: { spots: [spot(0, 0, 'skate', 0, { radius: 3, biome: 'natal' })] }, car: [15, 0, 0], from: 3, every: 0.5, yaw: 0.3, span: 7, pitch: 0.35 },
  swim: { plan: { spots: [spot(0, 0, 'swim', 0, { radius: 2.4, biome: 'praia' })] }, height: () => -3, water: () => 0, car: [15, 0, 0], from: 2, every: 0.3, yaw: 0.3, span: 5, pitch: 0.25, sea: 0 },
  splash: { plan: { spots: [spot(0, 0, 'idle', 0.4, { biome: 'praia' })] }, height: (x) => (x > -1 ? 0 : Math.max(-3, (x + 1) * 1.5)), water: () => -0.25, car: [3, 0, 0], run: (town) => (dt, t) => { if (t > 0.3 && !town.done) { town.done = true; town.mind.news.boom({ x: 1.4, z: 0.1 }, 6) } }, from: 0.35, every: 0.34, yaw: 0.2, span: 8, sea: -0.25 }
}

const box = (sheet, { at, half, quat }, tone) => quat || sheet.box([at[0] - half[0], at[1] - half[1], at[2] - half[2]], [at[0] + half[0], at[1] + half[1], at[2] + half[2]], tone)

const car = (sheet, { position: { x, y, z }, forward: { x: fx, z: fz } }) => {
  const block = (hx, low, high, hz, shift, tone) => {
    const at = (a, b, c) => [x - fz * a + fx * (b + shift), y - 0.35 + c, z + fx * a + fz * (b + shift)]
    const quad = (a, b, c, d, k) => {
      const shade = tone.map((v) => v * k)
      sheet.flat(a, b, c, shade)
      sheet.flat(a, c, d, shade)
    }
    quad(at(-hx, -hz, high), at(hx, -hz, high), at(hx, hz, high), at(-hx, hz, high), 1.25)
    for (const [a, b, c, d, k] of [[-hx, -hz, hx, -hz, 0.8], [hx, -hz, hx, hz, 0.95], [hx, hz, -hx, hz, 0.7], [-hx, hz, -hx, -hz, 0.85]]) quad(at(a, b, low), at(c, d, low), at(c, d, high), at(a, b, high), k)
  }
  block(0.9, 0.3, 1, 2.05, 0, [0.85, 0.3, 0.55])
  block(0.75, 1, 1.7, 1.2, -0.3, [0.95, 0.75, 0.85])
}

const faceOf = (actor) => {
  const f = actor.expression()
  return [f[0], f[1], f[2], f[4], f[5], f[8], f[9], f[10], f[3]]
}
const partsOf = (actor) => {
  const names = [...actor.look.parts, `hand:${actor.hands[0]}R`, `hand:${actor.hands[1]}L`]
  if (actor.item && actor.puppet.gripSize > 0.02) names.push(actor.item)
  if (actor.emote && actor.puppet.halo > 0.02) names.push(`emote:${actor.emote}`)
  return new Set(names.map((name) => folk.partOf.get(name)).filter((v) => v !== undefined))
}

const only = flag('only', Object.keys(SCENES).join(',')).split(',')
const frames = Number(flag('frames', 10))
const W = Number(flag('w', 200))
const H = Number(flag('h', 170))
const sheet = new Sheet(frames * W, only.length * H, Number(flag('scale', 2)))
const dt = 1 / 60

for (const [row, name] of only.entries()) {
  const scene = SCENES[name]
  const height = scene.height ?? (() => 0)
  const town = await createTown({ ground: flatland(height, { water: scene.water }), plan: { walks: [], ...scene.plan }, solids: scene.solids ?? [], x: 0, z: 0, seed: Number(flag('seed', 7)) })
  town.put(...scene.car)
  const run = scene.run?.(town)
  const every = Number(flag('every', scene.every))
  const from = Number(flag('from', scene.from))
  let t = 0
  const line = []
  for (let shot = 0; shot < frames; ) {
    run?.(dt, t)
    town.step(dt)
    t += dt
    if (t + 1e-6 < from + shot * every) continue
    const first = town.people[0].actor
    line.push(`${town.people[0].mode[0]}${town.people[0].actor.y.toFixed(1)}`)
    const center = scene.follow ? [first.x, 0.9, first.z] : (scene.center ?? [0, 0.9, 0])
    sheet.camera([shot * W, row * H, W, H], { yaw: Number(flag('yaw', scene.yaw)), pitch: Number(flag('pitch', scene.pitch ?? 0.16)), center, span: Number(flag('span', scene.span)) })
    sheet.ground(center[0], center[2], scene.span * 1.1, 0, height)
    if (scene.sea !== undefined) for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) if ((i + j) & 1) sheet.box([i * 0.5, scene.sea - 0.01, j * 0.5], [i * 0.5 + 0.5, scene.sea, j * 0.5 + 0.5], [0.2, 0.6, 0.9])
    for (const one of scene.solids ?? []) box(sheet, one)
    car(sheet, town.car)
    for (const p of town.people) {
      if (p.mode === 'off') continue
      const { actor } = p
      actor.write(out, 0)
      sheet.figure(folk, 1, { mask: partsOf(actor), look: actor.look, matrices: out, at: [actor.x, actor.y + actor.look.heel, actor.z], face: faceOf(actor) })
    }
    shot++
  }
  console.log(name, line.join(' '))
}
sheet.resolve()
await sharp(sheet.image, { raw: { width: sheet.fullWidth, height: sheet.fullHeight, channels: 3 } }).jpeg({ quality: 88 }).toFile(flag('out', 'notes/people/play.jpg'))
