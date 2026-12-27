import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

const { CENTRE, DT, openRig } = await import('../dev/santuario.rig.ts')

let opened = null
const room = async () => {
  opened ??= openRig().then(async (rig) => (assert.equal(await rig.ready(), true), rig))
  const rig = await opened
  rig.put(20, 0.4, 2, 1.5)
  for (let i = 0; i < 4200 && rig.sanctuary.giant.act !== 'sleep'; i++) rig.step()
  rig.sanctuary.giant.wait = 280
  return rig
}
const go = (rig, seconds, each) => {
  for (let i = 0; i < seconds / DT; i++) {
    rig.input({})
    rig.step()
    if (each?.(i * DT) === false) return
  }
}
const world = (x, y, z) => ({ x: CENTRE.x + x, y, z: CENTRE.z + z })

test('a festa do primeiro dragao espera a cena do olho acabar', async () => {
  const rig = await openRig()
  const told = []
  let [time, met] = [0, -1]
  rig.events.on('dragon', ({ kin, act }) => told.push([kin, act, time]))
  rig.put(88, 0.5, 6, Math.PI / 2)
  for (let i = 0; i < 1500 && (met < 0 || time < met + 14); i++) {
    rig.input({})
    rig.step()
    time += DT
    if (met < 0 && rig.sanctuary.giant.act === 'peek') met = time
  }
  assert.ok(met > 0 && met < 3, `o olho abriu em ${met}`)
  assert.equal(told[0]?.[0], 'abrolhos')
  assert.ok(told[0][2] - met > 11.5 && told[0][2] - met < 13, `${told[0][2] - met}`)
  rig.sanctuary.dispose()
})

test('o olho so abre quando esta na tela, e a perna da cauda tapa a vista', async () => {
  const rig = await openRig()
  assert.equal(await rig.ready(), true)
  const { giant } = rig.sanctuary
  rig.put(400, 0.4, 0, 0)
  for (let i = 0; i < 900 && giant.act !== 'sleep'; i++) rig.step()
  giant.time += 200
  rig.put(94, 0.4, 35, -Math.PI / 2)
  go(rig, 3)
  assert.equal(giant.sense.sees, false)
  assert.equal(giant.act, 'sleep')
  rig.put(88, 0.4, 6, Math.PI / 2)
  go(rig, 0.5)
  assert.equal(giant.act, 'peek')
  rig.sanctuary.dispose()
})

test('a testa ergue o carro tambem quando ele para na beirada', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  for (const [x, z, yaw] of [[59, -7.4, 0], [59, -7.4, Math.PI / 2], [59, -7.4, -Math.PI / 2], [46, -7.4, Math.PI / 2], [52.5, -13, 0], [52.5, 0.6, 0]]) {
    rig.put(x, 19, z, yaw)
    go(rig, 1.2)
    assert.equal(giant.aboard, true, `fora da testa em ${x},${z}`)
    rig.events.emit('horn')
    assert.equal(giant.act, 'lift', `${x},${z}`)
    let high = 0
    go(rig, 9.5, () => void (high = Math.max(high, rig.state.position.y)))
    assert.ok(high > 37, `parou em ${high.toFixed(1)} m saindo de ${x},${z},${yaw.toFixed(1)}`)
    rig.put(20, 0.4, 2, 1.5)
    for (let i = 0; i < 4200 && giant.act !== 'sleep'; i++) rig.step()
  }
})

test('uma pancada irrita, tres seguidas acordam o rugido', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  rig.put(100, 0.4, -30, 1.2)
  go(rig, 1)
  giant.act = 'sleep'
  const knock = () => rig.events.emit('boom', { position: world(60, 6, 0), radius: 9 })
  knock()
  assert.equal(giant.act, 'glare')
  go(rig, 8)
  assert.equal(giant.act, 'sleep')
  go(rig, 26)
  const acts = new Set()
  for (let i = 0; i < 6 && !acts.has('roar'); i++) {
    knock()
    go(rig, 1.6, () => void acts.add(giant.act))
  }
  assert.ok(acts.has('glare') && acts.has('roar'), [...acts].join())
})

