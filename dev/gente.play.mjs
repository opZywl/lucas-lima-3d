import sharp from 'sharp'
import { BONES } from '../src/people/body/bones.ts'
import { resume } from '../src/people/mind/stays.ts'
import { loadFolk, Sheet } from './gente.raster.mjs'
import { createLive, CRATES } from './gente.live.mjs'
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
const ring = (n, far, x = 0, z = 0, pose = 'talk') => Array.from({ length: n }, (_, i) => spot(x + Math.sin((i / n) * 6.28) * far, z + Math.cos((i / n) * 6.28) * far, pose, (i / n) * 6.28))
const once = (at, what) => (town) => (dt, t) => { if (t > at && !town.done) { town.done = true; what(town) } }

export const SCENES = {
  letter: { live: true, plan: { spots: [...ring(3, 0.75), spot(2.4, 0.6, 'phone', 1), spot(-2.2, 0.8, 'idle', 1, { age: 'child' })] }, loose: [['letter', 0, -9]], car: [12, 6, 0], run: once(0.3, (town) => town.throwAt(0, 0.2, 2.6, -8, 0, 7, 17, 1)), from: 0.3, every: 0.14, yaw: 1.1, span: 9, center: [0, 1.2, -2] },
  crates: { live: true, plan: { spots: [...ring(4, 0.85), spot(2.6, -0.6, 'idle', 1), spot(-2.4, 0.2, 'idle', 1)] }, loose: [['crate', -1.6, -6], ['crate', 0, -6], ['crate', 1.6, -6], ['barrel', 0.8, -6, 0, 1.05]], car: [0.2, -16, 3.14], run: () => (dt, t) => ({ throttle: t < 1.1 ? 1 : 0, boost: t < 1.1, brake: t > 1.25 ? 1 : 0 }), from: 0.9, every: 0.13, yaw: 1.2, span: 9, center: [0, 1, -2.4] },
  strike: { live: true, plan: { spots: Array.from({ length: 8 }, (_, i) => spot((i % 4) * 0.8 - 1.2, Math.floor(i / 4) * 0.9 - 1, ['idle', 'phone', 'talk', 'listen'][i % 4], i)) }, loose: [['crate', -1.2, -7], ['crate', 0, -7], ['crate', 1.2, -7], ['barrel', -0.6, -7, 0, 1.05], ['barrel', 0.6, -7, 0, 1.05]], car: [0, 26, 0], speed: 15, run: (town) => (dt, t) => { for (const p of town.people) if (p.id % 3 !== 1) p.stiff = 1; return { throttle: 1 } }, from: 1.28, every: 0.11, behind: true, yaw: 3.0, pitch: 0.3, span: 10 },
  mow: { live: true, plan: { spots: Array.from({ length: 10 }, (_, i) => spot(((i * 7) % 5) * 0.8 - 1.6, i * 0.7 - 3, ['idle', 'phone', 'talk', 'listen'][i % 4], i)) }, car: [0, 34, 0], speed: 16, run: () => (dt, t) => ({ throttle: 1 }), from: 1.2, every: 0.13, yaw: 0.35, pitch: 0.28, span: 13, center: [0, 1, -4] },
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
  crate: { plan: { spots: [spot(-3, 0, 'idle', 0.4)] }, solids: [{ shape: 'box', at: [1.4, 0.55, 0], half: [0.7, 0.55, 0.7] }], car: [12, 0, 0], run: (town) => (dt, t) => { if (t > 0.05 && !town.done) { town.done = true; const [p] = town.people; p.actor.x = 1.5; p.actor.z = 0; p.base = p.actor.y = 1.1; p.actor.yaw = 2.6; p.actor.steps.reset(); resume(town.mind, p) } }, from: 0.1, every: 0.11, yaw: 0.35, span: 4.4, center: [0, 0.9, 0] },
  wall: { plan: { spots: [spot(-2.4, 0, 'idle', 0.4)] }, solids: [{ shape: 'box', at: [0, 0.7, 0], half: [0.15, 0.7, 1.6] }], car: [12, 0, 0], run: (town) => (dt, t) => { if (t > 0.05 && !town.done) { town.done = true; const [p] = town.people; p.actor.x = 1.8; p.actor.z = 0; p.actor.steps.reset(); resume(town.mind, p) } }, from: 0.1, every: 0.5, yaw: 0.35, span: 5, pitch: 0.5, center: [0, 0.6, 0] },
  stage: { plan: { spots: [spot(-2, 0, 'dance', -1.57, { y: 1 })] }, solids: [{ shape: 'box', at: [-2.4, 0.5, 0], half: [1.8, 0.5, 1.6] }], car: [12, 0, 0], run: (town) => (dt, t) => { if (t > 0.05 && !town.done) { town.done = true; const [p] = town.people; p.actor.x = 0.9; p.actor.z = 0.5; p.base = p.actor.y = 0; p.actor.yaw = 1.2; p.actor.steps.reset(); resume(town.mind, p) } }, from: 0.1, every: 0.2, yaw: 0.35, span: 5, center: [-0.6, 1, 0] },
  stairs: { plan: { walks: [{ path: [[0, 2], [0, -6]], loop: false, count: 1, biome: 'serra' }], spots: [] }, solids: stairs, car: [9, 0, 0], from: 1, every: 0.45, yaw: 1.57, span: 4.6, center: [0, 1.4, -2.4] },
  slope: { plan: { walks: [{ path: [[0, 2], [0, -7]], loop: false, count: 1, biome: 'serra' }], spots: [spot(1.5, -3, 'idle', 0, { y: 1.05 }), spot(3, -3, 'sitGround', 0, { y: 1.05 }), spot(4.6, -3, 'lie', 1.57, { y: 1.05 })] }, height: ramp, car: [9, 6, 0], from: 1, every: 0.6, yaw: 0.9, span: 5.5, center: [2, 1.5, -2.6] },
  pair: { plan: { walks: [{ path: [[-3, 0], [3, 0], [3, -5], [-3, -5]], loop: true, count: 4, biome: 'natal' }], spots: [] }, car: [9, 5, 0], from: 1, every: 0.6, yaw: 0.4, span: 7, center: [0, 1, -2.5] },
  trio: { plan: { spots: [spot(0, 0.7, 'talk', 0), spot(-0.75, -0.4, 'talk', -1.9), spot(0.75, -0.4, 'talk', 1.9)] }, car: [15, 0, 0], from: 0.5, every: 0.7, yaw: 0.5, span: 3 },
  horn: { plan: { spots: [spot(0, 0, 'idle', 0), spot(1.3, 0.2, 'phone', 0.5), spot(-1.4, 0.4, 'idle', -0.3)] }, car: [0, -9, 3.14], run: (town) => (dt, t) => { if (t > 0.3 && !town.done) { town.done = true; town.mind.news.horn() } }, from: 0.3, every: 0.22, yaw: 0, span: 3.6 },
  wreck: { plan: { spots: [spot(5, 3, 'idle', 0), spot(-5, 4, 'phone', 0.5), spot(-6, -3, 'talk', -0.3), spot(6, -3, 'idle', 1), spot(0, -9, 'idle', 1)] }, car: [0, 0, 0.6], run: (town) => (dt, t) => { if (t > 0.3 && !town.done) { town.done = true; town.mind.news.wreck({ x: 0, z: 0 }) } }, from: 0.2, every: 0.62, yaw: 0.5, span: 11, pitch: 0.4 },
  skate: { plan: { spots: [spot(0, 0, 'skate', 0, { radius: 3, biome: 'natal' })] }, car: [15, 0, 0], from: 3, every: 0.5, yaw: 0.3, span: 7, pitch: 0.35 },
  swim: { plan: { spots: [spot(-1.4, 0, 'swim', 0, { radius: 1.4, biome: 'praia' }), spot(1.6, 0, 'swim', 0, { radius: 1.2, biome: 'praia', age: 'child' }), spot(0, 1.6, 'swim', 0, { radius: 1, biome: 'praia' })] }, height: () => -3, water: () => 0, car: [15, 0, 0], from: 2, every: 0.3, yaw: 0.3, span: 5, pitch: 0.25, sea: 0 },
  spin: { plan: { spots: [0, 1.3, 2.9, 4.4].map((a) => spot(Math.sin(a) * 2, Math.cos(a) * 2, 'ride', a + Math.PI, { ride: { kind: 'spin', at: [0, 0], radius: 3, speed: -0.9 }, age: 'child' })) }, solids: [{ shape: 'cylinder', at: [0, 0.05, 0], radius: 3, height: 0.1 }], car: [15, 0, 0], from: 1, every: 0.3, yaw: 0.3, span: 6, pitch: 0.3 },
  bounce: { plan: { spots: [spot(0, 0, 'ride', 0.4, { y: 0.62, ride: { kind: 'bounce', at: [0, 0], radius: 1.6 }, age: 'child' })] }, solids: [{ shape: 'cylinder', at: [0, 0.31, 0], radius: 1.6, height: 0.62 }], car: [15, 0, 0], from: 0, every: 0.14, yaw: 0.5, span: 4.4, center: [0, 1.5, 0] },
  mount: { plan: { spots: [spot(0, 0, 'ride', 0.4, { y: 0.62, ride: { kind: 'bounce', at: [0, 0], radius: 1.6 }, age: 'child' })] }, solids: [{ shape: 'cylinder', at: [0, 0.31, 0], radius: 1.6, height: 0.62 }], car: [15, 0, 0], run: (town) => (dt, t) => { if (t > 0.1 && !town.done) { town.done = true; const p = town.people[0]; p.actor.x = 4; p.actor.z = 1.2; p.actor.yaw = 1.5; p.base = p.actor.y = 0; p.lift = 0; p.mode = 'react'; p.script = [{ act: p.actor.act, low: 0, high: 0 }]; p.line = 0; p.left = 0; p.actor.settle() } }, from: 0.6, every: 0.28, yaw: 0.2, span: 6.5, center: [1.4, 1.4, 0] },
  hop: { plan: { spots: [spot(-3, 0, 'ride', -1.57, { ride: { kind: 'hop', at: [-3, 0], radius: 0.6, path: Array.from({ length: 6 }, (_, i) => [-3 + i * 1.2, 0]) }, age: 'child' })] }, car: [15, 0, 0], from: 0.2, every: 0.12, yaw: 0.35, span: 5, center: [-0.4, 1, 0] },
  queue: { plan: { spots: Array.from({ length: 5 }, (_, i) => spot(i * 0.86 - 1.7, 0, 'queue', 1.57, i % 2 ? {} : { age: 'child' })) }, car: [15, 0, 0], from: 1, every: 0.5, yaw: 0.5, span: 5 },
  robbed: { plan: { spots: [spot(0, 0.1, 'sit', 0, { seat: 0.6, chair: { body: 'x/bench/', at: [0, 0, 0], front: 0.7 } })] }, solids: [bench], car: [9, 0, 0], things: true, run: (town) => (dt, t) => { town.things.pose[0] = t > 0.4 && t < 7 ? 5 : 0 }, from: 0.2, every: 0.9, yaw: 0.8, span: 3 },
  gather: { plan: { spots: Array.from({ length: 12 }, (_, i) => spot(Math.sin(i * 2.4) * (4 + i * 0.7), Math.cos(i * 2.4) * (4 + i * 0.7) - 7, ['idle', 'talk', 'phone', 'listen'][i % 4], i, i % 4 === 3 ? { age: 'child' } : {})) }, car: [0, 6, 0], run: (town) => (dt, t) => { for (const p of town.people) p.shown = true; if (t > 0.3 && !town.done) { town.done = true; town.mind.shows.hear('balloons', 'start', null) } }, from: 0.2, every: 0.8, yaw: 0.35, span: 14, center: [0, 1, -3], pitch: 0.3 },
  panic: { plan: { spots: Array.from({ length: 12 }, (_, i) => spot(Math.sin(i * 2.4) * (4 + i * 0.7), Math.cos(i * 2.4) * (4 + i * 0.7) - 7, ['idle', 'talk', 'phone', 'listen'][i % 4], i, i % 4 === 3 ? { age: 'child' } : {})) }, car: [0, 6, 0], run: (town) => (dt, t) => { for (const p of town.people) p.shown = true; if (t > 0.3 && !town.done) { town.done = true; town.mind.shows.hear('bombs', 'start', null) } }, from: 0.2, every: 0.5, yaw: 0.35, span: 14, center: [0, 1, -3], pitch: 0.3 },
  storm: { plan: { spots: Array.from({ length: 12 }, (_, i) => spot(Math.sin(i * 2.4) * (4 + i * 0.7), Math.cos(i * 2.4) * (4 + i * 0.7) - 7, ['idle', 'talk', 'phone', 'listen'][i % 4], i, i % 4 === 3 ? { age: 'child' } : {})) }, car: [0, 6, 0], run: (town) => (dt, t) => { for (const p of town.people) p.shown = true; if (t > 0.3 && !town.done) { town.done = true; town.mind.shows.hear('blizzard', 'start', null) } }, from: 0.2, every: 0.8, yaw: 0.35, span: 12, center: [0, 1, -4], pitch: 0.3 },
  splash: { plan: { spots: [spot(0, 0, 'idle', 0.4, { biome: 'praia' })] }, height: (x) => (x > -1 ? 0 : Math.max(-3, (x + 1) * 1.5)), water: () => -0.25, car: [3, 0, 0], run: (town) => (dt, t) => { if (t > 0.3 && !town.done) { town.done = true; town.mind.news.boom({ x: 1.4, z: 0.1 }, 6) } }, from: 0.35, every: 0.34, yaw: 0.2, span: 8, sea: -0.25 }
}

