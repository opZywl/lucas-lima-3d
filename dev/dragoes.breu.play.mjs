import { readFileSync } from 'node:fs'

const { roads } = JSON.parse(readFileSync(new URL('../shared/layout.json', import.meta.url)))

const back = (points) => [...points].reverse()
const inside = (points, test) => points.filter(([x, , z]) => test(x, z))
const LIVES = {
  lucas: [...back(roads.north.points), ...roads.east.points],
  praia: [...inside(roads.ring_sw.points, (_, z) => z > 180), ...roads.beach.points, ...roads.lighthouse.points],
  serra: [...back(roads.west.points), ...roads.west.points, ...back(inside(roads.ring_nw.points, (x) => x < -190)), ...inside(roads.ring_nw.points, (x) => x < -190), ...roads.summit.points],
  natal: [...back(inside(roads.ring_nw.points, (_, z) => z < -205)), ...back(inside(roads.ring_e.points, (_, z) => z < -205))]
}

const route = ({ life, near, road, points, back: turned, from }) => {
  const line = (points ?? (life ? LIVES[life] : DECK[road] ?? roads[road].points)).map((p) => p.slice(0, 3).map((v) => Math.round(v * 100) / 100))
  if (turned || near?.[2] < 0) line.reverse()
  if (!near) return { points: line, from }
  let run = 0
  let at = 0
  let least = 1e9
  for (let i = 0; i < line.length; i++) {
    if (i) run += Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2])
    const gap = Math.hypot(line[i][0] - near[0], line[i][2] - near[1])
    if (gap < least) {
      least = gap
      at = run
    }
  }
  return { points: line, from: Math.max(0, at - 8) / run }
}

const DECK = {
  norte: [[-60, 0, -500], [-150, 0, -520], [-260, 0, -500], [-360, 0, -450], [-430, 0, -380]],
  sul: [[-60, 0, 510], [106, 0, 510], [190, 0, 505], [270, 0, 490], [360, 0, 400], [451, 0, 309]],
  norteCalmo: [[110, 0, -530], [-66, 0, -510], [-226, 0, -510], [-327, 0, -452]],
  farol: [[90, 0, 510], [160, 0, 490], [210, 0, 460], [236, 0, 408]],
  oeste: [[-430, 0, 400], [-500, 0, 330], [-545, 0, 250], [-546, 0, 205], [-562, 0, 165], [-580, 0, 110], [-578, 0, 72], [-556, 0, 48], [-528, 0, 28], [-512, 0, 0], [-510, 0, -40], [-518, 0, -80], [-544, 0, -108], [-560, 0, -135], [-542, 0, -200], [-526, 0, -260]],
  chegada: [[-430, 0, 400], [-500, 0, 330], [-545, 0, 250], [-546, 0, 205], [-562, 0, 165], [-580, 0, 110], [-578, 0, 72], [-556, 0, 48], [-528, 0, 28], [-514, 0, 0], [-518, 0, -34]]
}

const begin = (scene) => `
  const { world, engine, car, breu, state } = kit
  const { vehicle, rig } = world
  const scene = ${JSON.stringify(scene)}
  if (!breu.own) { breu.own = breu.update; breu.shown = breu.show }
  delete breu.update
  delete breu.show
  const line = scene.points.map((p) => [...p])
  const run = [0]
  for (let i = 1; i < line.length; i++) run.push(run[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2]))
  const long = run[run.length - 1]
  const spot = (at) => {
    let i = 1
    while (i < line.length - 1 && run[i] < at) i++
    const k = Math.min(1, Math.max(0, (at - run[i - 1]) / (run[i] - run[i - 1] || 1)))
    return [0, 1, 2].map((n) => line[i - 1][n] + (line[i][n] - line[i - 1][n]) * k)
  }
  Object.assign(state, { scene, line, run, long, spot, at: scene.from * long, hands: { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0 }, tales: [], seen: 0, tries: 0, began: -1, lost: 0 })
  const a = spot(state.at)
  const b = spot(state.at + 6)
  vehicle.respawn({ x: a[0], y: scene.afloat ? 0.4 : a[1] + 0.4, z: a[2], yaw: Math.atan2(a[0] - b[0], a[2] - b[2]), speed: scene.still ? 0 : scene.speed, afloat: scene.afloat })
  engine.climate.settle(a[0], a[2])
  rig.snap(car)
  const proto = Object.getPrototypeOf(vehicle)
  vehicle.setInput = () => proto.setInput.call(vehicle, state.hands)
  window.__tale?.()
  window.__tale = engine.ctx.events.on('dragon', ({ kin, act }) => kin === 'breu' && kit.state.tales?.push(act))
  breu.wait = 1e9
  breu.leave()
  if (scene.storm) {
    kit.realm.storm = 1
    window.__storm = world.happenings?.start('storm') ?? true
  } else if (window.__storm) {
    window.__storm = null
    world.happenings?.stop()
    kit.realm.storm = 0
  }
`

