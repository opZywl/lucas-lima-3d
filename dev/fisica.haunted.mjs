export const GAP = 0.55

const HEIGHTS = [0.45, 1, 1.6]
const TURNS = 16
const SIDES = [-0.7, 0, 0.7]
const AFLOAT = -0.3
const KERB = 0.25
const DOWN = { x: 0, y: -1, z: 0 }

export const spanOf = (R, collider) => {
  const type = collider.shapeType()
  const at = collider.translation()
  const turn = collider.rotation()
  const spin = (x, y, z) => {
    const tx = 2 * (turn.y * z - turn.z * y), ty = 2 * (turn.z * x - turn.x * z), tz = 2 * (turn.x * y - turn.y * x)
    return [at.x + x + turn.w * tx + turn.y * tz - turn.z * ty, at.y + y + turn.w * ty + turn.z * tx - turn.x * tz, at.z + z + turn.w * tz + turn.x * ty - turn.y * tx]
  }
  const points = []
  if (type === R.ShapeType.ConvexPolyhedron) {
    const own = collider.vertices()
    for (let i = 0; i < own.length; i += 3) points.push(spin(own[i], own[i + 1], own[i + 2]))
  } else {
    const round = type === R.ShapeType.Ball
    const h = type === R.ShapeType.Cuboid ? collider.halfExtents() : { x: collider.radius(), y: round ? collider.radius() : collider.halfHeight(), z: collider.radius() }
    for (const x of [-h.x, h.x]) for (const y of [-h.y, h.y]) for (const z of [-h.z, h.z]) points.push(spin(x, y, z))
  }
  return [0, 1, 2].map((k) => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))])
}

export const roofOf = (witness, [xs, ys, zs]) => {
  let near = 0
  for (let k = 0; k < 6; k++) for (let i = 0; i < 6; i++) if (witness.nearest(xs[0] + ((i + 0.5) / 6) * (xs[1] - xs[0]), ys[1], zs[0] + ((k + 0.5) / 6) * (zs[1] - zs[0]), -Infinity, 0.3) < 0.35) near++
  return near / 36
}

export const haunt = ({ physics: { R, world, ground }, witness, collider, span: [xs, ys, zs], adrift = false, gap: allowed = GAP }) => {
  const mx = (xs[0] + xs[1]) / 2
  const mz = (zs[0] + zs[1]) / 2
  const wide = Math.hypot(xs[1] - xs[0], zs[1] - zs[0]) / 2
  let all = 0, ghosts = 0, worst = 0, where = null
  for (let t = 0; t < TURNS; t++) {
    const a = (t / TURNS) * Math.PI * 2
    const dx = -Math.sin(a), dz = -Math.cos(a)
    for (const side of SIDES) {
      const x = mx - dx * (wide + 2.5) - dz * side * wide
      const z = mz - dz * (wide + 2.5) + dx * side * wide
      const land = ground.height(x, z)
      const floors = [Math.max(land, AFLOAT)]
      const deck = adrift ? null : world.castRay(new R.Ray({ x, y: ys[1] + 2.5, z }, DOWN), ys[1] - ys[0] + 6, true, undefined, undefined, collider)
      if (deck && ys[1] + 2.5 - deck.timeOfImpact > floors[0] + 1) floors.push(ys[1] + 2.5 - deck.timeOfImpact)
      for (const floor of floors) {
        let gap = Infinity
        let spot = null
        for (const high of HEIGHTS) {
          const y = floor + high
          if (y < ys[0] || y > ys[1]) continue
          const hit = world.castRay(new R.Ray({ x, y, z }, { x: dx, y: 0, z: dz }), wide * 2 + 5, true)
          if (!hit || hit.collider.handle !== collider.handle || hit.timeOfImpact < 0.05) continue
          const px = x + dx * hit.timeOfImpact
          const pz = z + dz * hit.timeOfImpact
          const there = ground.height(px, pz)
          if (y < there + 0.2) continue
          const above = Math.max(floor, there) + (land < AFLOAT ? -0.6 : KERB)
          const d = Math.min(witness.nearest(px, y, pz, above, allowed * 0.6), witness.nearest(px, floor + 0.2, pz, above, allowed * 0.6))
          if (d < gap) {
            gap = d
            spot = [px, y, pz]
          }
        }
        if (!spot) continue
        all++
        if (gap <= allowed) continue
        ghosts++
        if (gap > worst) {
          worst = gap
          where = spot
        }
      }
    }
  }
  return { all, ghosts, worst, where }
}
