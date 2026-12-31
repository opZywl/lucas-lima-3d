import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import './dragoes.hook.mjs'
const { Driver, follow, layout, openWorld, wrap } = await import('./dragoes.world.mjs')
const { Breu } = await import('../src/wings/beasts/breu.ts')
const { SIZE, TALL } = await import('../src/wings/beasts/breu/body.ts')
const { Route } = await import('../src/wings/sky/route.ts')
const { Eye } = await import('./dragoes.breu.eye.mjs')
const { inward } = await import('../src/lair/plan.ts')
const { closed } = await import('../src/wings/closed.ts')

const { roads } = layout
const FAR = 300
const HEEDED = 38 + (92 * SIZE) / 8.2
const back = (points) => [...points].reverse()
const sail = (points, n = 420) => {
  const route = new Route(points, false, 4)
  return Array.from({ length: n }, (_, i) => [...route.at((route.length * i) / (n - 1), [0, 0, 0])])
}
const inside = (points, test) => points.filter(([x, , z]) => test(x, z))
const west = inside(roads.west.points, (x) => x > -205)
const SQUARE = [[-60, -326], [-44, -326], [-27, -321], [-22, -310], [-12, -302], [0, -298], [12, -302], [22, -310], [29, -321], [44, -326], [60, -326]]

export const LIVES = {
  lucas: { points: [...back(roads.north.points), ...west, ...back(west), ...roads.south.points], speed: 14, region: 'lucas' },
  praia: { points: [...inside(roads.ring_sw.points, (x, z) => z > 180), ...roads.beach.points, ...roads.lighthouse.points], speed: 13, region: 'praia' },
  serra: { points: [...back(roads.west.points), ...roads.west.points, ...back(inside(roads.ring_nw.points, (x) => x < -190)), ...inside(roads.ring_nw.points, (x) => x < -190), ...roads.summit.points], speed: 13, region: 'serra' },
  natal: { points: [...back(inside(roads.ring_nw.points, (x, z) => z < -205)), ...SQUARE.map(([x, z]) => [x, 0, z]), ...back(inside(roads.ring_e.points, (x, z) => z < -205 && !closed(x, z, 20)))], speed: 11, region: 'natal' },
  norte: { points: sail([[120, 0, -545], [-60, 0, -530], [-200, 0, -535], [-330, 0, -490], [-430, 0, -400], [-505, 0, -300], [-545, 0, -240]]), speed: 13, afloat: true, region: 'natal' },
  sul: { points: sail([[-60, 0, 510], [106, 0, 510], [190, 0, 505], [270, 0, 490], [360, 0, 400], [451, 0, 309]]), speed: 13, afloat: true, region: 'praia' },
  oeste: { points: sail([[-430, 0, 400], [-500, 0, 330], [-545, 0, 250], [-546, 0, 205], [-562, 0, 165], [-580, 0, 110], [-578, 0, 72], [-556, 0, 48], [-528, 0, 28], [-512, 0, 0], [-510, 0, -40], [-518, 0, -80], [-544, 0, -108], [-560, 0, -135], [-542, 0, -200], [-526, 0, -260]]), speed: 12, afloat: true, region: 'serra', home: true }
}
LIVES.natal.points = LIVES.natal.points.filter(Boolean)