test('a buzina no salao faz os filhotes responderem um de cada vez, e a bomba os esconde', async () => {
  const rig = await openRig({ freed: [] })
  assert.equal(await rig.ready(), true)
  rig.put(20, 0.4, 2, 1.5)
  go(rig, 3)
  const { kids } = rig.sanctuary.children
  const awake = kids.filter(({ role }) => role !== 'sleep')
  assert.ok(awake.length >= 3)
  go(rig, 2)
  rig.events.emit('horn')
  const starts = awake.map((kid) => kid.song)
  assert.ok(starts.every((wait) => wait > 0.2), starts.join())
  assert.equal(new Set(starts.map((wait) => wait.toFixed(3))).size, starts.length)
  go(rig, 3)
  rig.events.emit('boom', { position: world(10, 2, 0), radius: 8 })
  assert.ok(awake.every((kid) => kid.fear > 2))
  go(rig, 5)
  assert.ok(awake.every((kid) => kid.fear <= 0), awake.map((kid) => kid.fear.toFixed(1)).join())
  rig.sanctuary.dispose()
})

test('a camera so procura o gigante do lado de fora, e sobe mais no rugido', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  rig.put(20, 0.4, 2, 1.5)
  go(rig, 4)
  rig.looks.length = 0
  go(rig, 2)
  assert.equal(rig.looks.length, 0)
  rig.put(110, 0.4, -10, Math.PI / 2)
  go(rig, 2)
  rig.looks.length = 0
  assert.equal(giant.roar(110, -10), true)
  go(rig, 4)
  assert.ok(rig.looks.length > 200)
  assert.ok(Math.max(...rig.looks.map(([, y]) => y)) > 24)
  for (let i = 0; i < 1200 && giant.act !== 'sleep'; i++) rig.step()
})

test('perto a cabeca ruge mais baixo, para caber na tela', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  rig.put(300, 0.4, 0, 0)
  go(rig, 1)
  const height = (x, z) => {
    giant.act = 'sleep'
    assert.equal(giant.roar(x, z), true)
    go(rig, 5)
    const y = giant.spine.spot[1]
    for (let i = 0; i < 1200 && giant.act !== 'sleep'; i++) rig.step()
    return y
  }
  const [near, far] = [height(100, 0), height(200, 60)]
  assert.ok(near < far - 4, `${near.toFixed(1)} ${far.toFixed(1)}`)
  assert.ok(near > 17 && far < 28)
})

test('navio navegando perto acorda o gigante mesmo fora do ataque do momento, destroco parado nao', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  rig.put(300, 0.4, 0, 0)
  go(rig, 1)
  const ship = (y, vx) => ({ id: `${y}:${vx}`, x: CENTRE.x + 90, y, z: CENTRE.z + 60, yaw: 0, vx, vz: 0, radius: 6, mast: 12, sound: false, waves: 0, hit(blow) { this.waves += blow === 'wave' } })
  const wakes = (one) => {
    giant.act = 'sleep'
    giant.wait = 200
    rig.world.hunt = { fleet: { quarries: [one] } }
    let woke = false
    go(rig, 8, () => void (woke ||= giant.act === 'roar'))
    rig.world.hunt = null
    for (let i = 0; i < 1200 && giant.act !== 'sleep'; i++) rig.step()
    return woke
  }
  const sailing = ship(0, 3)
  assert.equal(wakes(sailing), true)
  assert.equal(sailing.waves, 1)
  assert.equal(wakes(ship(0, 0)), false)
  assert.equal(wakes(ship(-60, 3)), false)
})

test('o rugido puxa a escuridao aos poucos, sem corte de luz, e devolve o ceu depois', async () => {
  const rig = await room()
  const { giant, gloom } = rig.sanctuary
  rig.put(230, 0.4, 60, 0)
  for (let i = 0; i < 1200 && giant.act !== 'sleep'; i++) rig.step()
  go(rig, 6)
  const before = gloom.weight
  assert.equal(giant.roar(230, 60), true)
  let [last, jump, most] = [before, 0, 0]
  go(rig, 8, () => {
    jump = Math.max(jump, Math.abs(gloom.weight - last))
    last = gloom.weight
    most = Math.max(most, last)
  })
  assert.ok(most > 0.75 && most > before + 0.3, `${before.toFixed(2)} ${most.toFixed(2)}`)
  assert.ok(jump < 0.03, `${jump}`)
  go(rig, 14)
  assert.ok(gloom.weight < before + 0.08, `${gloom.weight}`)
})

test('la em cima quem acelera pula da testa, ninguem fica preso', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  rig.put(52.5, 19, -7, 0)
  go(rig, 1.2)
  rig.events.emit('horn')
  go(rig, 9)
  assert.equal(giant.act, 'hold')
  assert.ok(rig.state.position.y > 37)
  let low = 99
  for (let i = 0; i < 6 / DT; i++) {
    rig.input({ throttle: 1 })
    rig.step()
    low = Math.min(low, rig.state.position.y)
  }
  assert.ok(low < 12, `continuou la em cima, ${low.toFixed(1)}`)
  rig.input({})
})
