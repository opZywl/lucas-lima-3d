import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import '../dev/dragoes.hook.mjs'

const { Driver, follow, layout, openWorld, wrap } = await import('../dev/dragoes.world.mjs')
const { Breu } = await import('../src/wings/beasts/breu.ts')
const { Coals } = await import('../src/wings/beasts/coals.ts')
const { Route } = await import('../src/wings/sky/route.ts')

const DT = 1 / 60
const { realm, car, studio, field, events, climate } = await openWorld()
const SEA = [[120, 0, -530], [-60, 0, -505], [-200, 0, -515], [-330, 0, -470], [-420, 0, -400], [-480, 0, -300], [-540, 0, -200], [-590, 0, -120], [-545, 0, -60], [-500, 0, -170], [-440, 0, -330], [-330, 0, -440], [-150, 0, -500], [120, 0, -530]]
const line = (points) => {
  const route = new Route(points, false, 4)
  return Array.from({ length: 700 }, (_, i) => [...route.at((route.length * i) / 699, [0, 0, 0])])
}

const SQUARE = [[0, -298], [-12, -302], [-22, -310], [-27, -321], [-44, -326], [-62, -326], [-44, -326], [-27, -328], [-27, -340], [-14, -355], [4, -357], [20, -350], [29, -336], [44, -328], [62, -326], [44, -324], [29, -321], [22, -310], [12, -302], [0, -298]]
const square = SQUARE.slice(1).flatMap(([x, z], i) => {
  const [ax, az] = SQUARE[i]
  const n = Math.ceil(Math.hypot(x - ax, z - az) / 3)
  return Array.from({ length: n }, (_, k) => [ax + ((x - ax) * k) / n, field.floor(ax + ((x - ax) * k) / n, az + ((z - az) * k) / n), az + ((z - az) * k) / n])
})

const live = (points, options, minutes) => {
  let time = 0
  let old = null
  let cost = 0
  let shown = 0
  const coals = new Coals(realm)
  const breu = new Breu(realm, coals)
  const scenes = []
  const off = events.on('dragon', ({ kin, act }) => {
    if (kin === 'breu' && ['prowl', 'pass', 'strike', 'escort'].includes(act)) scenes.push([act, time, shown, `${breu.x.toFixed(0)},${breu.z.toFixed(0)}`])
  })
  const worst = { pace: 0, turn: 0, touch: 0, near: 1e9, frames: 0, frame: 0, where: '', spots: new Map() }
  while (time < minutes * 60) {
    const driver = new Driver(car, points, options)
    follow(studio.camera, car, 0)
    while (time < minutes * 60 && driver.step(DT)) {
      time += DT
      follow(studio.camera, car, DT)
      studio.stage.sight.aim(studio.camera)
      realm.update(DT, time)
      const from = performance.now()
      breu.update(DT)
      coals.update(DT)
      const spent = performance.now() - from
      cost += spent
      worst.frame = Math.max(worst.frame, spent)
      const { spot, yaw } = breu.flyer
      if (breu.act === 'away') {
        old = null
        continue
      }
      worst.frames++
      if (breu.about && !realm.hidden(spot[0], spot[1], spot[2], 6)) shown += DT
      if (old && breu.body.fade < 0.95) {
        const pace = Math.hypot(spot[0] - old[0], spot[1] - old[1], spot[2] - old[2]) / DT
        const turn = Math.abs(wrap(yaw - old[3])) / DT
        if (pace > worst.pace) {
          worst.pace = pace
          worst.where = `${breu.act}/${breu.clock.toFixed(1)} @${[...spot].map((v) => v.toFixed(0))}`
        }
        worst.turn = Math.max(worst.turn, turn)
        if (breu.body.standing < 0.3 && breu.act !== 'leap' && breu.act !== 'alight') {
          worst.near = Math.min(worst.near, Math.hypot(spot[0] - car.position.x, spot[1] - car.position.y, spot[2] - car.position.z))
          if (field.hits(spot[0], spot[1], spot[2], 0.6, 0.6)) {
            worst.touch += DT
            if (process.env.PASSO) console.log('PASSO', breu.act, breu.clock.toFixed(2), [...spot].map((v) => v.toFixed(0)).join(), 'v', [...breu.flyer.velocity].map((v) => v.toFixed(0)).join(), 'carro', car.position.x.toFixed(0), car.position.z.toFixed(0), 'livre', field.lowest(spot[0], spot[2], 5.6, 3).toFixed(0))
            const key = `${breu.act}@${[...spot].map((v) => Math.round(v / 8) * 8)}`
            worst.spots.set(key, (worst.spots.get(key) ?? 0) + DT)
          }
        }
      }
      old = [spot[0], spot[1], spot[2], yaw]
    }
  }
  if (typeof off === 'function') off()
  const gaps = scenes.map(([, t], i) => t - (i ? scenes[i - 1][1] : 0))
  const count = {}
  for (const [act] of scenes) count[act] = (count[act] ?? 0) + 1
  return { scenes, gaps, worst, count, cost: (cost / (minutes * 3600)), shown }
}