export async function life(name, { minutes = 60, DT = 1 / 48, seed = 1, watch = null, busy = null } = {}) {
  const kit = await openWorld()
  const { realm, car, studio, field, events, climate, sounds } = kit
  const { points: road, speed, afloat = false, region, home = false } = LIVES[name]
  const points = road.map(([x, y, z]) => [x, afloat ? 0 : field.floor(x, z), z])
  climate.weights = { [region]: 1 }
  climate.biome = region
  climate.night = region === 'natal' ? 1 : region === 'serra' ? 0.15 : 0
  if (home) {
    let raw = readFileSync(new URL('../public/assets/sanctuary/giant.bin', import.meta.url))
    if (raw[0] === 0x1f) raw = gunzipSync(raw)
    const { meta } = JSON.parse(raw.subarray(4, 4 + raw.readUInt32LE(0)).toString('utf8'))
    const giant = { act: 'sleep', blades: new Float32Array(40), root: (k) => meta.blades[k], poke: () => true }
    realm.joined.sanctuary = { giant, inside: 0 }
  }
  let dice = seed * 7919
  const random = () => (dice = (dice * 16807) % 2147483647) / 2147483647
  const breu = new Breu(realm)
  const tales = {}
  events.on('dragon', ({ kin, act }) => kin === 'breu' && (tales[act] = (tales[act] ?? 0) + 1))
  const spends = []
  const found = { scenes: [], met: [], acts: {}, twice: [], pace: 0, where: '', turn: 0, spun: '', near: 1e9, close: '', touch: 0, spots: new Map(), solid: [], rover: 0, cost: 0, worst: 0, frames: 0, tales, line: 1e9, crossed: '', block: 0, blocked: '' }
  const eye = new Eye()
  let time = 0
  let old = null
  let was = ''
  let folded = false
  let shown = 0
  let last = 0
  let begun = 0
  let stood = 0
  let sat = 0
  let halt = 120 + random() * 60
  let honk = 40
  let stormy = 260
  car.lights = true
  const driver = new Driver(car, points, { speed, afloat })
  driver.at = driver.length * random() * 0.6
  driver.index = 0
  let way = 1
  driver.step(DT)
  follow(studio.camera, car, 0)
  while (time < minutes * 60) {
    time += DT
    halt -= DT
    honk -= DT
    stormy -= DT
    if (halt < 0) {
      driver.speed = driver.speed ? 0 : speed * (0.8 + random() * 0.5)
      halt = driver.speed ? 100 + random() * 120 : 22 + random() * 16
    }
    if (honk < 0) {
      honk = 45 + random() * 60
      events.emit('horn', { position: car.position })
    }
    if (stormy < 0) {
      realm.rage = !realm.rage
      stormy = realm.rage ? 80 : 500
      events.emit('happening', { id: 'storm', state: realm.rage ? 'start' : 'end' })
    }
    if (!driver.step(DT)) {
      way = -way
      driver.points = [...driver.points].reverse()
      driver.sums = driver.sums.map((_, i) => driver.sums[driver.sums.length - 1] - driver.sums[driver.sums.length - 1 - i])
      driver.at = 0.01
      driver.index = 0
      driver.now = 2
    }
    if (!driver.speed && driver.now < 0.2) car.velocity.set(0, 0, 0)
    follow(studio.camera, car, DT)
    studio.stage.sight.aim(studio.camera)
    realm.update(DT, time)
    const from = performance.now()
    breu.update(DT)
    breu.show()
    const spent = performance.now() - from
    spends.push(spent)
    if (time > 5) found.worst = Math.max(found.worst, spent)
    found.frames++
    busy?.(kit, breu, time, DT)
    sounds.length = 0
    if (breu.act === 'away') {
      if (was) {
        found.scenes.at(-1).seen = shown - begun
        found.scenes.at(-1).long = time - found.scenes.at(-1).at
        if (shown - begun > 1.1) last = time
      }
      was = ''
      old = null
      folded = false
      continue
    }
    const { spot, yaw } = breu.flyer
    if (!Number.isFinite(spot[0] + spot[1] + spot[2] + yaw)) throw new Error(`${name}: not a number in ${breu.act}`)
    if (!was) {
      const before = found.scenes.at(-1)?.name
      if (before === breu.plan.last) found.twice.push(`${before}@${time.toFixed(0)}`)
      found.scenes.push({ name: breu.plan.last, at: time, seen: 0, long: 0, good: 0, size: 0, car: 0, solid: 0, out: 0, near: 1e9, place: [car.position.x, car.position.z, way] })
      found.acts[breu.plan.last] = (found.acts[breu.plan.last] ?? 0) + 1
      begun = shown
    }
    was = breu.act
    stood = breu.body.standing > 0.25 ? 1.1 : Math.max(0, stood - DT)
    const gone = breu.body.fade > 0.9
    const where = `${breu.name}/${breu.act}/${breu.clock.toFixed(1)}@${[...spot].map((v) => v.toFixed(0))}`
    if (!gone && breu.about && !realm.hidden(spot[0], spot[1], spot[2], 4) && breu.me.gap < FAR) {
      if (shown - begun <= 1.1 && shown + DT - begun > 1.1) found.met.push(time - last)
      shown += DT
      eye.judge(realm, car, field, spot, breu.me.gap < (breu.name === 'home' ? 280 : HEEDED), DT)
      const scene = found.scenes.at(-1)
      if (eye.good) scene.good += DT
      else if (eye.car >= 3) scene.car += DT
      else if (eye.solid >= 3) scene.solid += DT
      else if (eye.out >= 5) scene.out += DT
      if (eye.share >= 0.4) scene.size = Math.max(scene.size, eye.size)
      scene.near = Math.min(scene.near, breu.me.gap)
    }
    if (old && !breu.bolting && !folded && !gone) {
      const pace = Math.hypot(spot[0] - old[0], spot[1] - old[1], spot[2] - old[2]) / DT
      if (process.env.RITMO && pace > Number(process.env.RITMO)) console.log('  ritmo', where, pace.toFixed(0), 'de', [old[0], old[1], old[2]].map((v) => v.toFixed(1)).join(), 'a', [...spot].map((v) => v.toFixed(1)).join(), 'v', [...breu.flyer.velocity].map((v) => v.toFixed(0)).join(), 'livre', breu.flyer.trusted, 'fade', breu.body.fade.toFixed(2))
      if (pace > found.pace) {
        found.pace = pace
        found.where = where
      }
      const turn = Math.abs(wrap(yaw - old[3])) / DT
      if (turn > found.turn) {
        found.turn = turn
        found.spun = where
      }
      const gap = Math.hypot(spot[0] - car.position.x, spot[1] - car.position.y, spot[2] - car.position.z)
      if (process.env.PERTO && gap < Number(process.env.PERTO)) console.log('  perto', where, gap.toFixed(1), 'em', [...spot].map((v) => v.toFixed(1)).join(), 'carro', [car.position.x, car.position.y, car.position.z].map((v) => v.toFixed(1)).join(), 'v', car.speed.toFixed(1), 'fade', breu.body.fade.toFixed(2), 'dobra', breu.bolting)
      if (gap < found.near) {
        found.near = gap
        found.close = where
      }
      const own = (home && Math.hypot(spot[0] + 606, spot[2] + 40) < 84) || (breu.flyer.trusted && Math.hypot(...inward(spot[0], spot[2])) < 75)
      if (!stood && !own && field.shuts(spot[0], spot[1], spot[2])) {
        found.touch += DT
        if (process.env.TOQUE) console.log('  toque', breu.act, 'fase', breu.clock.toFixed(2), 'em', [...spot].map((v) => v.toFixed(1)).join(','), 'chao', field.floor(spot[0], spot[2]).toFixed(1), 'capa', field.cover(spot[0], spot[2], 0.3).toFixed(1), 'vel', [...breu.flyer.velocity].map((v) => v.toFixed(1)).join(','), 'livre', breu.flyer.trusted, 'dobra', breu.bolting)
        const key = `${breu.act}@${[...spot].map((v) => Math.round(v / 10) * 10)}`
        found.spots.set(key, (found.spots.get(key) ?? 0) + DT)
      }
      for (const { x, y, z, r } of realm.rovers) if (Math.hypot(spot[0] - x, spot[1] - y, spot[2] - z) < r + 1) found.rover += DT
    }
    if (folded && !breu.bolting && breu.body.fade < 0.5) {
      const own = home && Math.hypot(spot[0] + 606, spot[2] + 40) < 84
      if (!own && breu.body.standing < 0.3 && field.hits(spot[0], spot[1], spot[2], 2, 1.4)) found.solid.push(where)
      if (!own && breu.body.standing > 0.7 && breu.me.floor === breu.me.earth && Math.abs(spot[1] - field.floor(spot[0], spot[2]) - TALL * 0.8) > TALL * 0.7) found.solid.push(`${where} chao ${field.floor(spot[0], spot[2]).toFixed(1)}`)
    }
    if (breu.bolting) {
      const eye = studio.camera.position
      const dx = car.position.x - eye.x
      const dy = car.position.y - eye.y
      const dz = car.position.z - eye.z
      const k = Math.max(0, Math.min(1, ((spot[0] - eye.x) * dx + (spot[1] - eye.y) * dy + (spot[2] - eye.z) * dz) / (dx * dx + dy * dy + dz * dz || 1)))
      const off = Math.hypot(spot[0] - eye.x - dx * k, spot[1] - eye.y - dy * k, spot[2] - eye.z - dz * k)
      if (off < found.line) {
        found.line = off
        found.crossed = where
      }
    }
    if (!afloat && !gone && breu.body.standing > 0.6 && realm.lanes.locate(spot[0], spot[2]) >= 0 && spot[1] - field.floor(spot[0], spot[2]) < TALL + 1) {
      sat += DT
      if (sat > found.block) {
        found.block = sat
        found.blocked = `${where} carro ${breu.me.gap.toFixed(0)} m a ${driver.now.toFixed(0)} m/s`
      }
    } else sat = 0
    folded = breu.bolting
    old = [spot[0], spot[1], spot[2], yaw]
    watch?.(found, breu, time)
  }
  breu.dispose()
  spends.sort((a, b) => a - b)
  const calm = spends.slice(0, Math.ceil(spends.length * 0.99))
  found.cost = calm.reduce((sum, one) => sum + one, 0) / calm.length
  found.shown = shown
  found.first = found.met[0] ?? 1e9
  found.wait = Math.max(...found.met, minutes * 60 - last)
  return found
}

