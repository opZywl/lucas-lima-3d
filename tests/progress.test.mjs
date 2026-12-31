import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { PerspectiveCamera } from 'three/webgpu'
import { ROSTER } from '../src/happenings/roster.ts'
import { Board } from '../src/progress/board.ts'
import { goals, groups } from '../src/progress/catalogue.ts'
import { Driving } from '../src/progress/driving.ts'
import { Voyage } from '../src/progress/voyage.ts'
import { feed } from '../src/progress/feed.ts'
import { Ledger } from '../src/progress/ledger.ts'
import { PlaceBook, heading } from '../src/progress/places.ts'
import { rewards, Wardrobe } from '../src/progress/rewards.ts'
import { Witness } from '../src/progress/witness.ts'

const places = JSON.parse(fs.readFileSync(new URL('../shared/places.json', import.meta.url), 'utf8'))
const layout = JSON.parse(fs.readFileSync(new URL('../shared/layout.json', import.meta.url), 'utf8'))

const memory = (value = null) => ({ value, read() { return this.value }, write(next) { this.value = structuredClone(next) } })
const make = (saved) => {
  const store = memory(saved)
  const ledger = new Ledger(store)
  const board = new Board(ledger)
  const log = []
  board.onUnlock = (goal) => log.push(goal.id)
  board.onStep = (goal) => log.push(`step ${goal.id} ${goal.value}`)
  return { store, ledger, board, log }
}
class Bus {
  map = new Map()
  on(name, run) {
    const list = this.map.get(name) ?? []
    this.map.set(name, [...list, run])
    return () => this.map.set(name, this.map.get(name).filter((item) => item !== run))
  }
  emit(name, payload) {
    for (const run of this.map.get(name) ?? []) run(payload)
  }
}

test('the catalogue is complete, bilingual and dry', () => {
  assert.ok(goals.length >= 60 && goals.length <= 124, String(goals.length))
  assert.equal(new Set(goals.map((goal) => goal.id)).size, goals.length)
  const ids = new Set(groups.map((group) => group.id))
  for (const goal of goals) {
    assert.ok(ids.has(goal.group), goal.id)
    assert.ok(goal.total > 0, goal.id)
    for (const lang of ['en', 'pt']) {
      const title = goal.title[lang]
      assert.equal(title, title.toUpperCase(), title)
      assert.match(title, /\.$/, title)
      assert.ok(title.length <= 28, `${title} ${title.length}`)
      assert.match(goal.hint[lang], /^\p{Lu}.*\.$/u, goal.hint[lang])
      assert.ok(goal.hint[lang].length <= 64, goal.hint[lang])
    }
  }
  for (const lang of ['en', 'pt']) assert.equal(new Set(goals.map((goal) => goal.title[lang])).size, goals.length)
  for (const group of groups) assert.ok(goals.filter((goal) => goal.group === group.id).length >= 4, group.id)
})

test('old saves keep their progress and only jump distances change unit', () => {
  const { ledger, board, log } = make({ tour: ['lucas', 'natal'], horn: 25, leap: 1, gallery: ['a', 'b'], lap: 1, photo: 1 })
  board.settle()
  assert.equal(ledger.value('tour'), 2)
  assert.equal(ledger.value('leap'), 25)
  assert.deepEqual([...ledger.done].sort(), ['gallery1', 'horn', 'lap', 'leap', 'photo'])
  assert.deepEqual(log, [])
})

test('a reload before the world is ready gives nothing away', () => {
  const total = (id) => goals.find((goal) => goal.id === id).total
  assert.equal(total('wonAll'), ROSTER.length)
  const { store, ledger } = make()
  for (const { id } of ROSTER.slice(1)) ledger.mark('won', id)
  for (let i = 1; i < total('freedAll'); i++) ledger.mark('freed', `cage${i}`)
  ledger.flush()
  const { board } = make(store.value)
  board.settle()
  assert.deepEqual(['wonAll', 'freedAll'].map((id) => board.get(id).done), [false, false])
})

