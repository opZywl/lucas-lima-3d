import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import '../dev/cacadores.hook.mjs'

const { openHunt } = await import('../dev/cacadores.rig.ts')
const { boundsOf } = await import('../src/physics/shapes.ts')
const { default: routes } = await import('../src/hunt/data/routes.json', { with: { type: 'json' } })
const { Route } = await import('../src/hunt/sea/route.ts')
const { goals } = await import('../src/progress/catalogue.ts')

const span = Math.hypot
const barge = (lx, lz) => {
  const a = (145 * Math.PI) / 180
  return [-545 + lx * Math.cos(a) + lz * Math.sin(a), -189 - lx * Math.sin(a) + lz * Math.cos(a)]
}

test('o pacote cabe no orcamento', () => {
  const size = ['bin', 'json'].reduce((sum, end) => sum + statSync(new URL(`../public/assets/hunt/fleet.${end}`, import.meta.url)).size, 0)
  assert.ok(size < 600 * 1024, `${size}`)
})

test('uma hora de mar: ninguem encosta em rocha, costa ou outro barco, e a frota sempre volta', async () => {
  const rig = await openHunt()
  const { hunt, ground, island } = rig
  const rocks = island.statics
    .map((spec) => {
      const [, , , reach] = boundsOf(spec)
      const at = spec.at ?? [0, 0, 0]
      return { x: at[0], y: at[1], z: at[2], reach }
    })
    .filter(({ x, y, z, reach }) => span(x, z) > 380 && reach < 9 && y - reach < 9 && y + reach > -2)
  const eye = { x: -300, y: 7, z: -440 }
  const people = hunt.troupe.players.length
  let sunk = 0
  rig.world.engine.ctx.events.on('sunk', () => sunk++)
  let gap = Infinity
  let rock = Infinity
  let shoal = -Infinity
  let most = 0
  let stuck = 0
  for (let i = 0; i < 3600 * 12; i++) {
    rig.step(1 / 12, eye, false)
    if (i % 6) continue
    const ships = hunt.vessels.list.map(({ ship }) => ship).filter(({ mode }) => mode !== 'away')
    for (const ship of ships) {
      if (ship.mode === 'wreck') continue
      for (const k of [-0.8, 0, 0.8]) shoal = Math.max(shoal, ground.height(ship.x - Math.sin(ship.yaw) * ship.half * k, ship.z - Math.cos(ship.yaw) * ship.half * k))
      if (i % 60 === 0) for (const one of rocks) rock = Math.min(rock, span(one.x - ship.x, one.z - ship.z) - one.reach - ship.beam)
      for (const other of ships) if (other !== ship && other.mode !== 'wreck') gap = Math.min(gap, span(other.x - ship.x, other.z - ship.z) - ship.beam - other.beam)
    }
    most = Math.max(most, hunt.troupe.triangles)
    for (const net of hunt.nets.list) if (net.state !== 'idle' && net.age > 14) stuck++
  }
  assert.ok(shoal < -1.6, `raso demais: ${shoal.toFixed(2)}`)
  assert.ok(rock > 3, `rocha perto demais: ${rock.toFixed(1)}`)
  assert.ok(gap > 1.5, `barcos perto demais: ${gap.toFixed(1)}`)
  assert.equal(stuck, 0, 'rede presa')
  assert.ok(hunt.raids.count >= 18 && hunt.raids.count <= 45, `ataques ${hunt.raids.count}`)
  assert.ok(sunk >= 12, `afundados ${sunk}`)
  assert.equal(hunt.troupe.players.length, people)
  assert.ok(most < 70000, `${most} triangulos`)
  assert.ok(rig.flock.captives.filter(({ gone }) => !gone).length <= 8)
  const alive = hunt.vessels.list.filter(({ ship }) => ship.mode !== 'away').length
  assert.ok(alive >= 3, `so ${alive} barcos vivos`)
})

