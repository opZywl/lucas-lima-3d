import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import './dragoes.hook.mjs'
const { Driver, follow, layout, openWorld, wrap } = await import('./dragoes.world.mjs')
const { Breu } = await import('../src/wings/beasts/breu.ts')
const { IDEAS } = await import('../src/wings/beasts/breu/plan.ts')
const { TALL } = await import('../src/wings/beasts/breu/body.ts')
const { Route } = await import('../src/wings/sky/route.ts')
const { closed } = await import('../src/wings/closed.ts')

export const DT = 1 / 60
export const kit = await openWorld()
const { realm, car, studio, field, events, climate, ground } = kit

let raw = readFileSync(new URL('../public/assets/sanctuary/giant.bin', import.meta.url))
if (raw[0] === 0x1f) raw = gunzipSync(raw)
const { meta } = JSON.parse(raw.subarray(4, 4 + raw.readUInt32LE(0)).toString('utf8'))
export const giant = { act: 'sleep', blades: new Float32Array(40), root: (k) => meta.blades[k], poked: 0, poke: () => ((giant.poked++), true) }
export const sanctuary = { giant, inside: 0 }

const NATAL = -205
const NIGHTS = { lucas: 1, natal: 0.85, praia: 0, serra: 0.08 }
const PRAIA = 205
const SERRA = -190
export const regionOf = (x, z) => (z < NATAL ? 'natal' : z > PRAIA ? 'praia' : x < SERRA ? 'serra' : 'lucas')
export const air = (x, z) => {
  const region = regionOf(x, z)
  climate.weights = { [region]: 1 }
  climate.biome = region
  climate.night = NIGHTS[region]
}

export const sail = (points, n = 160) => {
  const route = new Route(points, false, 4)
  return Array.from({ length: n }, (_, i) => [...route.at((route.length * i) / (n - 1), [0, 0, 0])])
}

export const TRACKS = {
  ...Object.fromEntries(Object.entries(layout.roads).map(([name, { points }]) => [name, { points, speed: 13 }])),
  norte: { points: sail([[-60, 0, -500], [-150, 0, -520], [-260, 0, -500], [-360, 0, -450], [-430, 0, -380]]), speed: 12, afloat: true },
  sul: { points: sail([[-60, 0, 510], [106, 0, 510], [190, 0, 505], [270, 0, 490], [360, 0, 400], [451, 0, 309]]), speed: 12, afloat: true },
  farol: { points: sail([[90, 0, 510], [160, 0, 490], [210, 0, 460], [236, 0, 408]]), speed: 11, afloat: true },
  chegada: { points: sail([[-430, 0, 400], [-500, 0, 330], [-545, 0, 250], [-546, 0, 205], [-562, 0, 165], [-580, 0, 110], [-578, 0, 72], [-556, 0, 48], [-528, 0, 28], [-514, 0, 0], [-518, 0, -34]]), speed: 12, afloat: true }
}

const shut = (field, lanes, [x, , z]) => {
  if (field.cover(x, z, 1.6) === 0) return false
  const at = lanes.locate(x, z, field.floor(x, z))
  return at < 0 || lanes.need(at, lanes.side(at, x, z), 1) > 2.6
}

