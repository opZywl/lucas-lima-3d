import './happenings.hook.mjs'

globalThis.self ??= globalThis
const { Group } = await import('three/webgpu')
const { assets } = await import('./dragoes.raster.mjs')
const { openStage } = await import('./happenings.rig.ts')
const { Stage } = await import('../src/skies/draw/stage.ts')
const { Crew } = await import('../src/skies/draw/crew.ts')
const { Race } = await import('../src/skies/brooms/race.ts')

export const DT = 1 / 60
export const START = { x: 194, z: 6, yaw: -Math.PI / 2 }
const LOOK = 5
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const p = [0, 0, 0]
const q = [0, 0, 0]

export const bends = (route) => Array.from({ length: Math.ceil(route.length) + 1 }, (_, s) => {
  if (s + LOOK * 2 > route.length) return 0
  route.at(s, p)
  route.at(s + LOOK, q)
  const a = Math.atan2(q[0] - p[0], q[2] - p[2])
  route.at(s + LOOK * 2, p)
  return Math.abs(wrap(Math.atan2(p[0] - q[0], p[2] - q[2]) - a)) / LOOK
})

export async function openRace({ seed = 1, lang = 'pt', draw = false } = {}) {
  const sounds = []
  let race = null
  let scene = null
  let crew = null
  let shelf = null
  const stage = await openStage({
    biome: 'mistico',
    seed,
    lang,
    extra: async (world) => {
      const { ctx } = world.engine
      const inner = { assets, camera: ctx.camera, quality: { tier: 'high' } }
      const parent = new Group()
      shelf = await Stage.open(inner, parent)
      crew = await Crew.open(inner, parent, null)
      race = Race.open(shelf)
      scene = { car: ctx.car.position, pace: 0, eye: ctx.camera.position, train: null, gate: null, calm: false, here: null, say: (name) => (sounds.push(name), true) }
      world.skies = { race, scene }
      return {
        step: (dt) => {
          scene.pace = Math.abs(ctx.car.speed)
          race.update(dt, scene)
          if (!draw) return
          shelf.begin()
          crew.begin()
          race.paint(shelf, crew, dt)
          crew.end()
          shelf.end()
        }
      }
    }
  })
  return { ...stage, stage, race, scene, crew, shelf, sounds }
}

export class Driver {
  constructor(rig, top, { grip = top * 0.52, boost = false } = {}) {
    this.rig = rig
    this.top = top
    this.grip = grip
    this.boost = boost
    this.route = rig.race.course
    this.bend = bends(this.route)
    this.s = 0
    this.knocks = 0
    this.was = 0
    this.fast = 0
    this.slow = 0
  }

  drive() {
    const { rig, route, bend } = this
    const { position: at, velocity: v, forward: f } = rig.state
    let best = Infinity
    let near = this.s
    for (let k = Math.max(0, this.s - 4); k < Math.min(route.length, this.s + 14); k += 0.5) {
      route.at(k, p)
      const gap = Math.hypot(p[0] - at.x, p[2] - at.z)
      if (gap >= best) continue
      best = gap
      near = k
    }
    this.s = Math.max(this.s, near)
    const speed = Math.hypot(v.x, v.z)
    let want = this.top
    for (let k = 0; k < 30; k++) {
      const limit = Math.sqrt(this.grip / Math.max(bend[Math.min(bend.length - 1, Math.floor(this.s + k))], 1e-3))
      want = Math.min(want, Math.sqrt(limit * limit + 14 * k))
    }
    if (this.s > route.length - 9) want = 0
    route.at(Math.min(route.length, this.s + 4 + speed * 0.35), p)
    const turn = wrap(Math.atan2(at.x - p[0], at.z - p[2]) - Math.atan2(-f.x, -f.z))
    rig.input({ throttle: speed < want ? 1 : 0, brake: speed > want + 2 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, -turn * 2.2)), boost: this.boost && speed < want - 4 })
    this.fast = Math.max(this.fast, speed)
    if (this.was - speed > 3) this.knocks++
    this.was = speed
  }
}