test('tres batidas afundam a patrulha, uma afunda a lancha, e a gaiola abre na primeira', async () => {
  const rig = await openHunt()
  const { hunt, state } = rig
  hunt.raids.wait = 1e9
  const ram = (vessel) => {
    const { ship } = vessel
    const c = Math.cos(ship.yaw)
    const s = Math.sin(ship.yaw)
    const ahead = 9
    const fx = ship.x - s * ahead
    const fz = ship.z - c * ahead
    const deep = (q) => Math.max(...[14, 24, 34, 40].map((k) => rig.ground.height(fx + c * k * q, fz - s * k * q)))
    const q = deep(1) < deep(-1) ? 1 : -1
    rig.put(fx + c * 34 * q, 0.6, fz - s * 34 * q, Math.atan2(c * q, -s * q), 17)
    vessel.cool = 0
    const before = ship.rams
    for (let i = 0; i < 260 && ship.rams === before && ship.mode === 'sail'; i++) {
      rig.vehicle.setInput({ throttle: 1, brake: 0, steer: 0, handbrake: 0, boost: true })
      rig.step()
    }
    rig.idle()
    return ship.rams - before
  }
  rig.put(-70, 0.6, -470)
  for (let i = 0; i < 240; i++) rig.step()
  const [north, , , chaser] = hunt.vessels.list
  assert.equal(ram(north), 1, 'primeira batida')
  assert.deepEqual(rig.heard.filter(({ name }) => name === 'rescue').map(({ detail }) => [detail.id, detail.found, detail.total]), [['patrol-north', 1, goals.find(({ id }) => id === 'freedAll').total]])
  assert.equal(north.ship.mode, 'sail')
  for (let i = 0; i < 200; i++) rig.step()
  assert.equal(ram(north), 1, 'segunda batida')
  for (let i = 0; i < 200; i++) rig.step()
  assert.equal(ram(north), 1, 'terceira batida')
  assert.equal(north.ship.mode, 'wreck')
  assert.equal(ram(chaser), 1, 'lancha')
  assert.equal(chaser.ship.mode, 'wreck')
  for (let i = 0; i < 16 * 60; i++) rig.step()
  assert.deepEqual(rig.heard.filter(({ name }) => name === 'sunk').map(({ detail }) => [detail.id, detail.by]), [['patrol-north', 'ram'], ['chaser-north', 'ram']])
  assert.equal(north.ship.mode, 'away')
  assert.ok(hunt.watches[0].hands.every(({ stay }) => stay === 'water' || stay === 'drum' || stay === 'gone'), 'ninguem ficou a bordo')
  const far = { x: 300, y: 40, z: 300 }
  for (let i = 0; i < 300 * 12; i++) rig.step(1 / 12, far, false)
  assert.equal(north.ship.mode, 'sail')
  assert.equal(chaser.ship.mode, 'sail')
  assert.equal(north.ship.rams, 0)
  assert.ok(hunt.watches[0].hands.every(({ stay }) => stay === 'aboard'))
  assert.equal(hunt.pens.list[0].open, false)
  assert.ok(state.position.y > -4)
})

test('a barcaca: sobe a rampa, da a volta, abre gaiolas e salta do outro lado', async () => {
  const rig = await openHunt()
  const { hunt, state } = rig
  hunt.raids.wait = 1e9
  const way = [[0, 60, 13], [0, 30, 12], [0, 12, 9.5], [4.6, 8.6, 9.5], [6.2, 2, 9.5], [5.6, -4, 9.5], [2.2, -9.5, 9.5], [0, -15, 18], [0, -24, 22], [0, -60, 22]].map(([x, z, v]) => [...barge(x, z), v])
  const [x, z] = barge(0, 84)
  rig.put(x, 0.4, z, (145 * Math.PI) / 180, 10)
  let deck = 0
  const { leg, seconds } = rig.pilot(way, { reach: 5, seconds: 40, each: () => void (hunt.barge.boarded && deck++) })
  assert.equal(leg, way.length, `parou no ponto ${leg} em ${[state.position.x, state.position.y, state.position.z].map(Math.round)}`)
  assert.ok(seconds < 24, `${seconds}`)
  assert.ok(deck > 100, `${deck} quadros no convoo`)
  assert.equal(state.afloat, true)
  assert.ok(hunt.barge.pens.some(({ open }) => open))
  assert.ok(hunt.barge.hands.filter(({ stay }) => stay !== 'aboard').length >= 2, 'a tripulacao pulou')
  const far = { x: 200, y: 30, z: 200 }
  rig.put(0, 15, 0)
  for (let i = 0; i < 60 * 12; i++) rig.step(1 / 12, far, false)
  rig.step(1 / 60, far)
  for (let i = 0; i < 40 * 12; i++) rig.step(1 / 12, far, false)
  assert.ok(hunt.barge.pens.every(({ open }) => !open), 'as gaiolas voltaram')
  assert.ok(hunt.barge.kegs.every(({ state }) => state === 'stand'), 'os barris voltaram')
  assert.ok(hunt.barge.hands.every(({ stay }) => stay === 'aboard'), 'a tripulacao voltou')
})