export function play(breu, name, track, { from = 0.3, seconds = 60, still = false, watch = null } = {}) {
  const { points, speed, afloat = false } = TRACKS[track]
  const driver = new Driver(car, points, { speed: still ? 0 : speed, afloat })
  driver.at = driver.length * from
  driver.now = still ? 0 : speed
  driver.step(0)
  driver.step(DT)
  if (still) car.velocity.set(0, 0, 0)
  follow(studio.camera, car, 0)
  studio.stage.sight.aim(studio.camera)
  air(car.position.x, car.position.z)
  const stats = { began: false, time: 0, pace: 0, where: '', turn: 0, touch: 0, near: 1e9, shown: 0, tales: [], folds: 0, solid: 0, acts: new Set() }
  const off = events.on('dragon', ({ kin, act }) => kin === 'breu' && stats.tales.push(act))
  realm.update(DT, 10)
  breu.wait = 1e9
  breu.update(DT)
  if (closed(car.position.x, car.position.z) || !breu.perform(name)) {
    off?.()
    return stats
  }
  stats.began = true
  let old = null
  let folded = false
  let time = 10
  while (breu.act !== 'away' && stats.time < seconds) {
    time += DT
    if (!driver.step(DT) && !name.startsWith('home')) break
    if (still) car.velocity.set(0, 0, 0)
    air(car.position.x, car.position.z)
    follow(studio.camera, car, DT)
    studio.stage.sight.aim(studio.camera)
    realm.update(DT, time)
    breu.wait = 1e9
    breu.update(DT)
    breu.show()
    stats.time += DT
    if (breu.act === 'away') break
    stats.acts.add(breu.act)
    const { spot, yaw } = breu.flyer
    if (!Number.isFinite(spot[0] + spot[1] + spot[2] + yaw)) throw new Error(`${name}: not a number in ${breu.act} ${breu.clock}`)
    const home = Math.hypot(spot[0] + 606, spot[2] + 40) < 82
    if (old && !breu.bolting && !folded && breu.body.fade < 0.9) {
      const pace = Math.hypot(spot[0] - old[0], spot[1] - old[1], spot[2] - old[2]) / DT
      if (pace > stats.pace) {
        stats.pace = pace
        stats.where = `${breu.act}/${breu.clock.toFixed(1)}`
      }
      stats.turn = Math.max(stats.turn, Math.abs(wrap(yaw - old[3])) / DT)
      stats.near = Math.min(stats.near, Math.hypot(spot[0] - car.position.x, spot[1] - car.position.y, spot[2] - car.position.z))
      if (breu.body.standing < 0.3 && !home && field.shuts(spot[0], spot[1], spot[2])) {
        stats.touch += DT
        stats.touched ??= `${breu.act}/${breu.clock.toFixed(1)} ${[...spot].map((v) => v.toFixed(0))}`
      }
    }
    if (folded && !breu.bolting) {
      stats.folds++
      if (!home && breu.body.fade < 0.5 && breu.body.standing < 0.3 && field.hits(spot[0], spot[1], spot[2], 2, 1.4)) stats.solid++
      if (!home && breu.body.fade < 0.5 && breu.body.standing > 0.7 && breu.me.floor === breu.me.earth && (shut(field, realm.lanes, spot) || Math.abs(spot[1] - field.floor(spot[0], spot[2]) - TALL) > TALL * 0.94)) stats.solid++
    }
    if (breu.about && !realm.hidden(spot[0], spot[1], spot[2], 5)) stats.shown += DT
    folded = breu.bolting
    old = [spot[0], spot[1], spot[2], yaw]
    watch?.(stats, breu)
  }
  off?.()
  return stats
}

if (process.argv[1]?.endsWith('dragoes.breu.acts.mjs')) {
  const wanted = (process.argv[2] ?? 'tudo').split(',')
  const names = wanted[0] === 'tudo' ? IDEAS.map(({ name }) => name).filter((name) => name !== 'home') : wanted
  const tracks = process.argv[3]?.split(',') ?? Object.keys(TRACKS)
  const spots = [0.12, 0.3, 0.5, 0.7, 0.86]
  for (const name of names) {
    const home = name.startsWith('home')
    realm.joined.sanctuary = home ? sanctuary : undefined
    let tried = 0
    let began = 0
    const all = { time: [], pace: 0, turn: 0, touch: 0, near: 1e9, shown: [], solid: 0, where: '', tales: new Map(), acts: new Set(), places: new Set() }
    for (const track of home ? ['chegada'] : tracks) for (const from of spots) {
      car.lights = true
      realm.storm = name === 'storm' ? 1 : 0
      const breu = new Breu(realm)
      breu.body.springs
      tried++
      try {
        const got = play(breu, name, track, { from, seconds: home ? 90 : 60 })
        if (got.began) {
          began++
          all.time.push(got.time)
          if (got.pace > all.pace) {
            all.pace = got.pace
            all.where = `${got.where} ${track}@${from}`
          }
          all.turn = Math.max(all.turn, got.turn)
          if (got.touch > all.touch) all.touched = `${got.touched} ${track}@${from}`
          all.touch = Math.max(all.touch, got.touch)
          all.near = Math.min(all.near, got.near)
          all.shown.push(got.shown)
          all.solid += got.solid
          for (const tale of got.tales) all.tales.set(tale, (all.tales.get(tale) ?? 0) + 1)
          for (const act of got.acts) all.acts.add(act)
          all.places.add(track)
        }
      } catch (error) {
        console.log(name, track, from, 'ERRO', error.stack.split('\n').slice(0, 4).join(' | '))
      }
      breu.dispose()
    }
    const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0)
    console.log(name.padEnd(12), `${began}/${tried}`, 'dura', mean(all.time).toFixed(1), 'visto', mean(all.shown).toFixed(1), 'ritmo', all.pace.toFixed(0), all.where, 'giro', all.turn.toFixed(1), 'perto', all.near.toFixed(1), 'toque', all.touch.toFixed(2), all.touched ?? '', 'solido', all.solid, [...all.tales].map(([k, v]) => `${k}:${v}`).join(' '), '|', [...all.acts].join(','))
  }
}
