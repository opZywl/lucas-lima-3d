const STEP = 1 / 60
const BERTH = 1.4
const KNOCK = 2.6
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

const laneOf = ({ points, width }, lane, back) => {
  const path = points.map(([x, y, z], i) => {
    const [ax, , az] = points[Math.max(0, i - 1)]
    const [bx, , bz] = points[Math.min(points.length - 1, i + 1)]
    const long = Math.hypot(bx - ax, bz - az) || 1
    const off = lane * (width / 2 - BERTH)
    return { x: x - ((bz - az) / long) * off, y, z: z + ((bx - ax) / long) * off, yaw: Math.atan2(-(bx - ax), -(bz - az)) + (back ? Math.PI : 0) }
  })
  return back ? path.reverse() : path
}

export const ride = ({ physics, vehicle, state, ground }, road, { lane = 0, back = false, pace = 15 } = {}) => {
  const path = laneOf(road, lane, back)
  const place = ({ x, y, z, yaw }) => vehicle.respawn({ x, y: Math.max(y, ground.height(x, z)) + 0.4, z, yaw, speed: 6 })
  const last = path.length - 1
  const recent = []
  const knocks = []
  let [leg, still, quiet, metres] = [1, 0, 0, 0]
  place(path[0])
  for (let i = 0; i < 9000 && leg < last; i++) {
    const { position, velocity, forward } = state
    while (leg < last && Math.hypot(path[leg].x - position.x, path[leg].z - position.z) < 7) leg++
    const goal = path[leg]
    const bend = Math.abs(wrap(path[Math.min(last, leg + 8)].yaw - goal.yaw))
    const wanted = pace * (1 - Math.min(0.55, bend * 0.6))
    const speed = Math.hypot(velocity.x, velocity.z)
    const turn = wrap(Math.atan2(-(goal.x - position.x), -(goal.z - position.z)) - Math.atan2(-forward.x, -forward.z))
    const brake = speed > wanted + 3 ? 0.5 : 0
    vehicle.setInput({ throttle: speed < wanted ? 1 : 0, brake, steer: Math.max(-1, Math.min(1, -turn * 2.2)), handbrake: 0, boost: false })
    physics.update(STEP)
    metres += speed * STEP
    recent.push(speed)
    if (recent.length > 7) recent.shift()
    const lost = brake ? 0 : recent[0] - Math.hypot(velocity.x, velocity.z)
    still = speed < 1.5 ? still + STEP : 0
    if (quiet > 0) {
      quiet -= STEP
      continue
    }
    const stuck = still > 1.2
    if (lost < KNOCK && !stuck) continue
    knocks.push({ x: position.x, y: position.y, z: position.z, lost, stuck })
    quiet = 1.5
    if (!stuck) continue
    leg = Math.min(last - 1, leg + 14)
    place(path[leg])
    recent.length = still = 0
  }
  return { metres, knocks }
}