test('o acampamento: rede cai, quatro gaiolas, torre, bandeira branca, filhote salvo, tudo volta', async () => {
  const rig = await openHunt()
  const { hunt, state } = rig
  hunt.raids.wait = 1e9
  const { camp } = hunt
  const solids = rig.count().colliders
  rig.put(-98, 37, -318, -Math.PI / 2, 5)
  const way = [[-90, -316], [-84, -312], [-79.5, -306.5], [-77, -299.5], [-78, -292.5], [-84, -285], [-94, -280.5], [-104, -278.5], [-111, -274], [-110, -266], [-101, -259.5], [-90, -262], [-84.5, -268], [-82.2, -277], [-79, -281]]
  const { leg } = rig.pilot(way, { seconds: 60, reach: 3.6 })
  assert.equal(leg, way.length, `parou no ponto ${leg} em ${[state.position.x, state.position.y, state.position.z].map(Math.round)}`)
  assert.ok(rig.heard.some(({ name }) => name === 'netted'), 'nenhuma rede pegou')
  assert.equal(camp.open, 4)
  assert.ok(camp.truce > 170)
  assert.equal(rig.heard.filter(({ name }) => name === 'rescue').length, 4)
  rig.idle()
  rig.put(-92, 46.5, -277, 1, 0)
  hunt.camp.folk.truce = false
  for (let i = 0; i < 16 * 60 && !camp.folk.saved; i++) rig.step()
  assert.equal(camp.folk.saved, 1, 'o filhote se escondeu atras do carro e foi salvo')
  const far = { x: 300, y: 30, z: 300 }
  rig.put(0, 15, 0)
  rig.step(1 / 60, far)
  for (let i = 0; i < 260 * 12; i++) rig.step(1 / 12, far, false)
  assert.equal(camp.open, 0)
  assert.ok(camp.walls.every(({ fall, solid }) => fall.state === 'up' && solid.length === 1))
  assert.equal(rig.count().colliders, solids, 'colisores a mais ou a menos')
})

test('as rotas sao suaves e a entrada encaixa no laco', () => {
  for (const name of ['north', 'wind', 'towers', 'chase']) {
    const loop = new Route(routes[name], name !== 'chase')
    if (name !== 'chase') {
      const entry = new Route(routes[`${name}_in`], false)
      const end = entry.at(entry.length, { x: 0, z: 0, yaw: 0 })
      const join = loop.at(loop.near(end.x, end.z), { x: 0, z: 0, yaw: 0 })
      assert.ok(span(end.x - join.x, end.z - join.z) < 12, `${name} ${span(end.x - join.x, end.z - join.z)}`)
    }
    let sharp = 0
    const a = { x: 0, z: 0, yaw: 0 }
    const b = { x: 0, z: 0, yaw: 0 }
    for (let s = 0; s < loop.length; s += 4) {
      loop.at(s, a)
      loop.at(s + 4, b)
      sharp = Math.max(sharp, Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))) / 4)
    }
    assert.ok(sharp < 1 / 9, `${name} vira em ${(1 / sharp).toFixed(1)} m`)
  }
})

