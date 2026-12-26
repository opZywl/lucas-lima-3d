import type { BiomeData, ColliderData, PointData } from '../../biomes/data.ts'
import { CENTRE, FLOOR, TURN } from '../../blast/name.ts'
import type { Flat, Point, PoseId, SpotPlan } from '../types.ts'
import { span, TAU } from '../mind/dice.ts'
import { ahead, toward } from './scout.ts'
import { circle, type Stage } from './stage.ts'
import { dancers, kickers } from './troupes.ts'

const SCREEN = 4.7
const SHOW = 2.4
const FIRE = 0.85
const TABLE = 5.2
const LINE = 5
const GAP = 0.86
const POLES: [low: number, high: number] = [7, 11.5]
const SPORTY = new Set<PoseId>(['cheer', 'clap', 'idle'])
const SANDY = 0.4

const flat = ({ at }: { at: readonly number[] }): Flat => [at[0], at[2]]
const near = (spots: readonly SpotPlan[], x: number, z: number, reach: number, test: (spot: SpotPlan) => boolean = () => true) => spots.reduce((sum, spot) => sum + (span(spot.at[0] - x, spot.at[2] - z) < reach && test(spot) ? 1 : 0), 0)
const wanted = (points: readonly PointData[], name: string, kind?: string) => points.filter((point) => point.name === name && (!kind || point.kind === kind))

const letters = (stage: Stage) => {
  if (stage.biome !== 'lucas') return
  const { scout } = stage
  const at = (along: number, far: number): Flat => [CENTRE.x + Math.cos(TURN) * along - Math.sin(TURN) * far, CENTRE.z + Math.sin(TURN) * along + Math.cos(TURN) * far]
  const place = (along: number, far: number, room: number) => {
    const found = scout.search(...at(along, far), room, 1.9)
    if (found) scout.hold(...found, room)
    return found
  }
  for (const side of [-1, 1]) {
    const star = place(side * 6.2, 1.9, 0.5)
    const eye = place(side * 5.8, 5.2, 0.5)
    if (star && eye) {
      stage.put(...star, toward(...star, ...eye), side > 0 ? 'cheer' : 'wave', { view: stage.view(...eye, 1.3), age: side > 0 ? 'child' : undefined })
      stage.put(...eye, toward(...eye, ...star), 'photo', { view: stage.view(...star, 1.2) })
    }
    const [mx, mz] = at(side * 3, 0)
    for (const [i, along] of [8.2, 9, 9.8].entries()) {
      const found = place(side * along, 4.6 + (i % 2) * 0.5, 0.37)
      if (found) stage.put(...found, toward(...found, mx, mz), (['watch', 'cheer', 'watch'] as const)[i], { view: [mx, FLOOR + 2.4, mz], age: i === 1 ? 'child' : undefined })
    }
  }
}

const screens = (stage: Stage, points: readonly PointData[]) => {
  const { scout } = stage
  for (const panel of wanted(points, 'panel')) {
    const [x, z] = flat(panel)
    const [sx, sz] = ahead(x, z, panel.yaw, SCREEN)
    const view: Point = [sx, panel.at[1] + SHOW, sz]
    const count = 1 + Math.floor(stage.luck() * 2.4)
    let side = stage.chance(0.5) ? 1 : -1
    for (let i = 0; i < count; i++) {
      const wide = side * (2.5 + 0.85 * (i >> 1))
      const deep = stage.between(-0.5, 0.7)
      const [bx, bz] = ahead(x, z, panel.yaw, deep)
      const found = scout.search(bx + Math.cos(panel.yaw) * wide, bz - Math.sin(panel.yaw) * wide, 0.36, 0.9)
      if (i % 2 || !found) side = -side
      if (!found) continue
      const [px, pz] = found
      scout.hold(px, pz, 0.36)
      stage.put(px, pz, toward(px, pz, sx, sz), i === 1 && stage.chance(0.35) ? 'photo' : 'watch', { view })
    }
  }
}

const music = (stage: Stage, points: readonly PointData[]) => {
  const { scout, cast } = stage
  for (const sound of wanted(points, 'sound', 'music')) {
    const [x, z] = flat(sound)
    const dancing = near(cast.spots, x, z, Math.min(16, Number(sound.radius ?? 16)), ({ pose }) => pose === 'dance')
    for (let n = Math.ceil((9 - dancing) / 4); n > 0; n--) {
      const [gx, gz] = ahead(x, z, sound.yaw + Math.PI, 7)
      const found = scout.search(gx, gz, dancers.room, 11)
      if (!found) break
      scout.hold(...found, dancers.room)
      dancers.play(stage, ...found, toward(...found, x, z))
    }
  }
}