test('counting unlocks once, tells sensible steps and survives a reload', () => {
  const { store, ledger, board, log } = make()
  for (let i = 0; i < 30; i++) ledger.add('horn')
  assert.deepEqual(log, ['step horn 10', 'horn'])
  ledger.flush()
  const again = make(store.value)
  assert.equal(again.ledger.value('horn'), 30)
  assert.ok(again.board.get('horn').done)
  assert.equal(again.board.get('horn100').value, 30)
  again.board.clear()
  assert.equal(again.board.done, 0)
  assert.equal(again.store.value.entries.horn, undefined)
  assert.equal(board.done, 1)
})

test('a goal stays done when its total grows later', () => {
  const { ledger, board } = make()
  board.setTotal('gallery', 2)
  ledger.mark('gallery', 'a')
  ledger.mark('gallery', 'b')
  assert.ok(board.get('gallery').done)
  board.setTotal('gallery', 9)
  assert.ok(board.get('gallery').done)
})

test('the last one comes when every other is done', () => {
  const { ledger, board, log } = make()
  ledger.add('minutes', 42)
  for (const goal of goals) if (goal.id !== 'all') board.grant(goal.id)
  assert.equal(log.at(-1), 'all')
  assert.equal(board.done, goals.length)
  assert.equal(ledger.finished, 42)
})

test('events feed the right goals', () => {
  const { ledger, board, log } = make()
  const bus = new Bus()
  let time = 0
  feed(bus, board, () => time)
  const boom = (at, source = 'bomb', car = false) => {
    time = at
    bus.emit('boom', { source, car, radius: 7 })
  }
  boom(0)
  for (let i = 0; i < 4; i++) boom(10 + i)
  assert.equal(ledger.value('chain'), 4)
  boom(14, 'bomb', true)
  assert.ok(log.includes('chain') && log.includes('bomb') && log.includes('blown'))
  boom(15, 'car', true)
  assert.equal(ledger.value('bomb'), 6)
  bus.emit('biome', { id: 'natal' })
  bus.emit('goal', { count: 1 })
  assert.ok(log.includes('coldshot') && log.includes('goal'))
  bus.emit('topple', { set: 'letters', down: 9, total: 9 })
  assert.ok(log.includes('typo') && log.includes('letters'))
  bus.emit('flip', { kind: 'back', turns: 2 })
  assert.ok(log.includes('back') && log.includes('double'))
  bus.emit('unlock', { id: 'sneaker' })
  assert.ok(log.includes('sneaker') && !log.includes('sneakers'))
  bus.emit('lap', { seconds: 140, best: 140 })
  assert.ok(log.includes('lap') && !log.includes('fastlap'))
  const position = { x: 0, y: 0, z: 0 }
  bus.emit('dragon', { kin: 'breu', act: 'pass', position })
  assert.ok(log.includes('dragon') && !log.includes('escort'))
  bus.emit('dragon', { kin: 'breu', act: 'escort', position })
  bus.emit('dragon', { kin: 'ilheu', act: 'eye', position })
  bus.emit('dragon', { kin: 'abrolhos', act: 'rise', position })
  assert.ok(log.includes('escort') && log.includes('blink') && log.includes('giant') && !log.includes('side'))
  assert.equal(ledger.value('kin'), 3)
  for (const id of ['north', 'wind', 'north']) bus.emit('rescue', { id, kin: 'cub', found: 1, total: 3, position })
  assert.ok(log.includes('freed') && !log.includes('freedAll'))
  bus.emit('rescue', { id: 'towers', kin: 'brasa', found: 3, total: 3, position })
  assert.ok(log.includes('freedAll'))
  bus.emit('sunk', { id: 'north', by: 'fire', position })
  assert.ok(!log.includes('sunk'))
  bus.emit('sunk', { id: 'north', by: 'ram', position })
  bus.emit('netted', { seconds: 4 })
  assert.ok(log.includes('sunk') && log.includes('netted'))
  bus.emit('happening', { id: 'rain', state: 'start' })
  bus.emit('happening', { id: 'rain', state: 'won' })
  assert.ok(log.includes('witness') && log.includes('won'))
})

test('the pair of sneakers can be found on two different days', () => {
  assert.match(fs.readFileSync(new URL('../src/blast/blast.ts', import.meta.url), 'utf8'), /set: `sneaker \$\{index\}`/)
  const kick = ({ board }, foot) => {
    const bus = new Bus()
    feed(bus, board, () => 0)
    bus.emit('topple', { set: `sneaker ${foot}`, down: 1, total: 2 })
  }
  const today = make()
  kick(today, 0)
  kick(today, 0)
  today.ledger.flush()
  assert.deepEqual(today.log, ['sneaker'])
  const later = make(today.store.value)
  kick(later, 1)
  assert.deepEqual(later.log, ['sneakers'])
})