test('rotas, barcaca e acampamento deixam livres cais, rampas de chegada, ilheu e santuario', async () => {
  const { points } = JSON.parse(readFileSync(new URL('../public/assets/biomes/costa.json', import.meta.url)).toString())
  const landings = points.filter(({ name }) => name === 'landing').map(({ at }) => [at[0], at[2]])
  assert.ok(landings.length > 0)
  const docks = [[-454, 184], [-500, -106], [-355, -438], [-109, -513], [188, -497], [418, -343], [474, -76]]
  const { HOME } = await import('../src/wings/beasts/ilheu.ts')
  const { meshes } = JSON.parse(readFileSync(new URL('../public/assets/sky/ilheu.json', import.meta.url)).toString())
  const shell = meshes.flatMap(({ points }) => Array.from({ length: points.length / 3 }, (_, i) => points.slice(i * 3, i * 3 + 3))).filter(([, y]) => y < 13)
  const outline = [...shell.map(([x, , z]) => [x, z, 1]), ...[-45, -55, -65, -75, -85].map((z) => [0, z, 9]), [20, -14, 9], [-20, -14, 9], [22, -24, 7], [-22, -24, 7]]
  const [hc, hs] = [Math.cos(HOME.yaw), Math.sin(HOME.yaw)]
  const coast = outline.map(([x, z, r]) => [HOME.x + HOME.shift * hs + x * hc + z * hs, HOME.z + HOME.shift * hc - x * hs + z * hc, r])
  const islet = (x, z) => {
    if (span(x - HOME.x, z - HOME.z) > 260) return 260
    let least = Infinity
    for (const [cx, cz, r] of coast) least = Math.min(least, span(x - cx, z - cz) - r)
    return least
  }
  const near = {}
  for (const name of Object.keys(routes)) {
    const route = new Route(routes[name], !name.endsWith('_in') && name !== 'chase')
    const at = { x: 0, z: 0, yaw: 0 }
    const least = { dock: Infinity, landing: Infinity, ilheu: Infinity, sanctuary: Infinity }
    for (let s = 0; s < route.length; s += 4) {
      route.at(s, at)
      for (const [x, z] of docks) least.dock = Math.min(least.dock, span(at.x - x, at.z - z))
      for (const [x, z] of landings) least.landing = Math.min(least.landing, span(at.x - x, at.z - z))
      least.ilheu = Math.min(least.ilheu, islet(at.x, at.z))
      least.sanctuary = Math.min(least.sanctuary, span(at.x + 606, at.z + 40))
    }
    near[name] = Object.fromEntries(Object.entries(least).map(([key, value]) => [key, Math.round(value)]))
  }
  const [bx, bz] = barge(0, 0)
  near.barge = { dock: Math.round(Math.min(...docks.map(([x, z]) => span(bx - x, bz - z) - 24))), landing: Math.round(Math.min(...landings.map(([x, z]) => span(bx - x, bz - z) - 24))) }
  for (const [name, { dock, landing, ilheu = 999, sanctuary = 999 }] of Object.entries(near)) {
    assert.ok(dock > 40 && landing > 46, `${name} ${JSON.stringify(near[name])}`)
    assert.ok(name.startsWith('chase') ? ilheu > 7 : ilheu > 120 && sanctuary > 130, `${name} ${JSON.stringify(near[name])}`)
  }
})

const hound = (rig, seconds, act) => {
  const { hunt, ground, state } = rig
  const { pursuit } = hunt
  const seen = { tail: Infinity, ships: Infinity, shoal: -Infinity, seconds: 0, start: Infinity }
  for (let i = 0; i < seconds * 60 && pursuit.state === 'run'; i++) {
    act?.(i / 60)
    rig.step(1 / 60)
    const { runner } = pursuit
    const alive = pursuit.hounds.filter(({ out }) => !out).map(({ vessel }) => vessel.ship)
    for (const ship of alive) {
      if (i === 0) seen.start = Math.min(seen.start, span(ship.x - state.position.x, ship.z - state.position.z))
      if (runner) seen.tail = Math.min(seen.tail, span(ship.x - runner.x, ship.z - runner.z) - ship.half)
      if (i % 20 === 0) for (const k of [-0.8, 0, 0.8]) seen.shoal = Math.max(seen.shoal, ground.height(ship.x - Math.sin(ship.yaw) * ship.half * k, ship.z - Math.cos(ship.yaw) * ship.half * k))
      for (const other of alive) if (other !== ship) seen.ships = Math.min(seen.ships, span(other.x - ship.x, other.z - ship.z) - ship.beam - other.beam)
    }
    seen.seconds = i / 60
  }
  return seen
}

const helm = ({ state, vehicle }, x, z, boost = false) => {
  const { forward, position } = state
  const off = Math.atan2(-(x - position.x), -(z - position.z)) - Math.atan2(-forward.x, -forward.z)
  vehicle.setInput({ throttle: 1, brake: 0, steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(off), Math.cos(off)) * 2.2)), handbrake: 0, boost })
}