const hearths = (stage: Stage, points: readonly PointData[]) => {
  const { scout, cast } = stage
  for (const fire of wanted(points, 'fire')) {
    const size = Number(fire.size ?? 1)
    if (size < FIRE) continue
    const [x, z] = flat(fire)
    const want = Math.round(3 + size * 1.6) - near(cast.spots, x, z, TABLE)
    if (want <= 0) continue
    const view: Point = [x, fire.at[1] + 0.7, z]
    const start = stage.luck() * TAU
    let left = want
    for (let i = 0; i < 11 && left > 0; i++) {
      const a = start + (i * TAU) / 11
      const far = 1.5 + size * 0.65
      const [px, pz] = [x + Math.sin(a) * far, z + Math.cos(a) * far]
      if (!scout.free(px, pz, 0.38) || !scout.stands(px, pz, 0.38)) continue
      scout.hold(px, pz, 0.38)
      stage.put(px, pz, a, left % 3 === 0 ? 'sitGround' : 'warm', { view })
      left--
    }
  }
}

const turntables = (stage: Stage, points: readonly PointData[]) => {
  const { scout } = stage
  for (const disc of wanted(points, 'spin')) {
    const [x, z] = flat(disc)
    const size = Number(disc.radius ?? 5)
    const ride = { kind: 'spin', at: [x, z] as Flat, radius: size, speed: Number(disc.speed ?? 0.6) } as const
    for (const [i, [px, pz]] of circle(x, z, size * 0.56, 5, stage.luck() * TAU).entries()) {
      const k = i % 2 ? 0.86 : 1.16
      const [qx, qz] = [x + (px - x) * k, z + (pz - z) * k]
      stage.put(qx, qz, toward(qx, qz, x, z) + Math.PI, 'ride', { ride, age: i < 3 ? 'child' : 'teen', at: [qx, disc.at[1], qz] })
    }
    onlookers(stage, x, z, size + 1.3, disc.at[1] + 1.2, ['cheer', 'photo', 'wave', 'clap'])
  }
}

const onlookers = (stage: Stage, x: number, z: number, far: number, high: number, poses: SpotPlan['pose'][]) => {
  const { scout } = stage
  const start = stage.luck() * TAU
  let i = 0
  for (const pose of poses) {
    for (; i < 14; i++) {
      const a = start + i * 0.449 * 5
      const [px, pz] = [x + Math.sin(a) * far, z + Math.cos(a) * far]
      if (!scout.free(px, pz, 0.4) || !scout.stands(px, pz, 0.4)) continue
      scout.hold(px, pz, 0.4)
      stage.put(px, pz, a, pose, { view: [x, high, z] })
      i++
      break
    }
  }
}

const carousels = (stage: Stage, { movers, colliders }: BiomeData) => {
  const { scout } = stage
  for (const mover of movers) {
    if (mover.kind !== 'spin' || mover.axis !== 'y' || Math.abs(Number(mover.speed)) > 1 || !Array.isArray(mover.at)) continue
    const [x, y, z] = mover.at as Point
    const drum = colliders.find(({ shape, at, radius = 0, height = 0 }: ColliderData) => shape === 'cylinder' && at && radius > 4 && radius < 9 && height > 1.5 && span(at[0] - x, at[2] - z) < 1)
    if (!drum) continue
    const size = drum.radius!
    const best = queueAt(stage, x, z, size)
    if (best !== null) {
      const view: Point = [x, y + 1.8, z]
      for (let i = 0; i < LINE; i++) {
        const [px, pz] = along(x, z, size, best, i)
        const [nx, nz] = i ? along(x, z, size, best, i - 1) : [x, z]
        scout.hold(px, pz, 0.4)
        stage.put(px, pz, toward(px, pz, nx, nz), 'queue', { view, age: i % 2 ? undefined : 'child' })
      }
    }
    onlookers(stage, x, z, size + 1.5, y + 1.8, ['wave', 'photo', 'cheer', 'wave'])
  }
}

const along = (x: number, z: number, size: number, turn: number, i: number): Flat => {
  const a = turn + (i * GAP) / (size + 1.6)
  const far = size + 0.75 + i * 0.32
  return [x + Math.sin(a) * far, z + Math.cos(a) * far]
}

const queueAt = (stage: Stage, x: number, z: number, size: number) => {
  const { scout } = stage
  const start = stage.luck() * TAU
  for (let k = 0; k < 24; k++) {
    const turn = start + (k * TAU) / 24
    let open = true
    for (let i = 0; i < LINE && open; i++) {
      const [px, pz] = along(x, z, size, turn, i)
      open = scout.free(px, pz, 0.36) && scout.stands(px, pz, 0.36)
    }
    if (open) return turn
  }
  return null
}