const steer = `
  const { engine, car, breu, state } = kit
  const { scene, line, run, hands } = state
  const { x, z } = car.position
  breu.wait = 1e9
  const goalAt = () => {
    let best = 1e9
    let found = state.at
    for (let d = -4; d <= 14; d += 0.5) {
      const p = state.spot(state.at + d)
      const gap = Math.hypot(p[0] - x, p[2] - z)
      if (gap < best) { best = gap; found = state.at + d }
    }
    return found
  }
  if (scene.still) Object.assign(hands, { throttle: 0, brake: 0.4, steer: 0, handbrake: 1 })
  else {
    state.at = goalAt()
    const aim = state.spot(state.at + 6 + car.speed * 0.4)
    const want = Math.atan2(x - aim[0], z - aim[2])
    const have = Math.atan2(-car.forward.x, -car.forward.z)
    const turn = Math.atan2(Math.sin(want - have), Math.cos(want - have))
    const cap = Math.abs(turn) > 0.6 ? Math.min(8, scene.speed) : scene.speed
    Object.assign(hands, { throttle: car.speed < cap ? 0.8 : 0, brake: car.speed > cap + 2 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, -turn * 2.1)), handbrake: 0 })
  }
  if (scene.storm) kit.realm.storm = 1
  if (scene.horn != null && state.began >= 0 && !state.honked && breu.clock > scene.horn) { state.honked = true; engine.ctx.events.emit('horn') }
  state.warmed = (state.warmed ?? 0) + dt
  if (state.warmed > scene.wait && state.began < 0 && state.tries < 400) {
    state.tries++
    if (breu.perform(scene.act)) state.began = state.warmed
  }
  if (breu.about && !kit.realm.hidden(breu.x, breu.y, breu.z, 5)) state.seen += dt
`

const SIDE = `
  const { breu, car, ground, state } = kit
  const own = state.scene.side
  const { spot } = breu.flyer
  const there = breu.act === 'away' || spot[1] < -100 ? [car.position.x, car.position.y, car.position.z] : [spot[0], spot[1], spot[2]]
  state.eye ??= [...there]
  const keep = breu.folding ? 0.5 : 1
  for (let i = 0; i < 3; i++) state.eye[i] += (there[i] - state.eye[i]) * keep
  const yaw = own.fixed ? own.turn : breu.flyer.yaw + own.turn
  const x = state.eye[0] - Math.sin(yaw) * own.far
  const z = state.eye[2] - Math.cos(yaw) * own.far
  const y = Math.max(ground.height(x, z), 0) + 1.2
  return [[x, Math.max(y, state.eye[1] + own.up), z], [state.eye[0], state.eye[1] + (own.lift ?? 0.4), state.eye[2]], own.fov ?? 45]
`

const say = `
  const { breu, car, state, engine, realm } = kit
  const { spot } = breu.flyer
  const gap = Math.hypot(spot[0] - car.position.x, spot[1] - car.position.y, spot[2] - car.position.z)
  const here = gap > 999 ? '-' : spot[0].toFixed(0) + ',' + spot[1].toFixed(0) + ',' + spot[2].toFixed(0)
  return breu.act + ' ' + breu.clock.toFixed(1) + ' longe ' + (gap > 999 ? '-' : gap.toFixed(0)) + ' em ' + here + ' carro ' + car.position.x.toFixed(0) + ',' + car.position.z.toFixed(0) + ' v' + car.speed.toFixed(0) + ' visto ' + breu.me.seen.toFixed(1) + ' ' + state.tales.join(',')
`