test('a cacada: sem ajuda o dragao escapa por um triz e a frota volta para casa', async () => {
  const rig = await openHunt()
  const { hunt, flock } = rig
  rig.put(-300, 60, -60)
  rig.step(1 / 60)
  assert.equal(hunt.chase(), false, 'longe do mar nao ha cacada')
  rig.put(20, 1, 424, Math.PI / 2)
  rig.idle()
  for (let i = 0; i < 300; i++) rig.step(1 / 60)
  assert.equal(hunt.chase(), true)
  assert.equal(hunt.chase(), false, 'uma de cada vez')
  const seen = hound(rig, 150)
  assert.ok(seen.start > 200, `nasce perto demais: ${seen.start.toFixed(0)}`)
  assert.ok(seen.tail > 6 && seen.tail < 30, `cauda ${seen.tail.toFixed(1)}`)
  assert.ok(seen.ships > 3, `barcos ${seen.ships.toFixed(1)}`)
  assert.ok(seen.shoal < -1.6, `raso ${seen.shoal.toFixed(1)}`)
  assert.ok(hunt.pursuit.escaped && hunt.pursuit.out === 0, 'chega ao santuario')
  const eye = { x: 0, y: 40, z: 0 }
  for (let i = 0; i < 60 * 70; i++) rig.step(1 / 60, eye)
  assert.equal(hunt.pursuit.state, 'idle')
  assert.equal(flock.prey.length, 3)
  for (const { ship } of hunt.vessels.list) assert.ok(!ship.lent && ship.mode !== 'wreck', `${ship.id} ${ship.mode}`)
  assert.ok(hunt.pursuit.free)
})

test('a cacada: da para afundar os tres navios a tempo', async () => {
  const rig = await openHunt()
  const { hunt, state, vehicle } = rig
  rig.put(-150, 1, 428, Math.PI / 2)
  rig.idle()
  for (let i = 0; i < 300; i++) rig.step(1 / 60)
  assert.equal(hunt.chase(), true)
  let back = 0
  const seen = hound(rig, 110, (t) => {
    if (t < 15) return
    const [target] = hunt.pursuit.hounds.filter(({ out }) => !out).map(({ vessel }) => vessel.ship).sort((a, b) => span(a.x - state.position.x, a.z - state.position.z) - span(b.x - state.position.x, b.z - state.position.z))
    if (!target) return rig.idle()
    const away = span(target.x - state.position.x, target.z - state.position.z)
    if (state.speed < 8 && away < 14) back = 2.2
    back -= 1 / 60
    if (back > 0) vehicle.setInput({ throttle: 0, brake: 1, steer: 0, handbrake: 0, boost: false })
    else helm(rig, target.x + target.vx * Math.min(4, away / 16), target.z + target.vz * Math.min(4, away / 16), away > 24)
  })
  assert.equal(hunt.pursuit.out, 3, `parou ${hunt.pursuit.out}`)
  assert.ok(seen.seconds < 95, `${seen.seconds.toFixed(0)} s`)
  assert.ok(!hunt.pursuit.escaped)
})

test('a cacada desvia dos barcos da ilha, das boias e do parque de agua', async () => {
  const { Locals } = await import('../src/hunt/sea/locals.ts')
  const { Pursuit } = await import('../src/hunt/sea/pursuit.ts')
  const { SIGNS, MARKS } = await import('../src/shores/rules/spots.ts')
  const { PAIRS, GUESTS, PARK, BEAST, ARCH, LEAPS } = await import('../src/shores/rules/play.ts')
  const things = [...SIGNS, ...MARKS, ...PAIRS.map(({ x, z }) => [x, z]), ...GUESTS.map(({ x, z }) => [x, z]), ...LEAPS.map(({ x, z }) => [x, z]), [PARK.x, PARK.z], [BEAST.x, BEAST.z], [ARCH.x, ARCH.z]]
  const at = { x: 0, z: 0, yaw: 0 }
  for (const name of Object.keys(routes)) {
    const route = new Route(routes[name], !name.endsWith('_in') && name !== 'chase')
    let least = Infinity
    for (let s = 0; s < route.length; s += 2) {
      route.at(s, at)
      for (const [x, z] of things) least = Math.min(least, span(at.x - x, at.z - z))
    }
    assert.ok(least > 9.5, `${name} passa a ${least.toFixed(1)} m de uma boia`)
  }
  const { movers } = JSON.parse(readFileSync(new URL('../public/assets/biomes/costa.json', import.meta.url)).toString())
  const locals = Locals.of({ data: new Map([['costa', { movers }]]) })
  let clean = 0
  for (let time = 0; time < 3600; time += 60) {
    const vessel = () => ({ ship: { lent: false, mode: 'sail', x: 0, z: -900, lend(_route, s) { this.s = s } } })
    const watch = { back() {}, captain: { force() {} } }
    const pursuit = new Pursuit(routes.chase, [vessel(), vessel(), vessel()].map((one) => ({ vessel: one, watch })), { sees: () => false, away: () => 999, meets: (x, z, reach, later) => locals.near(x, z, reach, time + later) })
    let way = null
    let pace = 0
    pursuit.open({ prey: [], captive: () => null, assault: () => null, fugitive: () => ({ x: 0, y: 0, z: 0, done: false, lead(route, speed) { way = route; pace = speed }, haste() {}, leave() {} }) }, 20, 424)
    const from = pursuit.path.near(way[0][0], way[0][2])
    let meets = 0
    for (let s = from; s < pursuit.path.length; s += 6) {
      pursuit.path.at(s, at)
      if (locals.near(at.x, at.z, 14, time + (s - from) / pace)) meets++
    }
    if (!meets) clean++
  }
  assert.ok(clean >= 56, `so ${clean} de 60 saidas ficam longe dos barcos da ilha`)
})

