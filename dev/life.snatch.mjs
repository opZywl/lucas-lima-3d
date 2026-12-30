import './santuario.hook.mjs'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const { Vector3 } = await import('three/webgpu')
const { LIVES } = await import('./dragoes.breu.life.mjs')
const { Driver, follow, openWorld } = await import('./dragoes.world.mjs')
const { FLOOR, inward } = await import('../src/lair/plan.ts')
const { Danger } = await import('../src/life/mind/danger.ts')
const { Fence } = await import('../src/life/mind/fence.ts')
const { Footing } = await import('../src/life/mind/footing.ts')
const { Prey } = await import('../src/life/prey/prey.ts')
const { Body } = await import('../src/life/skin/body.ts')
const { clipsOf } = await import('../src/life/skin/clips.ts')
const { Rig } = await import('../src/life/skin/rig.ts')
const { attitude, rotate } = await import('../src/wings/math.ts')
const { talon } = await import('../src/wings/beasts/breu/acts/snatch.ts')
const { SIZE } = await import('../src/wings/beasts/breu/body.ts')
const { Breu } = await import('../src/wings/beasts/breu.ts')

const { species } = JSON.parse(readFileSync(new URL('../public/assets/life/zoo.json', import.meta.url), 'utf8'))
const films = new Map([...clipsOf(new Body(new Rig('goat', species.goat)))].map((clip) => [clip.name, clip]))
const speeds = ['walk', 'trot', 'run'].map((name) => films.get(name).speed)
const kit = await openWorld()
const { realm, car, studio, field, events, climate } = kit
climate.weights = { natal: 1 }
climate.biome = 'natal'
climate.night = 1

export const PLACES = [[150, -318], [171, -293], [145, -300], [115, -315], [192, -282], [205, -262], [130, -262]]
export { FLOOR, field, inward, kit }

export function herd({ ground, car }) {
  const fence = new Fence()
  const prey = new Prey(ground, fence)
  const danger = new Danger()
  const senses = { danger, footing: new Footing(ground, fence), company: null }
  const live = (dt, time) => {
    danger.read(car, dt)
    prey.tick(dt)
    for (const goat of prey.goats) prey.live(goat, dt, senses, speeds, time)
  }
  return { prey, live }
}

const road = LIVES.natal.points.map(([x, , z]) => [x, field.floor(x, z), z])

export function meadow({ at = PLACES[0], look = [186, -317], warm = 40, fps = 60, speed = 0, back = false } = {}) {
  const dt = 1 / fps
  const { prey, live } = herd(kit)
  Object.assign(realm.joined, { life: { prey }, vehicle: { ride: null } })
  const breu = new Breu(realm)
  breu.fresh = false
  breu.wait = 1e9
  prey.hunter = () => breu
  prey.seen = () => true
  const { camera } = studio
  let driver = null
  if (speed) {
    driver = new Driver(car, road, { speed, back })
    const { points } = driver
    driver.index = points.reduce((best, [x, , z], i) => (Math.hypot(x - at[0], z - at[1]) < Math.hypot(points[best][0] - at[0], points[best][2] - at[1]) ? i : best), 0)
    driver.at = driver.sums[driver.index]
    driver.now = speed
    driver.step(1e-3)
  } else {
    const yaw = Math.atan2(at[0] - look[0], at[1] - look[1])
    car.position.set(at[0], field.floor(...at) + 0.6, at[1])
    car.velocity.set(0, 0, 0)
    car.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
    car.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), yaw)
  }
  follow(camera, car, 0)
  const scene = { prey, breu, time: 0, tales: [] }
  const off = events.on('dragon', ({ kin, act }) => kin === 'breu' && scene.tales.push([act, scene.time]))
  for (; scene.time < warm; scene.time += 1 / 30) live(1 / 30, scene.time)
  scene.time = 0
  scene.step = () => {
    scene.time += dt
    driver?.step(dt)
    follow(camera, car, dt)
    studio.stage.sight.aim(camera)
    realm.update(dt, scene.time)
    live(dt, scene.time)
    studio.stage.begin()
    breu.update(dt)
    breu.show()
    studio.stage.end()
  }
  scene.close = () => {
    off()
    breu.dispose()
  }
  return scene
}