export const act = (name, scene = {}) => {
  const { n = 12, every = 24, warm = 40, side, ...rest } = { from: 0.3, speed: 13, wait: 0.5, ...scene }
  const full = { act: name, side, ...rest, ...route(rest) }
  return {
    n,
    every,
    warm,
    flow: true,
    first: true,
    start: new Function('kit', begin(full)),
    each: new Function('kit', 'clock', 'dt', steer),
    tell: new Function('kit', 'clock', say),
    ...(side ? { view: new Function('kit', 'clock', SIDE) } : {})
  }
}

const RAID = (own) => `
  const { world, engine, car, breu, realm, state } = kit
  const { vehicle, rig } = world
  const own = ${JSON.stringify(own)}
  if (!breu.own) { breu.own = breu.update; breu.shown = breu.show }
  delete breu.update
  delete breu.show
  const list = realm.fleet?.quarries ?? []
  const ship = list.find((one) => one.id === own.ship) ?? list[0]
  if (!ship) return console.error('sem navios')
  world.hunt.raids.now = null
  world.hunt.raids.wait = 1e9
  const s = Math.sin(ship.yaw), c = Math.cos(ship.yaw)
  let x = 0, z = 0
  search: for (const side of [own.side, -own.side, own.side * 0.8, -own.side * 0.8]) for (const fore of [own.fore, 10, -14, 52]) {
    x = ship.x + side * c - fore * s
    z = ship.z - side * s - fore * c
    let free = true
    for (let i = 0; i <= 10 && free; i++) {
      const px = x + ((ship.x - x) * i) / 10, pz = z + ((ship.z - z) * i) / 10
      free = kit.ground.height(px, pz) < -1.5 && !realm.field.hits(px, 2, pz, 5, 2)
    }
    if (free) break search
  }
  const aim = [ship.x - s * own.lead, ship.z - c * own.lead]
  vehicle.respawn({ x, y: 0.4, z, yaw: Math.atan2(x - aim[0], z - aim[1]), speed: 4, afloat: true })
  engine.climate.settle(x, z)
  rig.snap(car)
  Object.assign(state, { own, ship, hands: { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0 }, tales: [], clock: 0, went: false })
  const proto = Object.getPrototypeOf(vehicle)
  vehicle.setInput = () => proto.setInput.call(vehicle, state.hands)
  window.__tale?.()
  window.__tale = engine.ctx.events.on('dragon', ({ kin, act }) => kin === 'breu' && kit.state.tales?.push(act))
  breu.leave()
  breu.wait = 1e9
`

const CHASE = `
  const { car, breu, state } = kit
  const { own, ship, hands } = state
  if (!ship) return
  breu.wait = 1e9
  state.clock += dt
  const s = Math.sin(ship.yaw), c = Math.cos(ship.yaw)
  const { x, z } = car.position
  const want = Math.atan2(x - (ship.x - s * own.lead), z - (ship.z - c * own.lead))
  const have = Math.atan2(-car.forward.x, -car.forward.z)
  const turn = Math.atan2(Math.sin(want - have), Math.cos(want - have))
  const far = Math.hypot(x - ship.x, z - ship.z)
  Object.assign(hands, { throttle: car.speed < (far > own.keep ? own.pace : 2.5) ? 0.7 : 0, brake: 0, steer: Math.max(-1, Math.min(1, -turn * 2.1)) })
  const { raids, vessels } = kit.world.hunt
  if (state.clock > own.wait && !state.went) {
    const mine = vessels.list.find((one) => one.ship.id === ship.id).ship
    raids.now = null
    raids.mark = mine
    if (breu.assault(ship)) {
      raids.now = { ship: mine, kin: 'breu', passes: 1, age: 0, since: 0, held: false }
      state.went = true
    }
  }
`

const DECKSIDE = `
  const { breu, state } = kit
  const { own, ship } = state
  if (!ship) return [[0, 30, 0], [0, 0, 1], 45]
  const s = Math.sin(ship.yaw), c = Math.cos(ship.yaw)
  const { turn, far, up, high, fov } = own.eye
  const x = ship.x + Math.cos(turn) * far * c - Math.sin(turn) * far * s
  const z = ship.z - Math.cos(turn) * far * s - Math.sin(turn) * far * c
  const back = own.eye.back ?? 0
  return [[x, up, z], [ship.x + s * back, high, ship.z + c * back], fov ?? 50]
`