const disc = (sheet, { at, radius, height }, tone = [0.72, 0.6, 0.5]) => {
  const round = Array.from({ length: 28 }, (_, i) => [at[0] + Math.sin((i / 14) * Math.PI) * radius, at[2] + Math.cos((i / 14) * Math.PI) * radius])
  const top = at[1] + height / 2
  const low = at[1] - height / 2
  round.forEach(([x, z], i) => {
    const [u, w] = round[(i + 1) % round.length]
    sheet.flat([at[0], top, at[2]], [x, top, z], [u, top, w], tone.map((v) => v * (i & 1 ? 1 : 0.9)))
    sheet.flat([x, low, z], [u, low, w], [u, top, w], tone.map((v) => v * 0.7))
    sheet.flat([x, low, z], [u, top, w], [x, top, z], tone.map((v) => v * 0.7))
  })
}

const box = (sheet, { at, half, quat }, tone) => quat || sheet.box([at[0] - half[0], at[1] - half[1], at[2] - half[2]], [at[0] + half[0], at[1] + half[1], at[2] + half[2]], tone)

const solid = (sheet, pose, { half, radius, height, at = [0, 0, 0] }, tone) => {
  const [px, py, pz, x, y, z, w] = pose
  const [hx, hy, hz] = half ?? [radius * 0.9, height / 2, radius * 0.9]
  const put = (a, b, c) => {
    const [vx, vy, vz] = [a * hx + at[0], b * hy + at[1], c * hz + at[2]]
    const [tx, ty, tz] = [2 * (y * vz - z * vy), 2 * (z * vx - x * vz), 2 * (x * vy - y * vx)]
    return [px + vx + w * tx + y * tz - z * ty, py + vy + w * ty + z * tx - x * tz, pz + vz + w * tz + x * ty - y * tx]
  }
  for (const [axis, k] of [[0, 0.8], [1, 1], [2, 0.65]])
    for (const side of [-1, 1]) {
      const corner = (u, v) => put(...[0, 1, 2].map((i) => (i === axis ? side : i === (axis + 1) % 3 ? u : v)))
      const [a, b, c, d] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
      const shade = tone.map((v) => v * (side > 0 ? k : k * 0.85))
      for (const [p, q, r] of side > 0 ? [[a, b, c], [a, c, d]] : [[a, c, b], [a, d, c]]) sheet.flat(p, q, r, shade)
    }
}