const TIPS = ['wing3', 'wing4', 'ray2', 'ray3', 'ray4'].flatMap((name) => [`${name}R`, `${name}L`])
const turn = new Float32Array(4)
const seat = [0, 0, 0]
let bones = null

export function buried({ me, body }) {
  const { stage } = me.realm
  const { puppet } = stage.casts.get('breu')
  bones ??= Object.values(stage.bones('breu', TIPS))
  attitude(body.flyer.yaw + body.twirl, body.pitch, body.roll, turn)
  return Math.max(...bones.map((bone) => {
    puppet.spot(bone, seat)
    rotate(turn, 0, seat[0] * SIZE, seat[1] * SIZE, seat[2] * SIZE, seat, 0)
    return field.floor(me.spot[0] + seat[0], me.spot[2] + seat[2]) - me.spot[1] - body.heave - seat[1]
  }))
}

export function hunt({ tries = 90, seconds = 45, each = null, ...where } = {}) {
  const scene = meadow(where)
  const { breu, prey, step, tales } = scene
  const log = { scene, began: false, goat: null, miss: 9, thrown: null, pace: 0, low: 99, still: 99, dive: 0, dig: -99, brush: 99, end: 0 }
  for (let i = 0; i < tries && !log.began; i++) {
    step()
    log.began = breu.perform('snatch')
  }
  scene.time = 0
  tales.length = 0
  let old = null
  while (log.began && breu.act !== 'away' && scene.time < seconds) {
    step()
    if (breu.act === 'away') break
    const { spot, velocity } = breu.flyer
    if (breu.body.standing < 0.2) {
      log.low = Math.min(log.low, spot[1] - field.floor(spot[0], spot[2]))
      if (!log.goat) log.dive = Math.max(log.dive, Math.hypot(...velocity))
      else if (!log.thrown) {
        log.still = Math.min(log.still, Math.hypot(...velocity))
        log.dig = Math.max(log.dig, buried(breu))
      }
    }
    const goat = prey.goats.find(({ held }) => held)
    if (goat) {
      log.goat ??= goat
      const { tx, ty, tz } = goat.leap
      if (!log.thrown) {
        const palm = talon(breu.me)
        const gap = Math.hypot(tx - palm[0], ty - palm[1], tz - palm[2])
        const since = scene.time - tales.find(([name]) => name === 'prey')[1]
        if (since > 0.8 && breu.act === 'snatch') log.brush = Math.min(log.brush, ty - field.floor(tx, tz))
        if (since < 0.05) log.miss = Math.min(log.miss, gap)
        else if (since > 0.5 && gap > 0.05) log.thrown = { time: scene.time, at: inward(tx, tz), high: ty - FLOOR }
      }
      if (old) log.pace = Math.max(log.pace, Math.hypot(tx - old[0], ty - old[1], tz - old[2]) * (where.fps ?? 60))
      old = [tx, ty, tz]
    }
    each?.(scene, log)
  }
  log.end = scene.time
  return log
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const fps = Number(process.argv[2] ?? 60)
  const seeds = Number(process.argv[3] ?? 1)
  const from = performance.now()
  let caught = 0
  let all = 0
  for (const at of PLACES) for (let seed = 0; seed < seeds; seed++) {
    const { scene, began, goat, miss, thrown, pace, low, still, dive, dig, end } = hunt({ at, fps, warm: 41 + seed * 7 })
    all++
    caught += goat?.gone ? 1 : 0
    const told = scene.tales.map(([name, time]) => `${time.toFixed(1)}:${name}`).join(' ')
    console.log(at.join().padEnd(9), !began ? 'nao comecou' : goat?.gone ? 'pegou' : 'FALHOU', `mergulho ${dive.toFixed(0)} m/s, rente ${low.toFixed(1)} m, na garra a ${miss.toFixed(2)} m, ponta da asa a ${(-dig).toFixed(1)} m do chao, carga nunca abaixo de ${still.toFixed(0)} m/s, solta em ${thrown?.time.toFixed(1)} s a ${thrown?.at.map((one) => one.toFixed(0))} e ${thrown?.high.toFixed(0)} m do chao, cabra ate ${pace.toFixed(0)} m/s, ${end.toFixed(1)} s,`, told)
    scene.close()
  }
  console.log(`${caught} de ${all} a ${fps} quadros por segundo, ${((performance.now() - from) / 1000).toFixed(0)} s de conta`)
  process.exit(0)
}