const drums = (stage: Stage, points: readonly PointData[]) => {
  const { scout } = stage
  const list = wanted(points, 'bounce')
  for (const drum of list) {
    const [x, z] = flat(drum)
    stage.put(x, z, stage.luck() * TAU, 'ride', { ride: { kind: 'bounce', at: [x, z], radius: Number(drum.radius ?? 2) }, age: stage.chance(0.7) ? 'child' : 'teen', at: [x, drum.at[1], z] })
  }
  if (!list.length) return
  const x = list.reduce((sum, { at }) => sum + at[0], 0) / list.length
  const z = list.reduce((sum, { at }) => sum + at[2], 0) / list.length
  for (const pose of ['clap', 'cheer', 'photo'] as const) {
    const found = scout.search(x, z, 0.5, 14)
    if (!found) return
    scout.hold(...found, 0.9)
    stage.put(...found, toward(...found, x, z), pose, { view: [x, list[0].at[1] + 1.8, z] })
  }
}

const keyboards = (stage: Stage, points: readonly PointData[]) => {
  const { scout } = stage
  const kinds = new Set(wanted(points, 'key').map((key) => String(key.kind)))
  for (const kind of kinds) {
    const keys = wanted(points, 'key', kind).sort((a, b) => Number(a.index) - Number(b.index))
    const path = keys.map(flat)
    if (path.length < 6 || span(path[1][0] - path[0][0], path[1][1] - path[0][1]) > 2.6 || Number(keys[0].radius ?? 1) < 0.7) continue
    const hoppers = path.length > 9 ? 3 : 2
    for (let i = 0; i < hoppers; i++) {
      const start = Math.floor(((i + 0.5) / hoppers) * path.length)
      const [x, z] = path[start]
      const [nx, nz] = path[Math.min(path.length - 1, start + 1)]
      stage.put(x, z, toward(x, z, nx, nz), 'ride', { ride: { kind: 'hop', at: [x, z], radius: 0.6, path }, age: i % 3 === 2 ? 'teen' : 'child', at: [x, scout.floor(x, z), z] })
    }
    const middle = keys[Math.floor(keys.length / 2)]
    const long = Array.isArray(middle.half) ? Number(middle.half[1]) : 2
    for (const [i, pose] of (['dance', 'clap', 'dance', 'photo'] as const).entries()) {
      const key = keys[Math.min(keys.length - 1, Math.floor(((i + 0.5) / 4) * keys.length))]
      const [kx, kz] = flat(key)
      const sign = i % 2 ? 1 : -1
      const [gx, gz] = ahead(kx, kz, key.yaw, (long + 1.1) * sign)
      const found = scout.search(gx, gz, 0.5, 2.2)
      if (!found) continue
      scout.hold(...found, 0.6)
      stage.put(...found, toward(...found, kx, kz), pose, { view: stage.view(kx, kz, 1) })
    }
  }
}

const pitches = (stage: Stage, points: readonly PointData[]) => {
  const { scout } = stage
  for (const ball of wanted(points, 'ball')) {
    const [x, z] = flat(ball)
    const found = scout.search(x, z, kickers.room, 13, (px, pz) => span(px - x, pz - z) > kickers.room + 2)
    if (!found) continue
    scout.hold(...found, kickers.room)
    kickers.play(stage, ...found, toward(...found, x, z))
    onlookers(stage, ...found, kickers.room + 0.9, scout.floor(...found) + 0.6, ['cheer', 'clap'])
  }
}

const spouts = (stage: Stage, points: readonly PointData[]) => {
  for (const fountain of wanted(points, 'fountain')) {
    const size = Number(fountain.radius ?? 0)
    if (size < 1.5) continue
    const [x, z] = flat(fountain)
    for (const extra of [1.9, 2.4]) onlookers(stage, x, z, size + extra, fountain.at[1] + 0.6, extra < 2 ? ['photo', 'cheer', 'wave'] : ['watch'])
  }
}

const bells = (stage: Stage, points: readonly PointData[]) => {
  for (const point of points) {
    if (point.name !== 'chime' && point.name !== 'foam') continue
    const [x, z] = flat(point)
    onlookers(stage, x, z, Number(point.radius ?? 4) + 0.8, point.at[1] + (point.name === 'chime' ? 5 : 1.6), point.name === 'chime' ? ['watch', 'photo'] : ['cheer', 'watch', 'clap'])
  }
}

