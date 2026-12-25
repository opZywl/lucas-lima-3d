(async () => {
  const { visual, stage, car, climate } = window.__car
  const { events, renderer, scene } = stage
  const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000))
  const results = {}
  const check = (name, ok, detail) => (results[name] = ok ? 'ok' : `FALHOU ${JSON.stringify(detail)}`)
  const find = (name) => {
    let found = null
    visual.group.traverse((node) => node.name === name && (found = node))
    return found
  }
  const sample = async (seconds, read) => {
    const seen = []
    const end = performance.now() + seconds * 1000
    while (performance.now() < end) {
      seen.push(read())
      await wait(0.02)
    }
    return seen
  }
  const { values } = visual.signals

  await wait(0.5)
  const wheel = find('car_steering_wheel')
  const straight = wheel.quaternion.clone()
  car.steer = 0.4
  await wait(0.2)
  check('volante gira', straight.angleTo(wheel.quaternion) > 1, straight.angleTo(wheel.quaternion))
  car.steer = 0

  car.brake = 1
  await wait(0.35)
  const braking = values[4]
  car.brake = 0
  await wait(0.6)
  check('freio acende e apaga', braking > 0.7 && values[4] < 0.05, [braking, values[4]])

  car.reverse = true
  await wait(0.35)
  const reversing = values[5]
  car.reverse = false
  await wait(0.6)
  check('re acende e apaga', reversing > 2 && values[5] < 0.05, [reversing, values[5]])

  visual.blink('left')
  const left = await sample(2.2, () => [values[6], values[7]])
  visual.blink(null)
  const edges = left.filter(([a], i) => i && a > 0.5 !== left[i - 1][0] > 0.5).length
  check('pisca so a esquerda', edges >= 4 && edges <= 8 && left.every(([, b]) => b < 0.02), edges)

  events.emit('respawn')
  const both = await sample(1.5, () => Math.min(values[6], values[7]))
  await wait(3.6)
  check('alerta no respawn', Math.max(...both) > 0.5 && values[6] < 0.05 && values[7] < 0.05, [Math.max(...both), values[6]])

  car.boost = true
  await wait(0.35)
  const bar = values[2]
  car.boost = false
  await wait(0.6)
  check('barra de led no turbo', bar > 8 && values[2] < 0.1, [bar, values[2]])

  const night = climate.night
  climate.night = 1
  car.lights = false
  await wait(0.8)
  const lit = visual.signals.beams.map((beam) => beam.intensity)
  climate.night = 0
  await wait(1)
  const dark = visual.signals.beams.map((beam) => beam.intensity)
  climate.night = night
  check('farois seguem a noite', lit.every((power) => power > 100) && dark.every((power) => power === 0), { lit, dark })

  const loads = ['natal', 'praia', 'serra', 'lucas']
  const swaps = []
  for (const id of loads) {
    events.emit('biome', { id, from: null, first: false })
    await wait(1.4)
    swaps.push([id, loads.filter((each) => find(`car_cargo_${each}`)?.visible).join()])
  }
  check('carga troca com o bioma', swaps.every(([id, shown]) => shown === (id === 'lucas' ? '' : id)), swaps)

  const glass = find('car_glass_glass')
  const height = (x, y) => {
    const { position } = glass.geometry.attributes
    const order = glass.geometry.index
    let best = Infinity
    for (let i = 0; i < order.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => order.getX(i + k)).map((k) => [position.getX(k), position.getY(k), position.getZ(k)])
      if (a[2] > 0) continue
      const area = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
      const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / area
      const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / area
      if (u >= 0 && v >= 0 && u + v <= 1) best = Math.min(best, u * a[2] + v * b[2] + (1 - u - v) * c[2])
    }
    return best
  }
  const tipOf = (name) => {
    const blade = find(name).children[0]
    const { position } = blade.geometry.attributes
    const far = visual.group.position.clone().set(0, 0, 0)
    const each = far.clone()
    for (let i = 0; i < position.count; i++) if (each.fromBufferAttribute(position, i).x > far.x) far.copy(each)
    return () => {
      blade.updateWorldMatrix(true, false)
      const { x, y, z } = visual.body.worldToLocal(blade.localToWorld(far.clone()))
      return [x, y, height(x, y) - z].map((value) => Number(value.toFixed(4)))
    }
  }
  const arms = ['car_wiper_l', 'car_wiper_r'].map((name) => ({ arm: find(name), parked: find(name).quaternion.clone(), tip: tipOf(name) }))
  const resting = arms.map(({ tip }) => tip())
  visual.wipe(2)
  const strokes = await sample(2.6, () => arms.map(({ tip }) => tip()))
  await wait(0.5)
  const highest = arms.map((_, k) => strokes.map((stroke) => stroke[k]).reduce((top, each) => (each[1] > top[1] ? each : top)))
  const gaps = strokes.flat().map(([, , gap]) => gap)
  check(
    'limpador varre encostado no vidro e volta',
    resting.every(([, y]) => y < 1.17) &&
      highest.every(([x, y]) => y > 1.55 && Math.abs(x) < 0.6) &&
      gaps.every((gap) => Math.abs(gap) < 0.006) &&
      arms.every(({ arm, parked }) => parked.angleTo(arm.quaternion) < 0.02),
    { resting, highest, gap: [Math.min(...gaps), Math.max(...gaps)] }
  )

  const soak = async (surface, seconds, submerged = 0) => {
    const { wheels } = car
    for (let i = 0; i < seconds * 30; i++) visual.dirt.step(1 / 30, wheels.map((each) => ({ ...each, contact: true, slip: 0.1, surface })), 14, submerged, 0, 0)
    return [visual.dirt.mud, visual.dirt.sand, visual.dirt.snow].map((value) => Number(value.toFixed(2)))
  }
  visual.dirt.set({ mud: 0, sand: 0, snow: 0, damp: 0 })
  const mud = await soak('mud', 8)
  const washed = await soak('water', 6, 0.4)
  const sand = await soak('sand', 8)
  visual.dirt.set({ mud: 0, sand: 0, snow: 0, damp: 0 })
  const snow = await soak('snow', 8)
  const asphalt = (visual.dirt.set({ mud: 0, sand: 0, snow: 0, damp: 0 }), await soak('asphalt', 20))
  visual.dirt.set({ mud: 0, sand: 0, snow: 0, damp: 0 })
  check('sujeira por superficie', mud[0] > 0.6 && washed[0] < 0.05 && sand[1] > 0.5 && snow[2] > 0.5 && asphalt.every((value) => value < 0.02), { mud, washed, sand, snow, asphalt })

  car.velocity.set(0, 0, -20)
  await wait(0.4)
  car.velocity.set(0, 0, 0)
  await wait(0.1)
  const probe = visual.exhaust.position.clone().applyMatrix4(visual.group.matrixWorld.clone().invert())
  check('escape no lugar', Math.abs(probe.x - 0.605) < 0.01 && Math.abs(probe.z - 2.01) < 0.01, probe.toArray())

  const quality = { ...stage.quality }
  await wait(0.3)
  const before = { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }
  for (let i = 0; i < 2; i++) {
    events.emit('quality', { quality: { ...quality, tier: 'low' } })
    await wait(0.9)
    events.emit('quality', { quality: { ...quality, tier: 'high' } })
    await wait(0.9)
  }
  const after = { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }
  check('troca de qualidade sem vazar', after.geometries <= before.geometries + 2 && after.textures <= before.textures + 2, { before, after })

  const stats = stage.stats()
  const inside = () => {
    let count = 0
    scene.traverse((node) => (count += node.name?.startsWith('car') ? 1 : 0))
    return count
  }
  const held = inside()
  stage.onFrame(() => {})
  visual.update = () => {}
  visual.dispose()
  await wait(0.4)
  check('dispose limpa a cena', held > 10 && inside() === 0, [held, inside()])
  return { results, falhas: Object.values(results).filter((value) => value !== 'ok').length, stats }
})()
