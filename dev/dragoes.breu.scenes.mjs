const pose = (x, z, yaw, wish, eye, more = '') => ({
  warm: 60,
  n: 1,
  every: 2,
  at: [x, z, 0],
  start: new Function('kit', `
    const { breu, ground, car, state } = kit
    const one = breu.body
    const { x, z } = car.position
    state.x = x; state.z = z - 9
    if (!breu.own) { breu.own = breu.update; breu.shown = breu.show }
    breu.update = () => {}
    breu.show = () => (state.drawn = one.show(kit.realm.stage))
    one.fade = 0; one.far = 0
    one.flyer.place(state.x, ground.height(state.x, state.z) + 1.7, state.z, ${yaw})
    one.settle(1)
    one.plant((a, b) => ground.height(a, b))
    state.wish = ${JSON.stringify(wish)}
  `),
  each: new Function('kit', 'clock', 'dt', `
    const { breu, ground, engine, state } = kit
    const one = breu.body
    const eye = engine.ctx.camera.position
    one.easy()
    Object.assign(one.wish, { stand: 1, power: 0, crouch: 0.1 }, state.wish)
    one.look(eye.x, eye.y, eye.z, dt)
    one.dark = engine.climate.night ?? engine.ctx.climate.night
    ${more}
    one.walk(dt, (a, b) => ground.height(a, b))
    one.update(dt)
  `),
  view: new Function('kit', `
    const { breu, ground, state } = kit
    const [ox, oy, oz] = ${JSON.stringify(eye)}
    const x = state.x + ox, z = state.z + oz
    return [[x, ground.height(x, z) + oy, z], [state.x, breu.body.flyer.spot[1] + ${eye[3] ?? 0.6}, state.z], ${eye[4] ?? 45}]
  `),
  tell: (kit) => JSON.stringify({ spot: [...kit.breu.body.flyer.spot].map((v) => +v.toFixed(1)), night: kit.engine.ctx.climate.night, drawn: kit.state.drawn, draws: kit.engine.ctx.renderer.info.render.drawCalls })
})

export const SCENES = {
  praia: pose(20, 330, 2.6, { perk: 1, tilt: 0.2 }, [4, 2.4, 9.5]),
  hub: pose(10, 40, 2.6, { sit: 1, perk: 1, tilt: 0.3, pupil: 1 }, [4, 2.4, 9.5, 1.2]),
  serra: pose(-318, 20, 2.6, { spread: 1, stars: 1, hunt: 0.6, jaw: 0.6, snarl: 0.6 }, [5, 2.4, 13, 1.4, 55]),
  natal: pose(0, -300, 2.6, { bow: 1, wag: 1, grin: 1, jaw: 0.3, pupil: 1 }, [4, 2.4, 9.5])
}

const MOODS = [
  { perk: 1, pupil: 1, tilt: 0.42, brow: 1, grin: 0.4, sit: 1 },
  { bow: 1, wag: 1, grin: 1, squint: 0.5, pupil: 1, perk: 0.8, jaw: 0.25 },
  { crouch: 0.9, hunt: 1, pupil: 0, lids: 0.32, slant: 0.7, perk: -0.5 },
  { jaw: 1, snarl: 0.9, slant: 1, pupil: 0.1, perk: -0.8, spread: 1, stars: 1.2, rear: 0.3, fork: 0.7 },
  { sit: 1, lids: 0.86, squint: 0.7, grin: 0.8, pupil: 0.7, perk: -0.1, tilt: -0.25 }
]

