import { CAR_HALF, CAR_LONG, type Danger } from './danger.ts'
import { FLOAT, type Animal } from './animal.ts'
import { clamp, follow, wrap } from './dice.ts'
import type { Footing } from './footing.ts'
import type { Herd } from './herd.ts'

const DODGES = [0.6, -0.6, 1.2, -1.2]
const GRAVITY = 9.8

const passable = (a: Animal, footing: Footing, x: number, z: number) => {
  if (!Number.isNaN(a.deck)) return !footing.fence.hit(x, a.deck, z, a.trait.half) && Math.hypot(x - a.homeX, z - a.homeZ) < a.radius + 0.6
  if (a.swims) return footing.depth(x, z) > 0.3
  return footing.open(x, z, a.trait.half, a.mode === 'flee' ? 0.5 : a.id === 'capybara' ? 0.3 : 0.12)
}

export function move(a: Animal, dt: number, footing: Footing, herd: Herd) {
  const { trait } = a
  const hurried = a.mode === 'flee' || a.mode === 'chase'
  const side = a.id === 'crab' ? (a.aside * Math.PI) / 2 : 0
  let want = 0
  let heading = a.yaw - side
  if (a.going) {
    const dx = a.tx - a.x
    const dz = a.tz - a.z
    const left = Math.hypot(dx, dz)
    if (left < a.arrive) a.going = false
    else {
      heading = Math.atan2(-dx, -dz)
      want = Math.min(a.pace, Math.sqrt(2 * (hurried ? 7 : 1.4) * left) + 0.1)
    }
  }
  const placed = a.tied && !a.going && a.mode === 'calm'
  const off = placed ? wrap(a.homeYaw - a.yaw) : wrap(heading - (a.yaw - side))
  const rate = hurried ? trait.turn * 2.2 + 3 : trait.turn
  if (a.going && !hurried) want *= clamp(1.4 - Math.abs(off) * 0.95, 0, 1)
  const spin = a.going ? clamp(off * (hurried ? 9 : 3), -rate, rate) : placed && Math.abs(off) > 0.05 ? clamp(off * 2, -0.9, 0.9) : 0
  a.spin = follow(a.spin, spin, hurried ? 24 : 6, dt)
  a.yaw = wrap(a.yaw + a.spin * dt)
  a.speed += clamp(want - a.speed, (hurried ? -9 : a.speed > 2.5 ? -4.2 : -2.2) * dt, (hurried ? 14 : 1.8) * dt)
  if (a.speed < 0.02 && want === 0) a.speed = 0
  if (a.speed > 0) {
    const slip = hurried ? off * 0.6 : 0
    const way = a.yaw - side + slip
    const step = a.speed * dt
    let nx = a.x - Math.sin(way) * step
    let nz = a.z - Math.cos(way) * step
    const probe = 0.35 + a.speed * 0.1
    if (!passable(a, footing, a.x - Math.sin(way) * probe, a.z - Math.cos(way) * probe) && passable(a, footing, a.x, a.z)) {
      let found = false
      if (hurried) {
        for (const turn of DODGES) {
          const w = way + turn
          if (!passable(a, footing, a.x - Math.sin(w) * probe, a.z - Math.cos(w) * probe)) continue
          nx = a.x - Math.sin(w) * step
          nz = a.z - Math.cos(w) * step
          found = true
          break
        }
      }
      if (!found) {
        nx = a.x
        nz = a.z
        a.going = false
      }
    }
    a.x = nx
    a.z = nz
    for (const b of herd.animals) {
      if (b === a) continue
      const dx = a.x - b.x
      const dz = a.z - b.z
      const room = (trait.half + trait.long) * 0.85
      const gap = Math.hypot(dx, dz)
      if (gap >= room || gap < 1e-3) continue
      const push = Math.min(room - gap, 0.9 * dt)
      a.x += (dx / gap) * push
      a.z += (dz / gap) * push
    }
  }
  if (a.airSpeed || a.air > 0) {
    a.airSpeed -= GRAVITY * dt
    a.air += a.airSpeed * dt
    if (a.air <= 0) a.air = a.airSpeed = 0
  }
}

export function shove(a: Animal, danger: Danger, dt: number) {
  const dx = a.x - danger.x
  const dz = a.z - danger.z
  const ahead = dx * danger.fx + dz * danger.fz
  const beside = dx * -danger.fz + dz * danger.fx
  const room = CAR_HALF + a.trait.half + 0.14 - Math.abs(beside)
  if (room <= 0 || Math.abs(ahead) > CAR_LONG + a.trait.half + 0.1 || Math.abs(a.y - danger.y) > 2.4) return false
  const push = Math.min(room, (3.5 + danger.speed * 0.95) * dt) * (beside < 0 ? -1 : 1)
  a.x += -danger.fz * push
  a.z += danger.fx * push
  if (a.air === 0 && room > 0.2 && danger.speed > 1.5) a.airSpeed = 1.7
  return true
}

export function stand(a: Animal, dt: number, footing: Footing, time: number) {
  const { ground } = footing
  if (!Number.isNaN(a.deck)) {
    a.y = a.deck
    return
  }
  const reach = a.trait.long * 0.8
  const fx = -Math.sin(a.yaw)
  const fz = -Math.cos(a.yaw)
  const front = ground.height(a.x + fx * reach, a.z + fz * reach)
  const back = ground.height(a.x - fx * reach, a.z - fz * reach)
  const middle = ground.height(a.x, a.z)
  let y = Math.max(middle, middle * 0.4 + (front + back) * 0.3)
  let pitch = Math.atan2(front - back, reach * 2)
  const width = a.trait.half * 1.4
  let roll = Math.atan2(ground.height(a.x - fz * width, a.z + fx * width) - ground.height(a.x + fz * width, a.z - fx * width), width * 2) * 0.6
  const level = ground.water(a.x, a.z)
  const deep = level > -1e5 ? level - middle : 0
  a.afloat = false
  if (a.swims || (a.id === 'capybara' && deep > FLOAT * a.scale)) {
    const lift = level - FLOAT * a.scale + Math.sin(time * 0.9 + a.homeX) * 0.018
    if (lift > y) {
      y = lift
      a.afloat = true
      pitch = Math.sin(time * 0.7 + a.homeZ) * 0.02
      roll = Math.sin(time * 0.55 + a.homeX * 2) * 0.03
    }
  }
  a.wet = deep > 0.12 ? follow(a.wet, 1, 3, dt) : Math.max(0, a.wet - dt / 45)
  if (!a.settled) {
    a.settled = true
    a.y = y
    a.pitch = pitch
    a.roll = roll
    return
  }
  a.y = follow(a.y, y, 16, dt)
  a.pitch = follow(a.pitch, pitch, 8, dt)
  a.roll = follow(a.roll, roll, 6, dt)
}
