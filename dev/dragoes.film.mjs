import { Canvas, MOODS, paintFlock, sheet } from './dragoes.raster.mjs'
import { Fakes } from './dragoes.spray.mjs'
import { Driver, follow, layout, openWorld } from './dragoes.world.mjs'
import { Breu } from '../src/wings/beasts/breu.ts'
import { ARENA, Clash } from '../src/wings/beasts/clash.ts'
import { Coals } from '../src/wings/beasts/coals.ts'
import { Pack } from '../src/wings/beasts/flock.ts'
import { Trio } from '../src/wings/beasts/trio.ts'
import { uSunDirection } from '../src/core/uniforms.ts'
import { paintScenery, scenery } from './dragoes.scenery.mjs'

const args = process.argv.slice(2)
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const [width, height] = flag('size', '420x236').split('x').map(Number)
const kit = await openWorld()
const fakes = new Fakes()
const { realm, car, studio, events, ground } = kit
const DT = 1 / 60
const normal = new Float32Array(9)
const shade = new Float32Array([1, 1, 1])

export function box(canvas, [x, y, z], [w, h, d], yaw, tone) {
  const s = Math.sin(yaw)
  const c = Math.cos(yaw)
  const corner = (a, b, e) => [x + c * a * w + s * e * d, y + b * h, z - s * a * w + c * e * d]
  const sides = [[[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]], [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]], [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]]
  for (const [[nx, ny, nz], q] of sides) {
    for (let k = 0; k < 3; k++) normal.set([c * nx + s * nz, ny, -s * nx + c * nz], k * 3)
    const p = q.map((v) => corner(...v))
    canvas.triangle([...p[0], ...p[1], ...p[2]], normal, tone, shade, 0, 1)
    canvas.triangle([...p[0], ...p[2], ...p[3]], normal, tone, shade, 0, 1)
  }
}

const auto = (canvas) => {
  const { position } = car
  const yaw = Math.atan2(-car.forward.x, -car.forward.z)
  box(canvas, [position.x, position.y, position.z], [0.95, 0.35, 2], yaw, [0.75, 0.06, 0.05])
  box(canvas, [position.x - Math.sin(yaw) * -0.2, position.y + 0.6, position.z - Math.cos(yaw) * -0.2], [0.8, 0.32, 1], yaw, [0.16, 0.2, 0.32])
}

const road = (canvas, points, way) => {
  const { position } = car
  for (let i = 1; i < points.length; i++) {
    const [ax, ay, az] = points[i - 1]
    const [bx, by, bz] = points[i]
    if (Math.hypot(ax - position.x, az - position.z) > 90) continue
    const yaw = Math.atan2(ax - bx, az - bz)
    const c = Math.cos(yaw) * way
    const s = -Math.sin(yaw) * way
    normal.set([0, 1, 0, 0, 1, 0, 0, 1, 0])
    const q = [[ax - c, ay, az - s], [bx - c, by, bz - s], [bx + c, by, bz + s], [ax + c, ay, az + s]]
    canvas.triangle([...q[0], ...q[1], ...q[2]], normal, [0.09, 0.08, 0.14], shade, 0, 1)
    canvas.triangle([...q[0], ...q[2], ...q[3]], normal, [0.09, 0.08, 0.14], shade, 0, 1)
  }
}

const trioCast = (scene) => {
  const stars = cast(scene)
  const rows = set ? scenery(ground, car.position.x, car.position.z, set) : null
  return {
    update(dt, time) {
      trio.update(dt, time)
    },
    act() {
      const rider = trio.riders[0]
      rider.act = scene.act
      rider.clock = rider.held = 0
      rider.rise = car.position.y + 6
    },
    show: () => trio.show(),
    say: () => trio.riders.map(({ act, clock, held }) => `${act} ${clock.toFixed(1)} ${held.toFixed(1)}`).join(' | '),
    dispose: () => trio.dispose()
  }
}
const breuCast = (scene) => {
  const coals = new Coals(realm)
  const breu = new Breu(realm, coals)
  kit.climate.night = 0.85
  kit.climate.weights.natal = 1
  uSunDirection.value.set(0.62, 0.36, -0.74).normalize()
  breu.wait = 1e9
  let ship = null
  if (scene.ship) {
    const [x, z, vx, vz] = scene.ship
    ship = { id: 'teste', x, y: 1.2, z, vx, vz, yaw: Math.atan2(-vx, -vz), radius: 9, mast: 13, sound: true, hits: [], hit(blow, at, power) {
      ship.hits.push([blow, +at.x.toFixed(1), +at.y.toFixed(1), +at.z.toFixed(1), power])
    } }
  }
  return {
    ship,
    update: (dt) => {
      if (ship) {
        ship.x += ship.vx * dt
        ship.z += ship.vz * dt
      }
      breu.update(dt)
      coals.update(dt)
    },
    act: () => {
      const done = scene.scene === 'strike' ? breu.strike(ship) : breu[scene.scene]()
      if (done || !scene.tries) console.log(scene.scene, done)
      return done
    },
    show: () => {
      breu.show()
      coals.show()
    },
    at: () => [breu.flyer.spot[0], breu.flyer.spot[1] + 1.2, breu.flyer.spot[2]],
    yaw: () => breu.flyer.yaw,
    say: () => `${breu.act} ${breu.clock.toFixed(1)} fade ${breu.body.fade.toFixed(2)} ${ship ? JSON.stringify(ship.hits) : ''}`,
    dispose: () => breu.dispose()
  }
}