test('every act a dragon goal waits for is still told by that beast', () => {
  const read = (folder) => fs.readdirSync(new URL(folder, import.meta.url), { recursive: true }).filter((name) => name.endsWith('.ts')).map((name) => fs.readFileSync(new URL(`${folder}${name.replaceAll('\\', '/')}`, import.meta.url), 'utf8')).join('\n')
  const breu = read('../src/wings/beasts/breu/')
  const all = read('../src/wings/') + read('../src/sanctuary/')
  const waited = goals.filter(({ stat }) => /^(breu|brasa|ilheu|marulho|fossa|abrolhos):/.test(stat))
  assert.ok(waited.length >= 10, String(waited.length))
  for (const { id, stat } of waited) {
    const [kin, act] = stat.split(':')
    assert.match(kin === 'breu' ? breu : all, new RegExp(`(?:tell|cue)\\((?:'${kin}', )?'${act}'`), `${id} waits for ${stat}`)
  }
})

test('a dragon far away does not count as met', () => {
  const { ledger, board } = make()
  const bus = new Bus()
  feed(bus, board, () => 0, ({ x }) => x < 100)
  bus.emit('dragon', { kin: 'breu', act: 'strike', position: { x: 300, y: 20, z: 0 } })
  assert.equal(ledger.value('kin'), 0)
  bus.emit('dragon', { kin: 'breu', act: 'strike', position: { x: 30, y: 20, z: 0 } })
  assert.equal(ledger.value('kin'), 1)
})

test('what a dragon does on the screen counts from afar, a dot in the sky is nobody met', () => {
  const { ledger, board } = make()
  const bus = new Bus()
  const tell = (kin, act, x) => bus.emit('dragon', { kin, act, position: { x, y: 20, z: 0 } })
  feed(bus, board, () => 0, ({ x }) => x < 100, ({ x }) => x < 300)
  tell('breu', 'far', 200)
  tell('brasa', 'gate', 200)
  tell('breu', 'strike', 400)
  assert.equal(ledger.value('kin') + ledger.value('breu:strike'), 0)
  tell('breu', 'strike', 200)
  tell('marulho', 'bite', 200)
  tell('fossa', 'slam', 200)
  assert.deepEqual(['breu:strike', 'marulho:bite', 'kin'].map((stat) => ledger.value(stat)), [1, 1, 3])
})

test('a witness sees what is on the screen and never through a hill, the sea or the back of the head', () => {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 4000)
  camera.position.set(0, 5, 10)
  camera.lookAt(0, 5, -100)
  let open = 1
  const { near, sees } = new Witness({ x: 0, y: 0, z: 0 }, camera, { clearance: () => open })
  assert.ok(near({ x: 0, y: 30, z: -109 }) && !near({ x: 0, y: 30, z: -111 }))
  assert.ok(sees({ x: 0, y: 20, z: -300 }), 'far out at sea')
  for (const [name, x, y, z] of [['behind', 0, 20, 300], ['beside', 400, 20, -100], ['too far', 0, 20, -500], ['under the sea', 0, -46, -200]]) assert.ok(!sees({ x, y, z }), name)
  open = 0.5
  assert.ok(!sees({ x: 0, y: 20, z: -300 }), 'behind a hill')
})

test('a dragon that somebody else frees far away is not the work of the player', () => {
  const { ledger, board } = make()
  const bus = new Bus()
  feed(bus, board, () => 0, ({ x }) => x < 100)
  bus.emit('rescue', { id: 'north', kin: 'cub', found: 1, total: 3, position: { x: 300, y: 0, z: 0 } })
  assert.equal(ledger.value('freed'), 0)
  bus.emit('rescue', { id: 'north', kin: 'cub', found: 1, total: 3, position: { x: 30, y: 0, z: 0 } })
  assert.equal(ledger.value('freed'), 1)
})

