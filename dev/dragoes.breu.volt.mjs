const start = async (kit) => {
  const { breu, ground, car, state, engine, realm } = kit
  const { Volt } = await import('/src/wings/beasts/breu/volt.ts')
  const volt = (window.__volt ??= new Volt())
  if (!window.__volting) {
    window.__volting = true
    const group = new (realm.stage.root.constructor)()
    group.add(volt.strokes.mesh)
    volt.strokes.mesh.visible = true
    volt.strokes.line(0, -50, 0, 1, -50, 0, 1, 1)
    await engine.enter(group)
  }
  const one = breu.body
  const { x, z } = car.position
  state.x = x + (state.ox ?? 0)
  state.z = z - 12
  breu.update = () => {}
  breu.show = () => {
    one.show(realm.stage)
    state.after?.()
  }
  one.fade = 0
  one.flyer.place(state.x, ground.height(state.x, state.z) + 1.7, state.z, state.yaw)
  one.settle(1)
  one.plant((a, b) => ground.height(a, b))
  state.fired = false
}

const film = (at, yaw, target, camera, more = {}) => ({
  warm: 50,
  n: 12,
  every: 5,
  at,
  ...more,
  start: new Function('kit', `return (async () => { kit.state.yaw = ${yaw}; await (${start})(kit) })()`),
  each: new Function('kit', 'clock', 'dt', `
    const { breu, ground, engine, state, realm } = kit
    const volt = window.__volt
    if (clock < (state.was ?? 0) && !state.keep) state.fired = false
    state.was = clock
    const one = breu.body
    const eye = engine.ctx.camera.position
    volt.eye.x = eye.x; volt.eye.y = eye.y; volt.eye.z = eye.z
    const goal = [state.x + ${target[0]}, ${target[1]}, state.z + ${target[2]}]
    const charge = Math.min(1, clock / 0.7)
    const shot = state.cold ? -1 : clock - 0.8
    one.easy()
    Object.assign(one.wish, { stand: 1, power: 0, crouch: shot > 0 ? -0.2 : 0.7 * charge, fork: 1, perk: 0.7, hunt: 0.6, slant: 0.4, jaw: shot > 0 ? 0.8 : 0.1, snarl: 0.6, spread: 0.35 * charge, glow: charge })
    one.charge = shot > 0 ? 0 : charge
    one.bolt = shot > 0 ? Math.exp(-shot * 4) : 0
    one.dark = engine.ctx.climate.night
    one.look(goal[0], goal[1], goal[2], dt)
    one.walk(dt, (a, b) => ground.height(a, b))
    one.update(dt)
    volt.update(dt)
    const { stage } = realm
    const names = one.constructor && window.__names
    state.after = () => {
      volt.strokes.begin()
      const r = [0,0,0], l = [0,0,0], n = [0,0,0]
      const id = (name) => window.__bones.indexOf(name)
      stage.spot(id('tipR'), r); stage.spot(id('tipL'), l); stage.spot(id('nose'), n)
      if (shot <= 0 && charge > 0.15) {
        const w = 0.05 + 0.09 * charge
        volt.jag(r[0], r[1], r[2], l[0], l[1], l[2], volt.beat * 3.3, w, w, 0.24, 6)
      }
      if (shot > 0 && !state.fired) {
        state.fired = true
        const node = [0,0,0]
        volt.bolt((o) => { o[0] = (r[0]+l[0])/2; o[1] = (r[1]+l[1])/2 + 0.3; o[2] = (r[2]+l[2])/2 }, (o) => { o[0] = goal[0]; o[1] = goal[1]; o[2] = goal[2] }, { land: () => {
          volt.ring(goal[0], goal[1], goal[2], 9, 0.6)
          volt.shower(goal[0], goal[1] + 0.3, goal[2], 18, 13, 0.16, 1.3)
        } })
      }
      volt.draw()
      volt.strokes.commit()
    }
  `),
  view: new Function('kit', `
    const { ground, state } = kit
    const [ox, oy, oz, tx, ty, tz, fov] = ${JSON.stringify(camera)}
    const g = ground.height(state.x, state.z)
    return [[state.x + ox, g + oy, state.z + oz], [state.x + tx, g + ty, state.z + tz], fov ?? 50]
  `),
  tell: (kit) => `strokes ${window.__volt.strokes.count}`
})

export const SCENES = {
  raio: film([20, 330, 0], 2.2, [-34, 0.2, 30], [18, 7, 26, -6, 3, 6, 60]),
  noite: film([0, -300, 0], 2.2, [-30, 36, 18], [16, 6, 24, -6, 3, 4, 60]),
  perto: film([20, 330, 0], 1.2, [-30, 4, 2], [-6, 3.2, 13, -5, 2.4, 0, 55], { warm: 48, flow: true, first: true, n: 6, every: 3 }),
  carga: film([20, 330, 0], 1.2, [-30, 4, 2], [-5, 2.6, 9, -0.6, 1.8, 0, 50], { warm: 14, flow: true, first: true, n: 6, every: 7 })
}