const live = (at, yaw, eye, run, more = {}) => ({
  warm: 40,
  n: 12,
  every: 6,
  at: [...at, 0],
  ...more,
  start: new Function('kit', `
    const { breu, ground, car, state, realm } = kit
    const { me, body } = breu
    if (!breu.own) { breu.own = breu.update; breu.shown = breu.show }
    const { x, z } = car.position
    state.x = x; state.z = z - ${more.off ?? 12}
    state.y = ground.height(state.x, state.z) + 1.7
    state.time = 0
    me.drop()
    me.act = 'cena'
    breu.show = () => (state.drawn = body.show(realm.stage), me.draw(state.drawn), state.drawn)
    breu.update = (dt) => {
      me.tick(dt)
      me.distance()
      body.easy()
      body.dark = kit.engine.ctx.climate.night
      state.time += dt
      if (state.run && state.run.next().done) state.run = null
      else if (!state.run) { Object.assign(body.wish, { stand: 1 }, state.rest); me.stand() }
      const [px, py, pz] = body.flyer.spot
      body.far = Math.min(1, Math.max(0, (realm.away(px, py, pz) - 12) / 36))
      body.update(dt)
    }
    me.floor = me.earth
    me.begin(state.x, state.y, state.z, ${yaw}, 1)
    body.fade = 0
    state.moods = ${JSON.stringify(MOODS)}
    state.make = () => { ${run} }
    state.run = null
  `),
  each: new Function('kit', 'clock', 'dt', `
    const { breu, state } = kit
    if (!state.begun && clock > 0 && clock < 0.1) { state.begun = true; state.run = state.make() }
  `),
  view: new Function('kit', 'clock', `
    const { breu, ground, state } = kit
    const [ox, oy, oz] = ${JSON.stringify(eye)}
    const x = state.x + ox, z = state.z + oz
    const spot = breu.flyer.spot
    return [[x, ground.height(x, z) + oy, z], ${more.aim ?? '[state.x, state.y + 0.7, state.z]'}, ${more.fov ?? 45}]
  `),
  tell: (kit) => `${kit.breu.act} ${kit.breu.flyer.spot[1].toFixed(1)} fade ${kit.breu.body.fade.toFixed(2)}`
})

const FACES = `
  const { me, body } = breu
  return (function* () {
    for (const mood of state.moods) for (let t = 0; t < 0.95; t += me.dt) {
      const eye = kit.engine.ctx.camera.position
      Object.assign(body.wish, { stand: 1 }, mood, mood.jaw === 0.25 ? { wag: 1 } : null)
      body.look(eye.x, eye.y, eye.z, me.dt, 8)
      me.stand()
      yield
    }
  })()`
const FOLDING = (dx, dz) => `
  const { me, body } = breu
  return (function* () {
    for (let t = 0; t < 0.25; t += me.dt) { Object.assign(body.wish, { stand: 1, perk: 1, pupil: 1 }); me.watch(6); me.stand(); yield }
    const x = state.x + ${dx}, z = state.z + ${dz}
    yield* me.arrive(x, ground.height(x, z) + 1.7, z, 2.7)
    for (let t = 0; t < 1.2; t += me.dt) { Object.assign(body.wish, { stand: 1, sit: 1, perk: 1, pupil: 1, tilt: 0.4, grin: 0.8 }); me.watch(6); me.stand(); yield }
  })()`
const CHARGE = (dx, dz) => `
  const { me, body } = breu
  return (function* () {
    const x = state.x + ${dx}, z = state.z + ${dz}
    const y = ground.height(x, z)
    yield* me.zap((o) => { o[0] = x; o[1] = y; o[2] = z }, () => { Object.assign(body.wish, { stand: 1, crouch: 0.5, spread: 0.5, stars: 1.2, slant: 0.5 }); body.look(x, y, z, me.dt, 6); me.stand() }, { land: () => me.impact(x, y, z, { power: 0 }) })
    for (let t = 0; t < 1.2; t += me.dt) { Object.assign(body.wish, { stand: 1, perk: 1, grin: 1, pupil: 0.8 }); me.stand(); yield }
  })()`

Object.assign(SCENES, {
  retrato: live([20, 330], 2.72, [2.6, 1.9, 6.6], FACES, { n: 5, every: 57, warm: 30, fov: 40 }),
  retratoNoite: live([0, -300], 2.72, [2.6, 1.9, 6.6], FACES, { n: 5, every: 57, warm: 30, fov: 40 }),
  retratoSerra: live([-318, 20], 2.72, [2.6, 1.9, 6.6], FACES, { n: 5, every: 57, warm: 30, fov: 40 }),
  dobra: live([20, 330], 2.5, [6, 3, 17], FOLDING(9, -5), { n: 16, every: 5, warm: 30, fov: 50, aim: '[state.x + 4, state.y + 1.6, state.z - 2]' }),
  dobraNoite: live([0, -300], 2.5, [6, 3, 17], FOLDING(9, -5), { n: 16, every: 5, warm: 30, fov: 50, aim: '[state.x + 4, state.y + 1.6, state.z - 2]' }),
  carga: live([20, 330], 1.9, [3, 2.6, 14], CHARGE(14, 1), { n: 12, every: 6, warm: 30, fov: 52, aim: '[state.x + 5, state.y + 1.6, state.z]' }),
  cargaNoite: live([0, -300], 1.9, [3, 2.6, 14], CHARGE(14, 1), { n: 12, every: 6, warm: 30, fov: 52, aim: '[state.x + 5, state.y + 1.6, state.z]' })
})