test('ao sair nao sobra corpo nem colisor', async () => {
  const rig = await openHunt()
  rig.put(-545, 0.6, -120)
  for (let i = 0; i < 300; i++) rig.step()
  rig.hunt.dispose()
  assert.deepEqual(rig.count(), rig.before)
})

test('o ataque do dragao: so com hora marcada, volta ate afundar, e desistir libera o relogio', async () => {
  const { Raids } = await import('../src/hunt/sea/raids.ts')
  const ship = () => ({ id: 'a', kind: 'patrol', mode: 'sail', x: 0, y: 0, z: -120, yaw: 0, vx: 0, vz: 0, radius: 9, mast: 12, sound: true, lent: false, heat: 0, hit() {} })
  const view = { x: 0, z: 0, fx: 0, fz: -1 }
  const open = (accept) => {
    const one = ship()
    const raids = new Raids(() => 0.5)
    const [target] = raids.enlist([one])
    const asked = []
    const flock = { prey: [], assault: (quarry) => (asked.push(quarry.sound), accept(asked.length) ? 'breu' : null) }
    const run = (seconds, each) => {
      for (let t = 0; t < seconds; t += 0.05) {
        raids.step(0.05, [one], flock, view)
        each?.(t)
      }
    }
    return { one, raids, target, asked, run }
  }
  const calm = open(() => true)
  calm.run(20)
  assert.equal(calm.target.sound, false)
  assert.equal(calm.asked.length, 0)
  calm.run(8)
  assert.equal(calm.raids.count, 1)
  assert.equal(calm.target.sound, true)
  assert.deepEqual(calm.asked, [true, true].slice(0, calm.asked.length))
  calm.run(9)
  assert.ok(calm.raids.now.passes >= 2, 'segunda passada')
  calm.one.mode = 'wreck'
  calm.run(0.1)
  assert.equal(calm.raids.now, null)
  assert.equal(calm.target.sound, false)
  assert.ok(calm.raids.wait > 85 && calm.raids.wait <= 150, `espera ${calm.raids.wait}`)

  const lost = open((times) => times === 1)
  lost.run(26)
  assert.equal(lost.raids.count, 1)
  lost.run(21)
  assert.equal(lost.raids.now, null)
  assert.ok(lost.raids.wait <= 12, `quem desiste volta logo, ${lost.raids.wait}`)

  const far = open(() => true)
  far.one.z = -400
  far.run(60)
  assert.equal(far.raids.count, 0)
  far.one.z = -200
  far.run(4)
  assert.equal(far.raids.count, 1)
})

test('a ronda do sul fica a vista da praia: de 110 a 200 m da areia, longe da arena dos bichos e dentro das boias', async () => {
  const { ground } = await openHunt()
  const { ARENA } = await import('../src/wings/beasts/clash.ts')
  const shore = []
  for (let x = -60; x <= 90; x += 10) {
    let z = 340
    while (ground.height(x, z) > 0) z++
    shore.push([x, z])
  }
  const loop = new Route(routes.wind, true)
  const at = { x: 0, z: 0, yaw: 0 }
  const seen = { near: Infinity, far: 0, arena: Infinity, out: 0, shoal: -Infinity }
  for (let s = 0; s < loop.length; s += 2) {
    loop.at(s, at)
    const sand = Math.min(...shore.map(([x, z]) => span(at.x - x, at.z - z)))
    seen.near = Math.min(seen.near, sand)
    seen.far = Math.max(seen.far, sand)
    seen.arena = Math.min(seen.arena, span(at.x - ARENA.x, at.z - ARENA.z))
    seen.out = Math.max(seen.out, span(at.x, at.z))
    seen.shoal = Math.max(seen.shoal, ground.height(at.x, at.z))
  }
  assert.ok(seen.near > 110 && seen.far < 200, JSON.stringify(seen))
  assert.ok(seen.arena > 140 && seen.out < 575 && seen.shoal < -6, JSON.stringify(seen))
  const entry = new Route(routes.wind_in, false)
  entry.at(0, at)
  assert.ok(span(at.x, at.z) > 1000, 'a entrada comeca no horizonte')
})

