;(() => {
  const world = window.__world
  const people = world.people
  const { mind } = people
  const { dynamics } = world.physics
  const { car, ground } = world.engine.ctx
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  const last = new Map()
  const shows = new Map()
  const shapes = new Map()
  const log = { frames: 0, fades: [], hid: 0, seen: 0, blinks: [], jumps: [], spins: [], struck: [], inCar: {}, inThing: {}, pairs: {}, slow: 0, rides: 0, acts: {}, clear: 0, late: 0, missing: 0 }
  const shapeOf = (i) => {
    let made = shapes.get(i)
    if (made) return made
    const body = dynamics.bodies[i]
    const parts = []
    let reach = 0
    for (let k = 0; k < body.numColliders(); k++) {
      const collider = body.collider(k)
      const at = collider.translationWrtParent?.() ?? { x: 0, y: 0, z: 0 }
      const turn = collider.rotationWrtParent?.() ?? { x: 0, y: 0, z: 0, w: 1 }
      const { shape } = collider
      const half = shape.halfExtents ?? { x: shape.radius ?? 0.4, y: shape.halfHeight ?? shape.radius ?? 0.4, z: shape.radius ?? 0.4 }
      parts.push({ at, turn, half })
      reach = Math.max(reach, Math.hypot(at.x, at.y, at.z) + Math.hypot(half.x, half.y, half.z))
    }
    made = { parts, reach }
    shapes.set(i, made)
    return made
  }
  const undo = (x, y, z, q) => {
    const tx = 2 * (-q.y * z + q.z * y)
    const ty = 2 * (-q.z * x + q.x * z)
    const tz = 2 * (-q.x * y + q.y * x)
    return [x + q.w * tx - q.y * tz + q.z * ty, y + q.w * ty - q.z * tx + q.x * tz, z + q.w * tz - q.x * ty + q.y * tx]
  }
  const inside = (i, x, y, z, pad) => {
    const { pose } = dynamics
    const s = i * 7
    const { parts, reach } = shapeOf(i)
    const dx = x - pose[s]
    const dy = y - pose[s + 1]
    const dz = z - pose[s + 2]
    if (dx * dx + dy * dy + dz * dz > (reach + pad) ** 2) return false
    const [lx, ly, lz] = undo(dx, dy, dz, { x: pose[s + 3], y: pose[s + 4], z: pose[s + 5], w: pose[s + 6] })
    return parts.some(({ at, turn, half }) => {
      const [px, py, pz] = undo(lx - at.x, ly - at.y, lz - at.z, turn)
      return Math.abs(px) < half.x + pad && Math.abs(py) < half.y + pad && Math.abs(pz) < half.z + pad
    })
  }
  const before = new Float32Array(dynamics.pose.length)
  before.set(dynamics.pose)
  let time = performance.now()
  const { camera } = world.engine.ctx
  const flat = camera.position.clone()
  const where = (p) => {
    const { actor } = p
    flat.set(actor.x, actor.y + 0.9, actor.z)
    const far = flat.distanceTo(camera.position)
    flat.project(camera)
    const seen = Math.abs(flat.x) < 1 && Math.abs(flat.y) < 1 && flat.z < 1
    return `${seen ? 'IN VIEW' : 'out'} ${far.toFixed(0)}m car ${Math.hypot(actor.x - car.position.x, actor.z - car.position.z).toFixed(1)}m@${(car.speed * 3.6).toFixed(0)} ${p.home?.age} s${p.speed.toFixed(1)}`
  }
  const spot = camera.position.clone()
  const clearTo = ({ x, y, z }) => world.physics.clearance(camera.position, spot.set(x, y + 1.1, z), 'camera') > 0.985
  const count = (box, key) => (box[key] = (box[key] ?? 0) + 1)
  const tick = () => {
    if (window.__probe !== log) return
    requestAnimationFrame(tick)
    const now = performance.now()
    const dt = (now - time) / 1000
    time = now
    if (dt < 0.002) return
    const slow = dt > 0.045
    log.frames++
    log.slow += slow ? 1 : 0
    const { pose, count: total } = dynamics
    const movers = []
    for (let i = 0; i < total; i++) {
      const s = i * 7
      const v = Math.hypot(pose[s] - before[s], pose[s + 1] - before[s + 1], pose[s + 2] - before[s + 2]) / dt
      if (v > 1.5 && v < 80 && !dynamics.off(i)) movers.push([i, v, (pose[s] - before[s]) / dt, (pose[s + 2] - before[s + 2]) / dt])
      before[s] = pose[s]
      before[s + 1] = pose[s + 1]
      before[s + 2] = pose[s + 2]
    }
    for (let n = 0; n < 40; n++) {
      const p = mind.people[(log.at = ((log.at ?? 0) + 1) % mind.people.length)]
      if (p.mode === 'off' || p.range > 45 || !people.sees(p.actor.x, p.actor.y + 0.9, p.actor.z, -0.4)) continue
      if (!clearTo(p.actor)) break
      log.clear++
      log.late += p.hid ? 1 : 0
      log.missing += p.shown ? 0 : 1
      break
    }
    for (const p of mind.people) {
      if (p.mode === 'off') continue
      const { actor } = p
      const within = people.sees(actor.x, actor.y + 0.9, actor.z, -3)
      const was = shows.get(p.id)
      if (was && was.home === p.home && was.shown !== p.shown && within && was.within && !slow && (p.shown ? p.veil : was.veil) > 0.4 && clearTo(actor)) log.blinks.push(`${p.id} ${p.shown ? 'surge' : 'some'} ${where(p)}`)
      if (p.shown && within) {
        log.seen++
        log.hid += p.hid ? 1 : 0
        if (p.fading && !(was && was.fading)) log.fades.push(-Math.round(p.range))
        if (p.veil < 1 && !p.fading && was && !was.shown) log.fades.push(Math.round(p.range))
      }
      shows.set(p.id, { fading: p.fading, shown: p.shown, veil: p.veil, within, home: p.home })
    }
    const seen = mind.people.filter((p) => p.mode !== 'off' && p.shown)
    for (const p of seen) {
      const { actor } = p
      const was = last.get(p.id)
      const tag = `${p.mode}:${p.home?.pose}`
      if (was && was.home === p.home && was.frame === log.frames - 1 && !slow) {
        const far = Math.hypot(actor.x - was.x, actor.z - was.z)
        const pace = far / dt
        if (p.mode !== was.mode) count(log.acts, p.mode)
        if (p.mode === 'ride' && pace > 9) log.rides++
        else if (pace > (p.mode === 'fly' ? 40 : p.mode === 'leap' ? 26 : 9) && far > 0.12) log.jumps.push(`${p.id} ${was.mode}>${tag} ${far.toFixed(2)}m ${where(p)}`)
        const rise = Math.abs(actor.y - was.y)
        if (rise > 0.25 && rise / dt > 14 && p.mode !== 'ride') log.jumps.push(`${p.id} ${was.mode}>${tag} y ${(actor.y - was.y).toFixed(2)}m ${where(p)}`)
        const spin = Math.abs(wrap(actor.yaw - was.yaw))
        if (spin / dt > 16 && spin > 0.3 && p.mode !== 'ride') log.spins.push(`${p.id} ${was.mode}>${tag} ${spin.toFixed(2)} ${where(p)}`)
      }
      last.set(p.id, { frame: log.frames, x: actor.x, y: actor.y, z: actor.z, yaw: actor.yaw, mode: p.mode, home: p.home })
      const rx = actor.x - car.position.x
      const rz = actor.z - car.position.z
      const size = Math.hypot(car.forward.x, car.forward.z) || 1
      const along = (rx * car.forward.x + rz * car.forward.z) / size
      const side = (rx * -car.forward.z + rz * car.forward.x) / size
      if (Math.abs(along) < 2 && Math.abs(side) < 0.85 && actor.y + 1.2 > car.position.y - 0.4 && actor.y < car.position.y + 1.1) count(log.inCar, tag)
      for (const [i, v, vx, vz] of movers) {
        const hit = [0.35, 0.8, 1.3].some((high) => inside(i, actor.x, actor.y + high, actor.z, 0.2))
        if (!hit) continue
        const key = `${p.id}/${i}`
        const old = log.struck.find((item) => item.key === key && now - item.at < 1500)
        if (old) {
          old.frames++
          old.mode = p.mode
          continue
        }
        const entry = { key, at: now, body: dynamics.ids[i], mass: Math.round(dynamics.masses[i]), v: +v.toFixed(1), was: tag, mode: p.mode, act: actor.act, frames: 1 }
        log.struck.push(entry)
        setTimeout(() => (entry.then = p.mode === 'react' || p.mode === 'fly' || p.mode === 'leap' ? p.mode : actor.act === entry.act ? 'nothing' : p.mode), 500)
      }
      if (log.frames % 10 === p.id % 10) {
        for (let i = 0; i < total; i++) if (!dynamics.off(i) && [0.35, 0.9].some((high) => inside(i, actor.x, actor.y + high, actor.z, -0.02))) count(log.inThing, `${tag} ${dynamics.ids[i].replace(/[0-9_/-]+/g, ' ').trim()}`)
        for (const q of seen) {
          if (q.id <= p.id || Math.abs(q.actor.y - actor.y) > 0.6) continue
          const gap = Math.hypot(q.actor.x - actor.x, q.actor.z - actor.z)
          if (gap < 0.3) count(log.pairs, `${tag} + ${q.mode}:${q.home?.pose}`)
        }
      }
    }
  }
  window.__probe = log
  window.__report = () => {
    const { struck } = log
    const said = {}
    for (const { body, then, was } of struck) count(said, `${body.replace(/[0-9_/-]+/g, ' ').trim()} -> ${then ?? '?'} (${was.split(':')[0]})`)
    return JSON.stringify({ frames: log.frames, slow: log.slow, fades: log.fades.length, near: log.fades.filter((far) => Math.abs(far) < 32).join(' '), hidden: +(log.hid / Math.max(1, log.seen)).toFixed(2), clear: log.clear, late: log.late, missing: log.missing, blinks: log.blinks.length, blink: log.blinks.slice(0, 14), acts: log.acts, rides: log.rides, strays: mind.clutter?.strays, jumps: log.jumps.length, jump: log.jumps.filter((line) => line.includes('IN VIEW') && Number(line.match(/ (\d+)m car/)?.[1] ?? 99) < 26).slice(0, 26), spins: log.spins.length, spin: log.spins.slice(0, 8), struck: said, first: struck.slice(0, 8).map(({ body, mass, v, was, then, frames }) => `${body} ${mass}kg ${v}m/s ${was}>${then} ${frames}f`), inCar: log.inCar, inThing: log.inThing, pairs: log.pairs })
  }
  tick()
})()