test('places are unique, inside the world and well spread', () => {
  assert.ok(places.length >= 52 && places.length <= 64, String(places.length))
  assert.equal(new Set(places.map((place) => place.id)).size, places.length)
  for (const place of places) {
    for (const key of ['name', 'line', 'hint']) for (const lang of ['en', 'pt']) assert.ok(place[key][lang].length > 3 && place[key][lang].length <= 52, `${place.id} ${key} ${place[key][lang].length}`)
    assert.match(place.name.pt, /^[^a-z]+\.$/)
    assert.doesNotMatch(place.name.pt, /LUCAS LIMA/)
  }
  for (const a of places) for (const b of places) if (a !== b && !a.seen && !b.seen) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > Math.max(a.r, b.r), `${a.id} ${b.id}`)
})

test('driving through a place finds it once, seeing a far one needs a look', () => {
  const { ledger } = make()
  const book = new PlaceBook(places, ledger)
  const seen = []
  book.onFound = (place, found) => seen.push([place.id, found])
  let arrived = null
  book.onArrive = (place) => (arrived = place.id)
  book.follow('lighthouse')
  for (let i = 0; i < 10; i++) book.update(0.2, 240, 334, 0, -1)
  assert.deepEqual(seen, [['lighthouse', 1]])
  assert.equal(arrived, 'lighthouse')
  assert.equal(book.target, null)
  const gap = Math.hypot(60, 57)
  for (let i = 0; i < 10; i++) book.update(0.2, 240, 334, 60 / gap, 57 / gap)
  assert.equal(seen.at(-1)[0], 'whale')
  assert.equal(ledger.value('places:praia'), 2)
  assert.equal(heading(0, -1), 'n')
  assert.equal(heading(1, 0), 'e')
  assert.equal(heading(-1, 1), 'sw')
})

const wheel = (surface = 'asphalt') => ({ contact: true, surface })
const car = (over = {}) => ({ position: { x: 0, y: 14, z: 0 }, velocity: { x: 0, y: 0, z: -20 }, forward: { x: 0, y: 0, z: -1 }, wheels: [wheel(), wheel(), wheel(), wheel()], submerged: 0, airborne: false, reverse: false, ...over })

test('driving adds distance, drifts, air time and crossings', () => {
  const { ledger, log } = make()
  const spans = (kind) => layout[kind].map((span) => ({ id: `${kind}:${span.road}`, half: span.width / 2, points: span.points }))
  const driving = new Driving(ledger, spans('bridges'), spans('tunnels'))
  for (let i = 0; i < 60 * 60; i++) driving.update(1 / 60, car(), true)
  assert.ok(Math.abs(ledger.value('km') - 1.2) < 0.02, String(ledger.value('km')))
  assert.ok(log.includes('km1'))
  for (let i = 0; i < 300; i++) driving.update(1 / 60, car({ velocity: { x: 9, y: 0, z: -14 } }), true)
  for (let i = 0; i < 60; i++) driving.update(1 / 60, car(), true)
  assert.ok(log.includes('drift'))
  for (let i = 0; i < 120; i++) driving.update(1 / 60, car({ airborne: true, wheels: [] , position: { x: 0, y: 91, z: 0 } }), true)
  assert.ok(Math.abs(ledger.value('air') - 2 / 60) < 0.01)
  driving.leapt(30)
  assert.ok(log.includes('freefly'))
  for (const kind of ['bridges', 'tunnels']) for (const span of layout[kind]) for (const [x, y, z] of span.points) for (let i = 0; i < 6; i++) driving.update(1 / 60, car({ position: { x, y, z } }), true)
  assert.ok(log.includes('bridges') && log.includes('tunnels'))
  const before = ledger.value('km')
  for (let i = 0; i < 100; i++) driving.update(1 / 60, car(), false)
  assert.equal(ledger.value('km'), before)
})

test('every loose ground a goal asks for exists on the island', () => {
  const painted = fs.readFileSync(new URL('../src/terrain/ground.ts', import.meta.url), 'utf8').match(/LAYER_SURFACE: Surface\[\] = \[([^\]]+)\]/)[1].match(/\w+/g)
  const grounds = new Set([...painted, ...Object.values(layout.roads).map(({ surface }) => surface), 'ice'])
  assert.ok(grounds.size >= 8 && !grounds.has(undefined), [...grounds].join())
  const { ledger, log } = make()
  const driving = new Driving(ledger, [], [])
  for (const ground of grounds) for (let i = 0; i < 60 * 60; i++) driving.update(1 / 60, car({ wheels: Array(4).fill(wheel(ground)) }), true)
  for (const id of ['snow', 'ice', 'sand', 'mud']) assert.ok(log.includes(id), id)
})