test('a ronda do sul cede a vez aos barcos da ilha e nunca encosta neles', async () => {
  const { Track } = await import('../src/content/motion/track.ts')
  const { mashText } = await import('../src/content/random.ts')
  const rig = await openHunt({ tier: 'low' })
  const { hunt } = rig
  hunt.raids.wait = 1e9
  const read = (name) => JSON.parse(readFileSync(new URL(`../public/assets/biomes/${name}.json`, import.meta.url))).movers
  const boats = ['costa', 'praia'].flatMap((name) => read(name).flatMap((mover, i) => {
    if (mover.kind !== 'path' || mover.follow !== 'water' || !(mover.points?.length > 2)) return []
    const track = new Track(mover.points, mover.closed)
    return [{ track, speed: mover.speed ?? 2, start: (mover.phase ?? mashText(`${mover.name}|${i}`)) * track.length }]
  }))
  assert.ok(boats.length >= 3)
  const { ship } = hunt.vessels.list.find(({ ship }) => ship.coastal)
  const at = [0, 0, 0]
  const from = ship.s
  let least = Infinity
  for (let i = 0; i < 1500 * 10; i++) {
    rig.step(0.1, { x: 20, y: 8, z: 345 }, false)
    const [c, s] = [Math.cos(ship.yaw), Math.sin(ship.yaw)]
    for (const { track, speed, start } of boats) {
      track.at(start + speed * rig.clock, at)
      const [dx, dz] = [at[0] - ship.x, at[2] - ship.z]
      least = Math.min(least, span(Math.max(0, Math.abs(dx * c - dz * s) - ship.beam), Math.max(0, Math.abs(dx * s + dz * c) - ship.half)))
    }
  }
  assert.ok(least > 10, `um barco ficou a ${least.toFixed(1)} m do casco`)
  assert.ok((ship.s - from) / ship.route.length > 15, 'cedeu tanto que parou de rondar')
})

test('a ronda do sul atacada foge em chamas mais depressa, e volta do horizonte de mansinho', async () => {
  const rig = await openHunt()
  const { hunt } = rig
  hunt.raids.wait = 1e9
  const eye = { x: 20, y: 8, z: 345 }
  const vessel = hunt.vessels.list.find(({ ship }) => ship.coastal)
  const { ship } = vessel
  const run = (seconds, each) => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      rig.step(1 / 30, eye, false)
      if (each?.(t)) return t
    }
    return seconds
  }
  run(20)
  const calm = ship.speed
  hunt.fleet.quarries.find(({ id }) => id === ship.id).hit('bolt', { x: ship.x, y: ship.y + 8, z: ship.z }, 1)
  let quick = 0
  run(12, () => void (quick = Math.max(quick, ship.speed)))
  assert.equal(ship.mode, 'sail', 'um raio so nao afunda')
  assert.ok(quick > calm * 1.4, `fugiu a ${quick.toFixed(1)}, rondava a ${calm.toFixed(1)}`)
  for (let i = 0; i < 4 && ship.mode === 'sail'; i++) {
    hunt.fleet.quarries.find(({ id }) => id === ship.id).hit('bolt', { x: ship.x, y: ship.y + 8, z: ship.z }, 1)
    run(3)
  }
  assert.notEqual(ship.mode, 'sail')
  rig.camera.position.set(eye.x, eye.y, eye.z)
  rig.camera.lookAt(routes.wind_in[0][0], 4, routes.wind_in[0][1])
  run(900, () => ship.mode === 'back')
  assert.equal(ship.mode, 'back', 'nunca voltou')
  run(0.05)
  assert.ok(span(ship.x - eye.x, ship.z - eye.z) > 430, 'nasceu perto demais')
  assert.ok(ship.dawn < 0.05, 'nasceu inteiro a vista')
  let last = ship.dawn
  let jump = 0
  run(16, () => {
    jump = Math.max(jump, ship.dawn - last)
    last = ship.dawn
  })
  assert.ok(jump < 0.01, `apareceu de uma vez: ${jump}`)
  assert.equal(ship.dawn, 1)
})