const car = (sheet, { position: { x, y, z }, forward: { x: fx, z: fz } }) => {
  const block = (hx, low, high, hz, shift, tone) => {
    const at = (a, b, c) => [x - fz * a + fx * (b + shift), y + c, z + fx * a + fz * (b + shift)]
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
  const town = scene.live
    ? await createLive({ plan: scene.plan, loose: scene.loose, solids: scene.solids, car: scene.car, seed: Number(flag('seed', 7)) })
    : await createTown({ ground: flatland(height, { water: scene.water }), plan: { walks: [], ...scene.plan }, solids: scene.solids ?? [], x: 0, z: 0, seed: Number(flag('seed', 7)) })
  if (scene.things) {
    town.things = { count: 1, ids: ['x/bench/0_0/0'], pose: new Float32Array([0, 0, 0, 0, 0, 0, 1]) }
    town.mind.seat(town.homes.list, town.things)
  }
  if (!scene.live) town.put(...scene.car)
  if (scene.speed) town.vehicle.respawn({ x: scene.car[0], z: scene.car[1], yaw: scene.car[2], speed: scene.speed, y: 0.5 })
  const run = scene.run?.(town)
  const every = Number(flag('every', scene.every))
  const from = Number(flag('from', scene.from))
  let t = 0
  const line = []
  for (let shot = 0; shot < frames; ) {
    if (scene.live) town.live(dt, run?.(dt, t))
    else {
      run?.(dt, t)
      town.step(dt)
    }
    t += dt
    if (t + 1e-6 < from + shot * every) continue
    const first = town.people[0].actor
    line.push(`${town.people[0].mode[0]}${town.people[0].actor.y.toFixed(1)}`)
    const { position, forward } = town.car
    const center = scene.follow ? [first.x, 0.9, first.z] : scene.behind ? [position.x + forward.x * 3, 1.2, position.z + forward.z * 3] : (scene.center ?? [0, 0.9, 0])
    sheet.camera([shot * W, row * H, W, H], { yaw: Number(flag('yaw', scene.yaw)), pitch: Number(flag('pitch', scene.pitch ?? 0.16)), center, span: Number(flag('span', scene.span)) })
    sheet.ground(center[0], center[2], scene.span * 1.1, 0, height)
    if (scene.sea !== undefined) for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) if ((i + j) & 1) sheet.box([i * 0.5, scene.sea - 0.01, j * 0.5], [i * 0.5 + 0.5, scene.sea, j * 0.5 + 0.5], [0.2, 0.6, 0.9])
    for (const one of scene.solids ?? []) (one.shape === 'cylinder' ? disc : box)(sheet, one)
    car(sheet, town.car)
    if (scene.live)
      for (const [i, [proto]] of (scene.loose ?? []).entries()) {
        const s = town.handles[i] * 7
        for (const part of CRATES[proto].parts) solid(sheet, town.physics.dynamics.pose.subarray(s, s + 7), part, proto === 'letter' ? [0.95, 0.75, 0.3] : [0.75, 0.52, 0.32])
      }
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