const shores = (stage: Stage, points: readonly PointData[]) => {
  const { scout } = stage
  const { solids } = scout
  for (const sound of wanted(points, 'sound', 'waves')) {
    const [x, z] = flat(sound)
    let swimmers = 0
    let splashers = 0
    for (let k = 0; k < 520 && (swimmers < 4 || splashers < 4); k++) {
      const r = 58 * Math.sqrt(k / 520)
      const px = x + Math.sin(k * 2.39996) * r
      const pz = z + Math.cos(k * 2.39996) * r
      const deep = solids.wet(px, pz)
      if (splashers < 4 && deep > -0.3 && deep < 0.02 && scout.free(px, pz, 1.4) && scout.stands(px, pz, 0.4)) {
        const [sx, sz] = seaward(scout.solids, px, pz)
        scout.hold(px, pz, 1.4)
        stage.put(px, pz, Math.atan2(-sx, -sz), (['cheer', 'watch', 'wave', 'photo'] as const)[splashers], { age: splashers % 2 ? undefined : 'child', view: [px + sx * 9, solids.ground.height(px, pz) + 0.5, pz + sz * 9] })
        splashers++
      }
      if (swimmers >= 4 || deep < 1.45 || deep > 2.7) continue
      const size = 3 + (k % 3)
      if (!scout.free(px, pz, size + 1) || !circle(px, pz, size, 8).every(([qx, qz]) => solids.wet(qx, qz) > 1.2 && !solids.hit(qx, solids.ground.water(qx, qz) - 1, qz))) continue
      scout.hold(px, pz, size + 1)
      stage.put(px, pz, 0, 'swim', { radius: size })
      swimmers++
    }
  }
}

const seaward = (solids: Stage['scout']['solids'], x: number, z: number): Flat => {
  const dx = solids.wet(x + 1.5, z) - solids.wet(x - 1.5, z)
  const dz = solids.wet(x, z + 1.5) - solids.wet(x, z - 1.5)
  const size = span(dx, dz)
  return size > 1e-4 ? [dx / size, dz / size] : [0, 1]
}

const courts = (stage: Stage, { colliders }: BiomeData) => {
  const { spots } = stage.cast
  const { ground } = stage.scout.solids
  const poles = colliders.filter(({ shape, at, radius = 1, height = 0 }) => shape === 'cylinder' && at && radius < 0.25 && height > 2 && height < 3.4)
  for (const [i, a] of poles.entries()) {
    for (const b of poles.slice(i + 1)) {
      const [dx, dz] = [b.at![0] - a.at![0], b.at![2] - a.at![2]]
      const wide = span(dx, dz)
      if (wide < POLES[0] || wide > POLES[1]) continue
      const at: Flat = [(a.at![0] + b.at![0]) / 2, (a.at![2] + b.at![2]) / 2]
      const claim = wide * 0.79
      const across: Flat = [dz / wide, -dx / wide]
      const team = (side: number) => near(spots, at[0], at[1], claim, ({ at: [x, y, z], pose }) => SPORTY.has(pose) && (x - at[0]) * across[0] * side + (z - at[1]) * across[1] * side > 0 && Math.abs(y - ground.height(x, z)) < SANDY)
      if (team(1) < 2 || team(-1) < 2) continue
      stage.play('volley', at, [], { claim, across })
    }
  }
}

const herds = (stage: Stage, points: readonly PointData[]) => {
  const { scout } = stage
  const left = wanted(points, 'animal').map(flat)
  while (left.length) {
    const herd = [left.pop()!]
    for (let i = 0; i < herd.length; i++) for (let k = left.length - 1; k >= 0; k--) if (span(left[k][0] - herd[i][0], left[k][1] - herd[i][1]) < 7) herd.push(...left.splice(k, 1))
    if (herd.length < 3) continue
    const x = herd.reduce((sum, one) => sum + one[0], 0) / herd.length
    const z = herd.reduce((sum, one) => sum + one[1], 0) / herd.length
    const wide = Math.max(...herd.map((one) => span(one[0] - x, one[1] - z)))
    onlookers(stage, x, z, wide + 2.6, scout.floor(x, z) + 0.6, ['photo', 'watch', 'wave'])
  }
}

const JOBS = [letters, keyboards, drums, turntables, pitches, music, hearths, screens, spouts, bells, shores, herds]

export const attract = async (stage: Stage, pack: BiomeData, rest: () => Promise<void> | null) => {
  courts(stage, pack)
  carousels(stage, pack)
  for (const job of JOBS) {
    await rest()
    job(stage, pack.points)
  }
}