export const views = (scenes) => {
  const kinds = new Map()
  for (const scene of scenes) {
    const one = kinds.get(scene.name) ?? { n: 0, seen: 0, good: 0, size: 0, car: 0, solid: 0, out: 0, near: 0, none: 0 }
    one.n++
    for (const key of ['seen', 'good', 'size', 'car', 'solid', 'out']) one[key] += scene[key]
    one.near += Math.min(scene.near, 200)
    if (scene.good < 1) one.none++
    kinds.set(scene.name, one)
  }
  for (const [name, one] of [...kinds].sort((a, b) => b[1].n - a[1].n)) {
    const mean = (key, places = 1) => (one[key] / one.n).toFixed(places)
    console.log('  ', name.padEnd(9), String(one.n).padStart(3), 'visto', mean('seen'), 'bem', mean('good'), 'tamanho', mean('size', 0), 'atras do carro', mean('car'), 'de solidos', mean('solid'), 'fora', mean('out'), 'perto', mean('near', 0), 'fracas', one.none)
  }
}

export const print = (name, found) => {
  const mean = found.met.reduce((a, b) => a + b, 0) / (found.met.length || 1)
  console.log(name, `encontros ${found.met.length}, primeiro ${found.first.toFixed(0)} s, espera media ${mean.toFixed(0)} s, maior ${found.wait.toFixed(0)} s, visto ${found.shown.toFixed(0)} s`)
  console.log('  atos', JSON.stringify(found.acts), 'repetidos', found.twice.join(' ') || 'nenhum')
  console.log('  contos', JSON.stringify(found.tales))
  console.log('  ritmo', found.pace.toFixed(0), found.where, 'giro', found.turn.toFixed(1), found.spun, 'perto', found.near.toFixed(1), found.close)
  console.log('  toque', found.touch.toFixed(2), 's', [...found.spots].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k}=${v.toFixed(2)}`).join(' '), 'balao', found.rover.toFixed(2), 'solido', found.solid.length, found.solid.slice(0, 3).join(' '))
  console.log('  dobra perto da linha da camera', found.line.toFixed(1), found.crossed, 'na estrada', found.block.toFixed(1), 's', found.blocked)
  console.log('  custo', found.cost.toFixed(3), 'ms, pior', found.worst.toFixed(1), 'ms')
}

if (process.argv[1]?.endsWith('dragoes.breu.life.mjs')) {
  const minutes = Number(process.argv[3] ?? 60)
  for (const name of (process.argv[2] ?? Object.keys(LIVES).join()).split(',')) {
    const from = performance.now()
    const found = await life(name, { minutes, seed: Number(process.argv[4] ?? 1) })
    print(name, found)
    views(found.scenes)
    if (process.argv[5]) for (const one of found.scenes) if (process.argv[5] === 'x' || process.argv[5].split(',').includes(one.name)) console.log('   ', one.at.toFixed(0), one.name, 'visto', one.seen.toFixed(1), 'de', one.long.toFixed(1), 'bem', one.good.toFixed(1), 'tamanho', one.size.toFixed(0), 'carro', one.car.toFixed(1), 'solidos', one.solid.toFixed(1), 'fora', one.out.toFixed(1), 'perto', one.near.toFixed(0), 'em', one.place.map((v) => Math.round(v)).join())
    console.log('  levou', ((performance.now() - from) / 1000).toFixed(1), 's')
  }
}