test('rewards follow the groups, can be worn and go away with a reset', () => {
  const { board, ledger } = make()
  const wardrobe = new Wardrobe(board)
  const won = []
  wardrobe.onUnlock = (reward) => won.push(reward.id)
  assert.ok(wardrobe.open('factory') && wardrobe.open('bare') && !wardrobe.open('tomato'))
  assert.equal(wardrobe.wear('tomato'), false)
  ledger.add('horn', 25)
  ledger.add('laps')
  wardrobe.review()
  assert.deepEqual(won, ['tomato'])
  assert.ok(wardrobe.wear('tomato'))
  board.clear()
  wardrobe.review()
  assert.equal(wardrobe.worn.paint, 'factory')
  for (const reward of rewards) if (reward.group && reward.group !== 'total') assert.ok(reward.need <= goals.filter((goal) => goal.group === reward.group).length, reward.id)
})

test('a hat won with goals that left the list stays won', () => {
  const dragons = goals.filter((goal) => goal.group === 'dragons').slice(0, 4)
  const { board } = make({ version: 2, done: [...dragons.map(({ id }) => id), 'fold', 'bigcat', 'snowbath'] })
  assert.equal(board.doneIn('dragons'), 4)
  const wardrobe = new Wardrobe(board)
  assert.ok(wardrobe.open('cub') && wardrobe.open('moonless'))
  assert.ok(!wardrobe.open('paper'))
})

test('every ramp out of the water counts once and only when the car really leaves', () => {
  const { ledger } = make({})
  const landings = [0, 100, 200, 300].map((x, i) => ({ id: `rampa ${i}`, x, z: 500 }))
  const voyage = new Voyage(ledger, layout.river, landings)
  const pass = (x, z, afloat) => {
    for (let i = 0; i < 16; i++) voyage.update(1 / 60, { position: { x, y: 0, z }, afloat })
  }
  const climb = (x) => {
    for (let z = 530; z > 470; z -= 4) pass(x, z, z > 498)
  }
  climb(0)
  climb(0)
  assert.equal(ledger.value('ashore'), 1)
  for (let z = 530; z > 470; z -= 4) pass(100, z, true)
  pass(100, 490, false)
  pass(100, 530, true)
  assert.equal(ledger.value('ashore'), 1)
  climb(50)
  assert.equal(ledger.value('ashore'), 1)
  for (const x of [100, 200, 300]) climb(x)
  assert.equal(ledger.value('ashore'), 4)
})

test('sailing counts metres, the waterfall, the whole river and a lap around the island', () => {
  const { ledger } = make({})
  const voyage = new Voyage(ledger, layout.river)
  const sail = (x, z, afloat = true) => {
    for (let i = 0; i < 16; i++) voyage.update(1 / 60, { position: { x, y: 0, z }, afloat })
  }
  for (let i = 40; i < layout.river.length; i += 3) sail(layout.river[i][0], layout.river[i][2])
  assert.equal(ledger.value('splash'), 1)
  assert.equal(ledger.value('barrel'), 1)
  assert.equal(ledger.value('descent'), 0)
  assert.ok(ledger.value('sail') > 0.6 && ledger.value('sail') < 0.9, String(ledger.value('sail')))
  for (let i = 0; i < 30; i++) sail(0, 0, false)
  for (let i = 4; i < layout.river.length; i += 3) sail(layout.river[i][0], layout.river[i][2], i % 12 > 2)
  assert.equal(ledger.value('descent'), 1)
  const ring = (from, to) => {
    for (let a = from; a < to; a += 0.05) sail(Math.cos(a) * 470, Math.sin(a) * 470)
  }
  ring(0, 5)
  for (let i = 0; i < 40; i++) sail(20, 330, false)
  ring(5, 7)
  assert.equal(ledger.value('around'), 0)
  ring(7, 13.4)
  assert.equal(ledger.value('around'), 1)
})