const packCast = (scene) => {
  const coals = new Coals(realm)
  const trio = new Trio(realm, [], coals)
  const breu = new Breu(realm, coals)
  breu.wait = 1e9
  const pack = new Pack(realm, trio, breu)
  let one = null
  let clock = 0
  const spots = []
  if (scene.flee) {
    const { flee } = scene
    one = pack.fugitive(scene.kin, { x: flee[0][0], y: flee[0][1], z: flee[0][2] }, Math.atan2(flee[0][0] - flee[1][0], flee[0][2] - flee[1][2]))
    one.lead(flee, scene.speed)
  } else for (let i = 0; i < (scene.many ?? 1); i++) spots.push([pack.captive(scene.many ? (i % 2 ? 'brasa' : 'cub') : scene.kin, i * 3 + 2), i])
  if (spots.length) one = spots[0][0]
  return {
    boxes: () => spots.filter(([own]) => own.act === 'caged').map(([own]) => own),
    update(dt, time) {
      clock += dt
      for (const [own, i] of spots) {
        const f = car.forward
        const lat = (i - (spots.length - 1) / 2) * 3.4
        own.place(car.position.x + f.x * (scene.far ?? 13) - f.z * (lat + (scene.lat ?? 0)), 0.5, car.position.z + f.z * (scene.far ?? 13) + f.x * (lat + (scene.lat ?? 0)), clock * 0.05 + i, 1)
        own.mood(scene.mood3?.[0] ?? 0.55, scene.mood3?.[1] ?? 0.5)
      }
      pack.update(dt)
      coals.update(dt)
    },
    act: () => one.act === 'caged' ? one.release(car.velocity.x * 0.6 + 2, 7, car.velocity.z * 0.6) : scene.net ? one.netted(3.2) : one.threatened({ x: car.position.x, y: 1, z: car.position.z }),
    show() {
      pack.show()
      coals.show()
    },
    at: () => [one.x, one.y + 0.4, one.z],
    yaw: () => one.body.flyer.yaw,
    say: () => one.act,
    dispose: () => {
      trio.dispose()
      breu.dispose()
    }
  }
}

const clashCast = (scene) => {
  const clash = new Clash(realm)
  clash.wait = 0
  const skip = scene.skip ?? 0
  let begun = false
  return {
    update(dt) {
      if (!begun) {
        begun = true
        clash.start()
        for (let t = 0; t < skip; t += dt) clash.update(dt)
        fakes.shots.length = fakes.crowns.length = fakes.rings.length = 0
      }
      clash.update(dt)
    },
    act: () => {},
    show: () => clash.show(),
    at: () => scene.aim ?? [ARENA.x, 11, ARENA.z],
    yaw: () => 0,
    say: () => `${clash.beat} ${clash.clock.toFixed(0)}`,
    dispose: () => clash.stop()
  }
}

