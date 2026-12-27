import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

const { CENTRE, DT, local, openRig } = await import('../dev/santuario.rig.ts')
const { waveHeight } = await import('../src/water/waves.ts')
const { tempo } = await import('../src/core/tempo.ts')

const level = ({ x, z }) => 1 - 2 * (x * x + z * z)
let opened = null
const room = async () => {
  opened ??= openRig().then(async (rig) => (assert.equal(await rig.ready(), true), rig))
  const rig = await opened
  rig.world.hunt = null
  rig.put(20, 0.4, 2, 1.5)
  for (let i = 0; i < 3600 && rig.sanctuary.giant.act !== 'sleep'; i++) rig.step()
  rig.sanctuary.giant.wait = 280
  return rig
}
const go = (rig, seconds, wish = {}, each) => {
  for (let i = 0; i < seconds / DT; i++) {
    rig.input(typeof wish === 'function' ? wish(i * DT) : wish)
    rig.step()
    each?.(i * DT)
  }
}

test('navio de cacador perto acorda o rugido, e a onda acerta cada um uma vez so', async () => {
  const rig = await room()
  const { sanctuary } = rig
  const ship = (x, z) => ({ id: `${x}`, x: CENTRE.x + x, y: 0, z: CENTRE.z + z, yaw: 0, vx: 0, vz: 0, radius: 6, mast: 12, sound: true, blows: [], hit(blow, at, power) { this.blows.push([blow, power, at.x, at.z]) } })
  const ships = [ship(-120, -110), ship(190, 0), ship(0, 330)]
  rig.world.hunt = { fleet: { quarries: ships } }
  rig.put(88, 0.5, 30, 1.2)
  sanctuary.giant.wait = 200
  const acts = new Set()
  go(rig, 16, {}, () => acts.add(sanctuary.giant.act))
  assert.ok(acts.has('roar'), `${[...acts]}`)
  assert.deepEqual(ships.map((s) => s.blows.length), [1, 1, 0])
  for (const s of ships.slice(0, 2)) {
    const [blow, power, x, z] = s.blows[0]
    assert.equal(blow, 'wave')
    assert.ok(power > 0.3 && power < 1.3, `${power}`)
    assert.deepEqual([x, z], [CENTRE.x, CENTRE.z])
  }
  rig.world.hunt = null
})

test('navio afundado ou ausente nao acorda ninguem', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  const gone = { id: 'gone', x: CENTRE.x + 90, y: -60, z: CENTRE.z + 40, yaw: 0, vx: 0, vz: 0, radius: 6, mast: 12, sound: false, hit() {} }
  rig.world.hunt = { fleet: { quarries: [gone] } }
  rig.put(24, 0.4, 0, 1.5)
  giant.wait = 200
  go(rig, 6)
  assert.equal(giant.act, 'sleep')
  gone.sound = true
  giant.act = 'peek'
  giant.clock = 0
  go(rig, 3)
  assert.equal(giant.act, 'roar')
  rig.world.hunt = null
  for (let i = 0; i < 2400 && giant.act !== 'sleep'; i++) rig.step()
})

test('cada dragao solto mora aqui, e o mesmo nunca conta duas vezes', async () => {
  const rig = await openRig({ freed: ['a', 'b'] })
  const guests = () => rig.sanctuary.children.kids.filter(({ role }) => role === 'guest').length
  rig.put(88, 0.5, 6, Math.PI / 2)
  rig.step()
  assert.equal(guests(), 2)
  const free = (id) => rig.events.emit('rescue', { id, kin: 'cub', found: 1, total: 9, position: { x: 0, y: 0, z: 0 } })
  free('b')
  assert.equal(guests(), 2)
  free('c')
  free('c')
  assert.equal(guests(), 3)
  for (let i = 0; i < 20; i++) free(`n${i}`)
  assert.equal(guests(), 8)
  rig.sanctuary.dispose()
})

test('a onda do rugido empurra o barco para fora sem virar nem jogar em terra', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  for (const [x, z] of [[96, -10], [30, 104], [-110, 60]]) {
    rig.put(x, 0.5, z, Math.atan2(x, z))
    go(rig, 2)
    const before = Math.hypot(...[0, 2].map((k) => local(rig.state.position)[k]))
    for (let i = 0; i < 1200 && giant.act !== 'sleep'; i++) rig.step()
    giant.act = 'sleep'
    assert.equal(giant.roar(90, 0), true)
    let [flat, high] = [1, -9]
    go(rig, 9, {}, () => {
      flat = Math.min(flat, level(rig.state.quaternion))
      high = Math.max(high, rig.state.position.y)
    })
    const at = local(rig.state.position)
    assert.ok(Math.hypot(at[0], at[2]) > before + 1.5, `nao saiu do lugar ${at}`)
    assert.ok(flat > 0.35, `quase virou ${flat.toFixed(2)}`)
    assert.ok(high > 0.2 && high < 6, `altura ${high.toFixed(1)}`)
    assert.equal(rig.state.afloat, true)
    for (let i = 0; i < 1200 && giant.act !== 'sleep'; i++) rig.step()
  }
})

test('ele nunca ergue a cabeca com alguem embaixo do queixo ou em cima dela', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  rig.put(52.5, 19, -7, 0)
  go(rig, 1.5)
  assert.equal(giant.aboard, true)
  assert.equal(giant.roar(90, 0), false)
  rig.put(38, 18.6, -7.4, -1.5)
  go(rig, 1)
  assert.equal(giant.roar(90, 0), false)
})