test('depois de uma luta na praia o navio de la tem descanso, e a luta dos bichos do mar nao divide a cena', async () => {
  const { Raids } = await import('../src/hunt/sea/raids.ts')
  const one = { id: 'a', kind: 'patrol', mode: 'sail', x: 0, y: 0, z: -120, yaw: 0, vx: 0, vz: 0, radius: 9, mast: 12, sound: true, lent: false, coastal: true, truce: 0, heat: 0, hit() {} }
  const raids = new Raids(() => 0.5)
  const [target] = raids.enlist([one])
  assert.equal(target.coastal, true)
  let clash = true
  const flock = { prey: [], assault: () => (raids.count ? null : 'breu') }
  const run = (seconds, done) => {
    for (let t = 0; t < seconds; t += 0.05) {
      one.truce = Math.max(0, one.truce - 0.05)
      raids.step(0.05, [one], flock, { x: 0, z: 0, fx: 0, fz: -1 }, clash)
      if (done?.()) return t
    }
    return seconds
  }
  run(120)
  assert.equal(raids.count, 0, 'atacou no meio da luta dos bichos')
  clash = false
  run(60, () => raids.now)
  assert.equal(raids.count, 1)
  one.heat = 0.6
  run(30, () => !raids.now)
  assert.ok(one.truce >= 190 && one.truce <= 265, `descanso ${one.truce}`)
  flock.assault = () => 'breu'
  const rest = run(400, () => raids.count > 1)
  assert.ok(rest >= 190 && rest <= 300, `voltou a atacar em ${rest.toFixed(0)} s`)
})

test('com o mapa ou um painel aberto nenhum ataque comeca, nenhuma rede sai e a graxa dos barris nao segura o casco', async () => {
  const rig = await openHunt()
  const { hunt, world, vehicle } = rig
  const wind = hunt.vessels.list.find(({ ship }) => ship.coastal).ship
  rig.step()
  rig.put(wind.x + 30, 0.6, wind.z - 6, 0, 12)
  for (let i = 0; i < 20; i++) rig.step()
  const { touch } = hunt.kegs
  hunt.kegs.touch = () => true
  const open = (paused) => {
    world.paused = paused
    hunt.raids.wait = 0
    const { count } = hunt.raids
    vehicle.body.setLinvel({ x: 0, y: 0, z: -12 }, true)
    let aimed = 0
    for (let i = 0; i < 60; i++) {
      rig.step(1 / 60, null, false)
      if (hunt.watches.some((watch) => watch.seen && Math.hypot(watch.seen.x - rig.state.position.x, watch.seen.z - rig.state.position.z) < 1)) aimed++
    }
    return { began: hunt.raids.count - count, pace: Math.abs(vehicle.body.linvel().z), aimed }
  }
  const shut = open(true)
  const free = open(false)
  hunt.kegs.touch = touch
  assert.equal(shut.began, 0, 'um ataque comecou com o mapa aberto')
  assert.equal(free.began, 1, 'o ataque nunca vem')
  assert.ok(Math.abs(shut.pace - 12) < 1e-4, `o casco mudou para ${shut.pace}`)
  assert.ok(free.pace < 2, 'a graxa nao segura ninguem')
  assert.equal(shut.aimed, 0, 'miraram no barco com o mapa aberto')
})

test('a rede que o atirador errou nao pega por acaso um dragao grande parado no ar', async () => {
  const rig = await openHunt()
  const { nets } = rig.hunt
  rig.hunt.raids.wait = 1e9
  const throws = (wide) => {
    let held = 0
    const prey = { kin: 'breu', x: 20, y: 22, z: 470, vx: 0, vy: 0, vz: 0, size: 9, free: true, threatened() {}, netted: () => held++ }
    const net = nets.cast({ from: { x: 14, y: 6, z: 500 }, to: { x: 20, y: 22, z: 470 }, seconds: 1.1, size: 1.25, prey, home: (out) => Object.assign(out, { x: 14, y: 6, z: 500 }), hold: 2, wide })
    assert.ok(net, 'sem rede livre')
    for (let i = 0; i < 90; i++) nets.step(1 / 60, i / 60)
    return held
  }
  assert.equal(throws(false), 1)
  for (let i = 0; i < 600; i++) nets.step(1 / 60, i / 60)
  assert.equal(throws(true), 0)
})
