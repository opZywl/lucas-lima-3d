import './cacadores.hook.mjs'
import './dragoes.hook.mjs'
import { readFileSync } from 'node:fs'
import { Quaternion, Vector3 } from 'three/webgpu'

const { openHunt } = await import('./cacadores.rig.ts')
const { assets, openStudio } = await import('./dragoes.raster.mjs')
const { Driver, follow, layout, seededDice, wrap } = await import('./dragoes.world.mjs')
const { Events } = await import('../src/core/events.ts')
const { raise, stamp } = await import('../src/lair/bulk.ts')
const { openCrate } = await import('../src/sanctuary/crate.ts')
const { Beasts } = await import('../src/wings/beasts/beasts.ts')
const { Birds } = await import('../src/wings/birds/birds.ts')
const { Dragons } = await import('../src/wings/sky/dragons.ts')

export const BOX = { west: 134, east: 372, north: -216, south: 208 }
export const gap = (x, z) => Math.hypot(Math.max(BOX.west - x, 0, x - BOX.east), Math.max(BOX.north - z, 0, z - BOX.south))
const rad = Math.PI / 180
const sunOf = ({ azimuth, elevation }) => new Vector3(Math.sin(azimuth * rad) * Math.cos(elevation * rad), Math.sin(elevation * rad), -Math.cos(azimuth * rad) * Math.cos(elevation * rad))
const biome = (id) => ({ id, data: JSON.parse(readFileSync(new URL(`../public/assets/biomes/${id}.json`, import.meta.url))) })
const { roads } = layout
const back = (points) => [...points].reverse()

export async function openAll({ tier = 'low', seed = 5 } = {}) {
  const rig = await openHunt({ tier, seed })
  const events = new Events()
  const car = { position: new Vector3(), quaternion: new Quaternion(), velocity: new Vector3(), forward: new Vector3(0, 0, -1), speed: 0, airborne: false, afloat: false }
  const climate = { weights: { lucas: 1 }, biome: 'lucas', night: 0, wind: new Vector3(), wet: 0 }
  const studio = await openStudio({ tier, ctx: { events, car, climate, ground: rig.ground } })
  const { stage, ctx, camera } = studio
  const mist = Object.fromEntries(['puff', 'drop', 'ring', 'crown', 'burst', 'spark', 'dust', 'ash', 'soot'].map((name) => [name, () => {}]))
  const dragons = new Dragons(ctx, stage, mist, layout.pads)
  const birds = await Birds.create(ctx, stage)
  for (const id of ['praia', 'natal', 'serra']) birds.add(biome(id))
  const beasts = await Beasts.open({ ctx, stage, mist, roads, family: dragons })
  const { realm, breu, trio, pack } = beasts
  const { meta } = await openCrate(await assets.binary('lair/far.bin'), { x: 0, y: 0, z: 0 })
  raise(meta)
  stamp(realm.field, meta)
  beasts.join({ regions: { data: new Map([['natal', biome('natal').data]]) }, physics: rig.physics, engine: { sky: { sunDirection: sunOf(layout.suns.lucas) } }, people: null, rig: { kick() {}, heed() {} }, audio: { play() {} }, ui: { settings: { reduced: false } } })
  rig.world.wings.beasts = beasts
  rig.hunt.meet(pack)
  const probes = []
  const draw = stage.draw.bind(stage)
  stage.draw = (extra, x, y, z, ...rest) => {
    for (const probe of probes) probe(extra.kin, x, y, z)
    return draw(extra, x, y, z, ...rest)
  }
  let clock = 0
  const step = (dt) => {
    clock += dt
    const frame = { dt, time: clock, frame: 0 }
    stage.begin()
    dragons.update(frame)
    birds.update(frame)
    beasts.update(frame)
    dragons.show(dt)
    beasts.show()
    birds.show()
    stage.end()
    rig.state.position.copy(car.position)
    rig.state.velocity.copy(car.velocity)
    rig.state.afloat = car.afloat
    rig.camera.quaternion.copy(camera.quaternion)
    rig.camera.fov = camera.fov
    rig.camera.updateProjectionMatrix()
    rig.step(dt, camera.position, false)
  }
  return { rig, realm, breu, trio, pack, beasts, birds, dragons, stage, car, camera, events, climate, probes, step, get clock() { return clock } }
}

const LAKE = [[205, 40], [225, 20], [235, 55], [215, 95], [235, 140], [270, 185], [320, 175], [345, 120], [330, 70], [290, 50], [250, 20], [220, 5]]
const lap = (points, n = 40) => points.flatMap((a, i) => {
  const b = points[(i + 1) % points.length]
  return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, 15, a[1] + ((b[1] - a[1]) * k) / n])
})
const near = (points, test) => points.filter(([x, , z]) => test(gap(x, z)))