test('quem esta no salao durante o rugido nao leva tranco', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  rig.put(24, 0.4, 0, 1.5)
  go(rig, 2)
  const from = local(rig.state.position)
  assert.equal(giant.roar(90, 0), true)
  go(rig, 9)
  const at = local(rig.state.position)
  assert.ok(Math.hypot(at[0] - from[0], at[2] - from[2]) < 2.5, `${from} ${at}`)
})

test('o geiser ergue o barco e devolve inteiro', async () => {
  const rig = await room()
  const { tide } = rig.sanctuary
  tide.time = 8.6
  rig.put(5, 0.4, 1.5, 0.4)
  let [high, flat] = [0, 1]
  go(rig, 9, {}, () => {
    high = Math.max(high, rig.state.position.y)
    flat = Math.min(flat, level(rig.state.quaternion))
  })
  assert.ok(high > 6 && high < 13, `subiu ${high.toFixed(1)}`)
  assert.ok(flat > 0.5, `tombou ${flat.toFixed(2)}`)
  assert.equal(rig.state.afloat, true)
})

test('empurrar um cesto ate debaixo do ninho chama o filhote', async () => {
  const rig = await room()
  const { tide, plan } = rig.sanctuary
  const fed = []
  const cue = tide.cue
  tide.cue = (...news) => (news[0] === 'feed' && fed.push(news), cue(...news))
  const [deg, r] = plan.nests[3]
  const a = (deg * Math.PI) / 180
  const goal = [Math.cos(a) * (r - 6), Math.sin(a) * (r - 6)]
  const basket = tide.baskets[0]
  Object.assign(basket, { x: goal[0] * 0.56, z: goal[1] * 0.56, vx: 0, vz: 0, spin: 0, sunk: 0 })
  rig.put(basket.x - Math.cos(a) * 6, 0.4, basket.z - Math.sin(a) * 6, Math.atan2(-Math.cos(a), -Math.sin(a)))
  go(rig, 8, () => (fed.length ? { brake: 1 } : { throttle: 0.7 }))
  tide.cue = cue
  assert.equal(fed.length, 1, `cesto ficou em ${basket.x.toFixed(1)},${basket.z.toFixed(1)}`)
  assert.equal(fed[0][1], 1)
  assert.ok(basket.sunk > 0)
  go(rig, 27)
  assert.ok(basket.sunk <= 0 && Math.hypot(basket.x - basket.home[0], basket.z - basket.home[1]) < 8, 'o cesto volta para casa')
})

test('a lagoa e lisa e o mar la fora continua com onda', async () => {
  const rig = await room()
  const { waves } = rig.physics.water
  let [calm, wild] = [0, 0]
  for (let t = 0; t < 40; t += 0.7)
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2
      calm = Math.max(calm, Math.abs(waves(CENTRE.x + Math.cos(a) * 34, CENTRE.z + Math.sin(a) * 34, t)))
      wild = Math.max(wild, Math.abs(waves(CENTRE.x + Math.cos(a) * 120, CENTRE.z + Math.sin(a) * 120, t)))
    }
  assert.ok(calm < 0.01, `${calm}`)
  assert.ok(wild > 0.4, `${wild}`)
  assert.equal(typeof waveHeight, 'function')
})

test('perto dele os passaros se calam, longe tudo volta ao normal', async () => {
  const rig = await room()
  const { audio } = rig.world
  for (const [x, z] of [[24, 0], [110, 20]]) {
    rig.put(x, 0.4, z, 1.5)
    go(rig, 9)
    assert.ok(audio.tunnel > 0.7 && audio.tunnel < 0.8, `${x},${z}: ${audio.tunnel}`)
  }
  rig.put(-120, 0.4, 330, 1.5)
  go(rig, 9)
  assert.equal(audio.tunnel, 0)
})

test('movimento reduzido: nenhum tremor de camera e nenhuma camera lenta', async () => {
  const { slow } = tempo
  let slowed = 0
  tempo.slow = () => slowed++
  const count = async (reduced) => {
    const rig = await openRig({ reduced })
    assert.equal(await rig.ready(), true)
    slowed = 0
    rig.kicks.length = 0
    rig.put(96, 0.5, -10, 1.5)
    go(rig, 2)
    rig.sanctuary.giant.act = 'sleep'
    assert.equal(rig.sanctuary.giant.roar(90, 0), true)
    go(rig, 9)
    rig.put(-35, 37.2, 6.2, (100 * Math.PI) / 180, 14)
    go(rig, 3, { throttle: 1, boost: true })
    rig.sanctuary.dispose()
    return [rig.kicks.length, slowed]
  }
  try {
    const [kicks, slows] = await count(false)
    assert.ok(kicks >= 2 && slows === 1, `${kicks} ${slows}`)
    assert.deepEqual(await count(true), [0, 0])
  } finally {
    tempo.slow = slow
  }
})

test('ao fechar nao sobra nada: feitico do ceu, paredes, ouvintes', async () => {
  const rig = await openRig()
  const free = () => rig.physics.world.colliders.len()
  const empty = free()
  assert.equal(await rig.ready(), true)
  assert.ok(free() > empty + 100)
  assert.equal(rig.engine.sky.spells.length, 1)
  rig.sanctuary.dispose()
  assert.equal(rig.engine.sky.spells.length, 0)
  rig.physics.update(DT)
  assert.equal(free(), empty)
  const { act } = rig.sanctuary.giant
  rig.events.emit('horn')
  assert.equal(rig.sanctuary.giant.act, act)
})