const TOLD = `
  const { breu, car, state, realm } = kit
  const { ship } = state
  const { spot } = breu.flyer
  if (!ship) return 'sem navio'
  return breu.act + ' ' + breu.clock.toFixed(1) + ' navio ' + ship.id + ' ' + ship.x.toFixed(0) + ',' + ship.z.toFixed(0) + ' inteiro ' + ship.sound + ' barco ' + car.position.x.toFixed(0) + ',' + car.position.z.toFixed(0) + ' a ' + Math.hypot(car.position.x - ship.x, car.position.z - ship.z).toFixed(0) + ' breu a ' + (spot[1] < -100 ? '-' : Math.hypot(spot[0] - ship.x, spot[1] - ship.y, spot[2] - ship.z).toFixed(0) + ' alto ' + spot[1].toFixed(0)) + ' noite ' + realm.ctx.climate.night.toFixed(2) + ' ' + state.tales.join(',')
`

export const raid = (ship, scene = {}) => {
  const { n = 12, every = 30, warm = 60, eye, ...rest } = scene
  const own = { ship, side: 58, fore: 34, lead: -6, keep: 46, pace: 7, wait: 1.6, eye, ...rest }
  return {
    n,
    every,
    warm,
    flow: true,
    first: true,
    start: new Function('kit', RAID(own)),
    each: new Function('kit', 'clock', 'dt', CHASE),
    tell: new Function('kit', 'clock', TOLD),
    ...(eye ? { view: new Function('kit', 'clock', DECKSIDE) } : {})
  }
}

const sea = { afloat: true, speed: 12 }

const at = (life, x, z, turn = 1) => ({ life, near: [x, z, turn] })

