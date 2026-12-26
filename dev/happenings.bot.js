export function bot(world) {
  const { vehicle, happenings } = world
  const raw = vehicle.setInput.bind(vehicle)
  const state = { clock: 0, target: null, pace: 15, on: true, stuck: 0, back: 0, last: 0, news: [], ms: [], calls: 0, tri: 0 }
  world.engine.ctx.events.on('happening', (news) => state.news.push(`${news.state} ${news.id} ${Math.round(performance.now() / 100) / 10}`))
  const step = happenings.update.bind(happenings)
  happenings.update = (frame) => {
    const from = performance.now()
    step(frame)
    state.clock += frame.dt
    state.ms.push(performance.now() - from)
    if (state.ms.length > 600) state.ms.shift()
  }
  vehicle.setInput = (input) => {
    const aim = state.on ? state.target?.() : null
    if (!aim) return raw(input)
    const { position, forward, speed } = world.engine.ctx.car
    const dx = aim.x - position.x
    const dz = aim.z - position.z
    const away = Math.hypot(dx, dz)
    const now = performance.now() / 1000
    const dt = Math.min(0.1, now - state.last)
    state.last = now
    state.stuck = speed < 1.2 ? state.stuck + dt : 0
    if (state.stuck > 1.1) [state.stuck, state.back] = [0, 1.3]
    if (state.back > 0) {
      state.back -= dt
      return raw({ steer: 0.8, throttle: 0, brake: 1, handbrake: 0, boost: false })
    }
    const turn = Math.atan2(forward.x * dz - forward.z * dx, forward.x * dx + forward.z * dz)
    const wanted = Math.min(state.pace, 7 + away * 1.6) * (Math.abs(turn) > 0.9 ? 0.5 : 1)
    raw({ steer: Math.max(-1, Math.min(1, turn * 1.9)), throttle: speed < wanted ? Math.min(1, (wanted - speed) * 0.4 + 0.25) : 0, brake: speed > wanted + 4 ? 0.5 : 0, handbrake: 0, boost: !!state.boost && Math.abs(turn) < 0.35 && away > 9 })
  }
  state.near = (list) => {
    const { position } = world.engine.ctx.car
    let best = null
    let gap = Infinity
    for (const item of list) {
      const away = Math.hypot(item.x - position.x, item.z - position.z)
      if (away < gap) [best, gap] = [item, away]
    }
    return best
  }
  state.play = (id, pace = 16) => {
    happenings.director.left = 9999
    happenings.stop()
    state.pace = pace
    state.target = () => {
      const { play } = happenings
      if (!play || happenings.phase !== 'run') return null
      return state.near(play.peek())
    }
    clearInterval(state.wait)
    state.wait = setInterval(() => {
      if (happenings.phase !== 'idle') return
      if (happenings.start(id)) clearInterval(state.wait)
    }, 100)
    return id
  }
  state.wait2 = (seconds, limit = 40) =>
    new Promise((done) => {
      const from = state.clock
      const began = performance.now()
      const look = () => (state.clock - from >= seconds || performance.now() - began > limit * 1000 ? done(+(state.clock - from).toFixed(2)) : setTimeout(look, 15))
      look()
    })
  state.until = (phase, limit = 40) =>
    new Promise((done) => {
      const began = performance.now()
      const look = () => (happenings.phase === phase || performance.now() - began > limit * 1000 ? done(`${happenings.phase} ${happenings.active}`) : setTimeout(look, 15))
      look()
    })
  state.report = () => {
    const sorted = [...state.ms].sort((a, b) => a - b)
    const { render } = world.engine.ctx.renderer.info
    return { phase: happenings.phase, active: happenings.active, done: happenings.play?.done, goal: happenings.play?.goal, left: Math.round(happenings.play?.left ?? 0), news: state.news.slice(-6), ms50: +(sorted[sorted.length >> 1] ?? 0).toFixed(3), ms99: +(sorted[Math.floor(sorted.length * 0.99)] ?? 0).toFixed(3), calls: render.drawCalls, tri: Math.round(render.triangles / 1000), bits: happenings.kit.bits.live }
  }
  window.__bot = state
  return state
}