const judge = (name, found) => {
  const { gaps, worst, count, cost, shown } = found
  console.log(name, count, 'primeira', gaps[0]?.toFixed(0), 's, maior espera', Math.max(...gaps).toFixed(0), 's, ritmo', worst.pace.toFixed(0), worst.where, 'giro', worst.turn.toFixed(1), 'perto', worst.near.toFixed(1), 'toque', worst.touch.toFixed(2), 's, visivel', shown.toFixed(0), 's, custo', cost.toFixed(4), 'ms, pior quadro', worst.frame.toFixed(1), 'ms')
  if (process.env.ONDE) found.scenes.forEach(([act, t, before, where], i) => console.log('CENA', act, t.toFixed(0), 's visto', ((found.scenes[i + 1]?.[2] ?? shown) - before).toFixed(1), where))
  if (process.env.ONDE) for (const [k, v] of [...worst.spots].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log('ONDE', k, v.toFixed(2))
  assert.ok(gaps.length > 2, `${name}: only ${gaps.length} scenes`)
  assert.ok(gaps[0] < 60, `${name}: first seen after ${gaps[0].toFixed(0)} s`)
  assert.ok(Math.max(...gaps) < 170, `${name}: waited ${Math.max(...gaps).toFixed(0)} s`)
  assert.ok(worst.pace < 78, `${name}: ${worst.pace.toFixed(0)} m/s in ${worst.where}`)
  assert.ok(worst.turn < 5.4, `${name}: turned at ${worst.turn.toFixed(1)} rad/s`)
  assert.ok(worst.near > 4.4, `${name}: came as near as ${worst.near.toFixed(1)} m`)
  assert.ok(worst.touch < 0.6, `${name}: touched something for ${worst.touch.toFixed(2)} s`)
}

test('ten minutes in the dark waters', () => {
  judge('mar escuro', live(line(SEA), { speed: 13, afloat: true }, 10))
})

test('ten minutes in the village night', () => {
  climate.night = 1
  climate.weights = { natal: 1 }
  const { points } = layout.roads.north
  const night = points.filter(([, , z]) => z < -205)
  judge('vila', live([...(night[0][2] > night[night.length - 1][2] ? night : [...night].reverse()), ...square, ...(night[0][2] > night[night.length - 1][2] ? [...night].reverse() : night)], { speed: 11 }, 10))
})

test('nobody sits where a train or a boat comes through', () => {
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
  const paths = ['natal', 'serra', 'lucas', 'praia', 'costa', 'caminhos'].flatMap((region) => (read(`../public/assets/biomes/${region}.json`).movers ?? []).filter(({ points }) => points).map(({ name, points }) => [name, points]))
  assert.ok(paths.some(([name]) => name === 'trem'), 'the village train is known')
  for (const [list, room] of [['ledges', 7], ['perches', 9]])
    for (const [x, y, z, , , , , , , gate] of read(`../src/wings/data/${list}.json`)) {
      if (gate === 1) continue
      for (const [name, points] of paths)
        points.forEach(([ax, ay, az], i) => {
          const [bx, by, bz] = points[(i + 1) % points.length]
          const dx = bx - ax
          const dz = bz - az
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
          assert.ok(Math.abs(ay + (by - ay) * t - y) >= room || Math.hypot(ax + dx * t - x, az + dz * t - z) >= 7, `${list} ${x},${y},${z} on the way of ${name}`)
        })
    }
})

test('he only takes the gate of the village between two trains', () => {
  climate.night = 1
  climate.weights = { natal: 1 }
  const coals = new Coals(realm)
  const { train } = realm
  assert.equal(train?.count, 1, 'the timetable is known')
  let taken = 0
  let refused = 0
  for (let k = 0; k < 60; k++) {
    const breu = new Breu(realm, coals)
    let time = 1000 + k * 6.7
    car.position.set(-58, field.floor(-58, -326) + 0.6, -326)
    car.forward.set(1, 0, 0)
    car.velocity.set(9, 0, 0)
    car.speed = 9
    follow(studio.camera, car, 0)
    realm.update(DT, time)
    let gate = false
    for (let i = 0; i < 12 && !gate; i++) {
      breu.act = 'away'
      if (breu.prowl()) gate = Math.abs(breu.x + 28) < 9 && Math.abs(breu.z + 325) < 7 && breu.act === 'creep'
    }
    if (!gate) {
      refused++
      continue
    }
    taken++
    car.velocity.set(0, 0, 0)
    car.speed = 0
    for (let i = 0; i < 60 * 40 && breu.act !== 'away'; i++) {
      time += DT
      realm.update(DT, time)
      breu.update(DT)
      const { spot } = breu.flyer
      if (breu.body.standing < 0.4 || Math.abs(spot[1] - 43) > 5) continue
      assert.ok(train.clear(spot[0], spot[2], 4, time - 8, 8), `the train met him at ${time.toFixed(1)} s in ${breu.act} ${breu.clock.toFixed(1)}`)
    }
  }
  console.log('porteira', taken, 'recusas', refused)
  assert.ok(taken > 5, `only ${taken} times`)
})
