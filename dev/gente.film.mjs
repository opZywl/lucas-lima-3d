import sharp from 'sharp'
import { BONES } from '../src/people/body/bones.ts'
import { ACTS, DANCES, GAITS, Performer, STYLES } from '../src/people/acting/index.ts'
import { makeLook } from '../src/people/draw/wardrobe.ts'
import { loadFolk, Sheet } from './gente.raster.mjs'

const args = process.argv.slice(2)
const flag = (name, normal) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? normal : args[i + 1]
}
const list = flag('acts', 'relaxed,hurried,skip,old,jog').split(',')
const frames = Number(flag('frames', 10))
const every = Number(flag('every', 0.1))
const start = Number(flag('start', 1.4))
const yaw = Number(flag('yaw', 1.1))
const pitch = Number(flag('pitch', 0.12))
const W = Number(flag('w', 150))
const H = Number(flag('h', 200))
const span = Number(flag('span', 2.15))
const biome = flag('biome', 'lucas')
const level = Number(flag('level', 0))
const seed = Number(flag('seed', 5))
const folk = loadFolk()
const dice = (n) => () => {
  n = (n + 0x6d2b79f5) | 0
  let t = Math.imul(n ^ (n >>> 15), 1 | n)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const out = new Float32Array(BONES * 12)
const sheet = new Sheet(frames * W, list.length * H, 2)

const partsOf = (actor) => {
  const names = [...actor.look.parts, `hand:${actor.hands[0]}R`, `hand:${actor.hands[1]}L`]
  if (actor.item && actor.puppet.gripSize > 0.02) names.push(actor.item)
  if (actor.emote && actor.puppet.halo > 0.02) names.push(`emote:${actor.emote}`)
  return new Set(names.map((name) => folk.partOf.get(name)).filter((v) => v !== undefined))
}

list.forEach((entry, row) => {
  const [name, over, look] = entry.split('+')
  const child = name === 'skip' || name === 'toddle'
  const pose = name === 'skate' ? 'skate' : name === 'lie' ? 'lie' : undefined
  const actor = new Performer(makeLook({ biome, child, pose, age: name === 'old' ? 'elder' : undefined }, dice(Number(look ?? seed) * 77 + row)), dice(Number(look ?? seed) * 31 + row)())
  const gait = GAITS[name]
  const speed = gait ? STYLES[name].speed : name === 'skate' ? 1.7 : name === 'swim' ? 0.8 : 0
  actor.seat = Number(flag('seat', 0.5))
  actor.play(GAITS.relaxed, 0, 0.01)
  const steps = name.split('>')
  let clock = 0
  let next = 0
  const cue = () => {
    const [act, wait] = steps[next % steps.length].split(':')
    if (GAITS[act]) actor.walk(act)
    else actor.play(ACTS[act] ?? DANCES[Number(act.slice(5)) || 0], act === 'leap' ? 0.1 : 0)
    next++
    return Number(wait ?? 1e9)
  }
  let until = cue()
  if (over) actor.layer(ACTS[over], 1e9)
  const dt = 1 / 60
  let shot = 0
  const turn = Number(flag('turn', 0))
  while (shot < frames) {
    if (clock >= until && next < steps.length) until += cue()
    actor.yaw += turn * dt
    actor.vx = -Math.sin(actor.yaw) * speed
    actor.vz = -Math.cos(actor.yaw) * speed
    actor.x += actor.vx * dt
    actor.z += actor.vz * dt
    actor.beat += dt * 2
    actor.update(dt)
    clock += dt
    if (clock + 1e-6 < start + shot * every) continue
    actor.write(out, 0)
    sheet.camera([shot * W, row * H, W, H], { yaw, pitch, center: [actor.x, 0.86, actor.z], span })
    sheet.ground(actor.x, actor.z, 1.7, name === 'swim' ? 0.72 : -actor.look.heel)
    if (/^(sit|roast|nap)/.test(name) && name !== 'sitGround') sheet.box([-0.45, 0, -0.16], [0.45, actor.seat, 0.3])
    sheet.figure(folk, level, { mask: partsOf(actor), look: actor.look, matrices: out, at: [actor.x, name === 'swim' ? 0 : 0, actor.z], face: faceOf(actor) })
    shot++
  }
})

function faceOf(actor) {
  const f = actor.expression()
  return [f[0], f[1], f[2], f[4], f[5], f[8], f[9], f[10], f[3]]
}

await sheet.save(flag('out', 'notes/people/film.jpg'), sharp)