const side = (away, high, turn = 0.6) => (at, yaw) => [at[0] - Math.sin(yaw + turn) * away, at[1] + high, at[2] - Math.cos(yaw + turn) * away]
const NORTH_SEA = [[-60, 0, -500], [-150, 0, -520], [-260, 0, -500], [-360, 0, -450]]
const OPEN_SEA = [[-10, 0, 660], [90, 0, 650], [200, 0, 610], [300, 0, 560]]
const NEAR_CLASH = [[-108, 0, 572], [-100, 0, 580], [-90, 0, 590]]
for (const name of ['puff', 'drop', 'ring', 'crown', 'burst', 'spark', 'dust', 'ash', 'soot']) realm.mist[name] = fakes[name]
const scenes = {
  choque: { sea: NEAR_CLASH, speed: 0.1, warm: 999, cast: clashCast, act: 0, from: 5, every: 3.25, frames: 24, cols: 4, mood: 'tarde', cam: () => [-104, 13, 588] },
  choquejato: { sea: NEAR_CLASH, speed: 0.1, warm: 999, cast: clashCast, act: 0, skip: 31.2, from: 0.3, every: 0.48, frames: 24, cols: 4, mood: 'tarde', cam: () => [-112, 12, 578] },
  choquemorde: { sea: NEAR_CLASH, speed: 0.1, warm: 999, cast: clashCast, act: 0, skip: 42.2, from: 0.3, every: 0.46, frames: 24, cols: 4, mood: 'tarde', cam: () => [-112, 12, 578] },
  choquesoca: { sea: NEAR_CLASH, speed: 0.1, warm: 999, cast: clashCast, act: 0, skip: 53.2, from: 0.3, every: 0.52, frames: 24, cols: 4, mood: 'tarde', cam: () => [-112, 12, 578] },
  choquerapido: { sea: NEAR_CLASH, speed: 0.1, warm: 999, cast: clashCast, act: 0, skip: 25.4, from: 0.4, every: 0.28, frames: 20, cols: 4, mood: 'tarde', cam: () => [-112, 12, 578] },
  jaula: { sea: OPEN_SEA, speed: 0.01, warm: 99, cast: packCast, many: 4, far: 7.5, kin: 'cub', from: 1, every: 0.55, frames: 15, act: 0, cols: 5 },
  solta: { sea: OPEN_SEA, speed: 7, warm: 1.4, cast: packCast, kin: 'cub', act: 1, from: 1.2, every: 0.45, frames: 25, cols: 5 },
  soltabrasa: { sea: OPEN_SEA, speed: 7, warm: 1.4, cast: packCast, kin: 'brasa', act: 1, from: 1.2, every: 0.45, frames: 25, cols: 5 },
  foge: { sea: OPEN_SEA, speed: 15, warm: 5, cast: packCast, kin: 'cub', act: 1, flee: [[12, 2.6, 655], [90, 2.4, 647], [200, 3, 607], [300, 2.4, 556]], from: 0.8, every: 0.4, frames: 20, cols: 5 },
  rede: { sea: OPEN_SEA, speed: 6, warm: 1.6, cast: packCast, kin: 'cub', net: 1, act: 1, flee: [[14, 5, 655], [90, 4, 647], [200, 5, 607], [300, 4, 556]], from: 1.4, every: 0.42, frames: 20, cols: 5, cam: side(9, 2.4, 0.9) },
  espreita: { road: 'north', start: 0.86, speed: 0.01, warm: 0.5, cast: breuCast, scene: 'prowl', act: 1, from: 1, every: 0.8, frames: 15, mood: 'noite', set: 90, cols: 5 },
  espreitaperto: { road: 'north', start: 0.86, speed: 0.01, warm: 0.5, cast: breuCast, scene: 'prowl', act: 1, from: 1, every: 0.8, frames: 15, mood: 'noite', set: 90, cols: 5, cam: side(13, 0.5, 0.5) },
  passa: { road: 'south', start: 0.3, speed: 14, warm: 1.5, cast: breuCast, scene: 'pass', tries: 1, act: 1, from: 3.2, every: 0.24, frames: 15, mood: 'noite', set: 110, cols: 5 },
  passaperto: { road: 'south', start: 0.3, speed: 14, warm: 1.5, cast: breuCast, scene: 'pass', tries: 1, act: 1, from: 2.6, every: 0.28, frames: 20, mood: 'noite', set: 110, cols: 5, cam: side(24, 4, 1.1) },
  ataca: { sea: NORTH_SEA, speed: 9, warm: 0.5, cast: breuCast, scene: 'strike', ship: [-185, -555, -5, 3], act: 1, from: 0.8, every: 0.42, frames: 20, mood: 'noite', cols: 5 },
  atacaperto: { sea: NORTH_SEA, speed: 9, warm: 0.5, cast: breuCast, scene: 'strike', ship: [-185, -555, -5, 3], act: 1, from: 0.8, every: 0.34, frames: 20, mood: 'noite', cols: 5, cam: side(20, 3, 1.1) },
  escolta: { sea: NORTH_SEA, speed: 13, warm: 0.5, cast: breuCast, scene: 'escort', act: 1, from: 2, every: 0.9, frames: 15, mood: 'noite', cols: 5 },
  escoltaperto: { sea: NORTH_SEA, speed: 13, warm: 0.5, cast: breuCast, scene: 'escort', act: 1, from: 2, every: 0.9, frames: 15, mood: 'noite', cols: 5, cam: side(17, 2.4, 0.8) },
  lado: { road: 'east', speed: 15, warm: 3, horn: 3, from: 9, every: 1.1, frames: 15 },
  corrida: { road: 'ring_e', speed: 16, warm: 2, act: 'race', from: 7, every: 0.9, frames: 10 },
  visita: { road: 'east', speed: 0.01, warm: 3, horn: 3, from: 6, every: 1.3, frames: 15 },
  mar: { sea: [[-300, 0, 560], [-61, 0, 660], [100, 0, 640]], speed: 14, warm: 3, horn: 4, from: 8, every: 1.2, frames: 10 }
}
const images = []
for (const name of (args[0] ?? 'lado').split(',')) {
  const scene = scenes[name]
  const { road: way, sea, speed, warm, horn, act, from, every, frames, start = 0, cast = trioCast, set, cam } = scene
  const mood = MOODS[flag('mood', scene.mood ?? 'dia')]
  const points = sea ?? layout.roads[way].points
  const driver = new Driver(car, points, { speed, afloat: Boolean(sea) })
  driver.now = speed
  driver.at = driver.length * start
  driver.step(0)
  follow(studio.camera, car, 0)
  studio.stage.sight.aim(studio.camera)
  const stars = cast(scene)
  const rows = set ? scenery(ground, car.position.x, car.position.z, set) : null
  let time = 0
  let next = from
  let shift = 0
  let honked = false
  while (frames && images.length < 400 && time < 240 && next < from + shift + frames * every - 1e-6) {
    time += DT
    driver.step(DT)
    follow(studio.camera, car, DT)
    studio.stage.sight.aim(studio.camera)
    if (horn && time > horn && !honked) {
      honked = true
      events.emit('horn')
    }
    if (act && time > warm && !honked) {
      const done = stars.act()
      honked = done !== false || !scenes[name].tries
      if (!honked) {
        shift = time - warm
        next = from + shift
      }
    }
    fakes.update(time)
    realm.update(DT, time)
    stars.update(DT, time)
    if (time < next) continue
    next += every
    const canvas = new Canvas(width * 2, height * 2, mood)
    canvas.sea = sea ? 0 : car.position.y - 0.9
    const eye = studio.camera.position.clone()
    const held = studio.camera.matrixWorld.clone()
    if (cam) {
      const at = stars.at()
      const [x, y, z] = cam(at, stars.yaw(), (next - from) / (every * frames))
      canvas.look([x, Math.max(y, ground.height(x, z) + 1), z], at, 46)
      studio.camera.position.set(x, y, z)
    } else canvas.look([eye.x, eye.y, eye.z], [car.position.x, car.position.y + 1.2, car.position.z], 50)
    studio.stage.begin()
    if (cam) studio.stage.sight.sees = () => true
    stars.show()
    if (cam) delete studio.stage.sight.sees
    studio.camera.position.copy(eye)
    studio.camera.matrixWorld.copy(held)
    if (rows) paintScenery(canvas, rows)
    if (stars.ship) {
      const { x, y, z, yaw } = stars.ship
      box(canvas, [x, y, z], [2.6, 1.3, 8], yaw, [0.2, 0.09, 0.05])
      box(canvas, [x, y + 7, z], [0.25, 6, 0.25], yaw, [0.3, 0.16, 0.08])
      box(canvas, [x, y + 8, z], [2.6, 2.4, 0.1], yaw, [0.4, 0.08, 0.06])
    }
    if (stars.boxes) for (const own of stars.boxes()) {
      const [px, py, pz] = [own.x, own.y - own.body.feet, own.z]
      box(canvas, [px, py - 0.06, pz], [1.3, 0.06, 1.3], 0, [0.2, 0.12, 0.08])
      for (const a of [-1, 1]) for (const b of [-1, 1]) box(canvas, [px + a * 1.25, py + 1.1, pz + b * 1.25], [0.05, 1.1, 0.05], 0, [0.2, 0.2, 0.24])
    }
    else if (!sea && !stars.ship) road(canvas, points, layout.roads[way].width / 2)
    auto(canvas)
    paintFlock(canvas, studio)
    fakes.paint(canvas)
    studio.stage.end()
    images.push(await canvas.image(0.5))
  }
  console.log(name, stars.say(), ground.height(car.position.x, car.position.z).toFixed(1))
  stars.dispose()
}
await sheet(images, Number(flag('cols', scenes[(args[0] ?? 'lado').split(',')[0]].cols ?? 5)), flag('out', 'notes/dragoes/filme.jpg'))
process.exit(0)