export const TRIPS = {
  dentro: () => [['castle', 13], ['row', 11], ['grove', 13], ['haven', 9], ['shore', 14]].map(([name, speed]) => ({ points: roads[name].points, speed })),
  borda: () => [{ points: near(roads.ring_e.points, (v) => v < 260), speed: 14 }, { points: back(near(roads.ring_e.points, (v) => v < 260)), speed: 18 }, { points: roads.east.points, speed: 14 }, { points: back(roads.east.points), speed: 16 }],
  volta: () => [{ points: roads.north.points, speed: 14 }, { points: roads.east.points, speed: 15 }, { points: back(roads.east.points), speed: 15 }, { points: back(roads.ring_e.points), speed: 15 }, { points: roads.beach.points, speed: 13 }, { points: roads.ring_e.points, speed: 15 }],
  lago: () => [{ points: lap(LAKE), speed: 9, afloat: true, level: 0.5 }]
}

export async function wander(name, { minutes = 30, seed = 1, tier = 'low', DT = 1 / 30, world = null, watch = null } = {}) {
  const w = world ?? (await openAll({ tier, seed }))
  const { car, camera, breu, trio, events, realm, probes, rig } = w
  const random = seededDice(seed * 7919 + 17)
  for (let i = 0; i < seed * 7; i++) breu.me.random()
  breu.fresh = false
  const found = { seconds: 0, inside: 0, kinds: {}, acts: {}, met: 0, seen: 0, ships: 1e9, tales: {}, wall: 0, deepest: {} }
  let spot = null
  const kind = (kin) => (found.kinds[kin] ??= { near: 1e9, box: 0, margin: 0, at: '' })
  let marks = new Map()
  probes.push((kin, x, y, z) => {
    const far = gap(x, z)
    const own = kind(kin)
    const mark = marks.get(kin) ?? 1e9
    if (far < mark) marks.set(kin, far)
    if (far < own.near) {
      own.near = far
      own.at = `${[x, y, z].map((v) => v.toFixed(0))} ${kin === 'breu' ? `${breu.name}/${breu.me.act}/${breu.me.clock.toFixed(1)}` : kin === 'brasa' ? trio.riders.map(({ act }) => act).join('+') : ''} carro ${car.position.x.toFixed(0)},${car.position.z.toFixed(0)}`
    }
  })
  events.on('dragon', ({ kin, act }) => (found.tales[`${kin} ${act}`] = (found.tales[`${kin} ${act}`] ?? 0) + 1))
  let was = ''
  let time = 0
  let honk = 20
  while (time < minutes * 60) {
    for (const { points, speed, afloat = false, level = 0.62 } of TRIPS[name]()) {
      if (time >= minutes * 60) break
      const driver = new Driver(car, points, { speed, afloat, level })
      follow(camera, car, 0)
      let halt = 30 + random() * 60
      let going = true
      while (going && time < minutes * 60) {
        time += DT
        halt -= DT
        honk -= DT
        if (halt < 0) {
          driver.speed = driver.speed ? 0 : speed * (0.8 + random() * 0.6)
          halt = driver.speed ? 40 + random() * 80 : 14 + random() * 50
        }
        if (honk < 0) {
          honk = 12 + random() * 40
          events.emit('horn', { position: car.position })
        }
        going = driver.step(DT)
        if (!driver.speed && driver.now < 0.2) car.velocity.set(0, 0, 0)
        follow(camera, car, DT)
        marks.clear()
        w.step(DT)
        found.seconds += DT
        if (gap(car.position.x, car.position.z) === 0) found.inside += DT
        for (const [kin, far] of marks) {
          const own = kind(kin)
          if (far === 0) own.box += DT
          else if (far < 25) own.margin += DT
        }
        for (const { ship } of rig.hunt.vessels.list) if (ship.mode !== 'away') found.ships = Math.min(found.ships, gap(ship.x, ship.z))
        if (breu.name !== was) {
          was = breu.name
          if (was) found.acts[was] = (found.acts[was] ?? 0) + 1
        }
        watch?.(w, found, DT)
      }
    }
  }
  probes.length = 0
  return found
}

export const print = (name, { seconds, inside, kinds, acts, ships, tales }) => {
  console.log(`${name}: ${(seconds / 3600).toFixed(2)} h de jogo, ${((100 * inside) / seconds).toFixed(0)}% com o carro dentro do Mistico; navio mais perto ${ships.toFixed(0)} m`)
  for (const [kin, { near, box, margin, at }] of Object.entries(kinds)) console.log('  ', kin.padEnd(8), 'mais perto', near.toFixed(0).padStart(4), 'm | dentro da caixa', box.toFixed(1).padStart(7), 's | na folga de 25 m', margin.toFixed(1).padStart(7), 's |', at)
  console.log('   atos do Breu', JSON.stringify(acts))
  console.log('   contos', JSON.stringify(tales))
}

if (process.argv[1]?.endsWith('dragoes.mystic.mjs')) {
  const minutes = Number(process.argv[3] ?? 30)
  for (const name of (process.argv[2] ?? Object.keys(TRIPS).join()).split(',')) for (let seed = 1; seed <= Number(process.argv[4] ?? 1); seed++) {
    const from = performance.now()
    print(`${name} #${seed}`, await wander(name, { minutes, seed }))
    console.log('   levou', ((performance.now() - from) / 1000).toFixed(0), 's')
  }
  process.exit(0)
}