export const SCENES = {
  galope: act('gallop', { ...at('lucas', 178, 5), n: 12, every: 30 }),
  galopePraia: act('gallop', { ...at('praia', -178, 241), n: 12, every: 34 }),
  galopeNatal: act('gallop', { ...at('natal', -211, -282), speed: 11, n: 12, every: 30 }),
  galopeSerra: act('gallop', { ...at('serra', -337, -140), n: 12, every: 30 }),
  galopeL: act('gallop', { ...at('praia', -178, 241), n: 12, every: 30, side: { turn: 1.9, far: 13, up: 2.5 } }),
  passa: act('pass', { ...at('praia', -99, 272), n: 12, every: 30 }),
  passaLucas: act('pass', { ...at('lucas', 341, 14, -1), n: 12, every: 30 }),
  espreita: act('peep', { ...at('natal', 145, -305, -1), speed: 11, n: 8, every: 44 }),
  espreitaPerto: act('peep', { ...at('natal', 145, -305, -1), speed: 11, warm: 240, n: 6, every: 34 }),
  espreitaLucas: act('peep', { ...at('lucas', 106, -6, -1), n: 8, every: 44 }),
  espera: act('wait', { ...at('lucas', 7, -175), n: 12, every: 22 }),
  esperaPraia: act('wait', { ...at('praia', 155, 269), n: 12, every: 22 }),
  senta: act('sit', { ...at('praia', -42, 274), n: 12, every: 26, horn: 1.6 }),
  sentaLucas: act('sit', { ...at('lucas', 171, 4), n: 12, every: 26, horn: 1.6 }),
  telhado: act("roof", { ...at("lucas", 5, -141, -1), n: 8, every: 30, horn: 1.4 }),
  telhadoPraia: act('roof', { ...at('praia', -117, 271), n: 8, every: 40, horn: 2 }),
  telhadoNatal: act("roof", { ...at("natal", -118, -311), speed: 11, n: 8, every: 40, horn: 2 }),
  cheira: act('sniff', { ...at('praia', 232, 277), still: true, wait: 1.4, n: 12, every: 54 }),
  cheiraLucas: act('sniff', { ...at('lucas', 23, -89, -1), still: true, wait: 1.4, n: 12, every: 54 }),
  farolete: act('beam', { ...at('natal', 7, -273, -1), still: true, wait: 1.4, n: 12, every: 50 }),
  faroleteLucas: act('beam', { ...at('lucas', 7, -175), still: true, wait: 1.4, n: 12, every: 50 }),
  sol: act('sun', { ...at('praia', 219, 263, -1), n: 12, every: 30 }),
  solParado: act('sun', { ...at('praia', 57, 274), still: true, wait: 1.4, n: 12, every: 60 }),
  neve: act('snow', { ...at('natal', -305, -249, -1), speed: 11, n: 12, every: 24 }),
  neveParado: act('snow', { ...at('natal', -153, -299), still: true, wait: 1.4, n: 12, every: 54 }),
  tatu: act('burrow', { ...at('natal', 209, -272, -1), n: 24, every: 30 }),
  tatuL: act('burrow', { ...at('natal', 209, -272, -1), n: 16, every: 34, side: { turn: 2.1, far: 12, up: 2.6 } }),
  arte: act('prank', { ...at('praia', -5, 274), n: 12, every: 24 }),
  acrobacia: act('stunt', { ...at('lucas', 1, -198), n: 12, every: 30 }),
  acrobaciaSerra: act('stunt', { ...at('serra', -310, -245, -1), n: 12, every: 30 }),
  passeio: act('stroll', { ...at('praia', 110, 273), n: 12, every: 30 }),
  birra: act('sulk', { ...at('praia', 214, 264, -1), n: 12, every: 30, horn: 2 }),
  esconde: act('hide', { ...at('praia', 9, 274), n: 16, every: 26 }),
  escondeNatal: act('hide', { ...at('natal', -309, -246, -1), n: 16, every: 26 }),
  escondeLucas: act('hide', { ...at('lucas', 141, 2), n: 16, every: 26 }),
  escondeMar: act('hide', { road: 'sul', from: 0.3, ...sea, n: 16, every: 26 }),
  exibe: act('boast', { ...at('praia', -5, 274), n: 16, every: 26 }),
  exibeNatal: act('boast', { ...at('natal', -126, -308), n: 16, every: 26 }),
  exibeMar: act('boast', { road: 'sul', from: 0.3, ...sea, n: 16, every: 26 }),
  mergulho: act('stunt', { ...at('lucas', 163, 4), n: 16, every: 20 }),
  mergulhoNatal: act('stunt', { ...at('natal', -126, -308), n: 16, every: 20 }),
  raspa: act('skim', { road: 'sul', from: 0.35, ...sea, n: 12, every: 24 }),
  escolta: act('escort', { road: 'sul', from: 0.2, ...sea, n: 12, every: 60 }),
  tempestade: act('storm', { ...at('praia', -74, 274), storm: true, wait: 5, n: 16, every: 40 }),
  farol: act('lantern', { road: 'farol', from: 0.2, ...sea, n: 12, every: 30 }),
  implica: act('home:banter', { road: 'chegada', from: 0.86, ...sea, speed: 5, wait: 0.2, n: 8, every: 50 }),
  banho: act('home:bathe', { road: 'chegada', from: 0.6, ...sea, speed: 6, wait: 1, n: 12, every: 62 }),
  dorme: act('home:nap', { road: 'chegada', from: 0.8, ...sea, speed: 6, wait: 0.2, n: 8, every: 60 }),
  ronda: act('home:rounds', { road: 'chegada', from: 0.58, ...sea, speed: 5, wait: 1, n: 12, every: 84 }),
  pega: act('home:tag', { road: 'chegada', from: 0.55, ...sea, speed: 5, wait: 3.4, n: 12, every: 72 }),
  coroa: act('home:crowning', { road: 'chegada', from: 0.72, ...sea, speed: 6, wait: 0.2, n: 12, every: 14 }),
  ataque: raid('patrol-towers', { n: 16, every: 30, warm: 130 }),
  ataqueNoite: raid('patrol-north', { n: 16, every: 34, warm: 150 }),
  ataqueTiro: raid('patrol-towers', { n: 16, every: 6, warm: 384 }),
  ataqueNoiteTiro: raid('patrol-north', { n: 16, every: 6, warm: 384 }),
  ataqueL: raid('patrol-towers', { n: 16, every: 6, warm: 384, side: -58, eye: { turn: -0.15, far: 34, up: 7, high: 7.5, back: 9, fov: 56 } }),
  ataqueNoiteL: raid('patrol-north', { n: 16, every: 6, warm: 384, eye: { turn: -0.15, far: 34, up: 7, high: 7.5, back: 9, fov: 56 } }),
  cacador: raid('chaser-towers', { n: 12, every: 24, warm: 210 }),
  chega: act('home:greet', { road: 'chegada', from: 0.42, ...sea, n: 12, every: 50 })
}
