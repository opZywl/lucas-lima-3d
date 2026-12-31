import './dragoes.hook.mjs'
globalThis.self ??= globalThis
const { drapeOf, seatOn } = await import('../src/skies/carpets/cloth.ts')
const { sizeOf, weave } = await import('../src/skies/carpets/loom.ts')

const out = { y: 0, pitch: 0, roll: 0 }
const bend = (s, from, long, angle) => {
  const past = Math.max(0, s - from)
  const raw = angle / long
  const k = Math.max(Math.abs(raw), 0.02) * (raw < 0 ? -1 : 1)
  return [Math.min(s, from) + Math.sin(k * past) / k, (1 - Math.cos(k * past)) / k]
}
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const drapeAt = (drape, x, z) => {
  const { half, curl, hang } = drape
  const ax = Math.abs(x)
  const az = Math.abs(z)
  const [px, up] = bend(ax, half.z, half.x - half.z, x < 0 ? curl.x : curl.y)
  const [pz, rise] = bend(az, half.w, half.y - half.w, z < 0 ? curl.z : curl.w)
  const c = smooth(0.3, 1, ax / half.x) * smooth(0.45, 1, az / half.y)
  return [px * (x < 0 ? -1 : 1), up + rise + hang.w * c * c + seatOn(drape, x, z, out).y, pz * (z < 0 ? -1 : 1)]
}
const sub = (a, b) => a.map((v, i) => v - b[i])
const unit = (a) => {
  const l = Math.hypot(...a) || 1
  return a.map((v) => v / l)
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const sum = (...rows) => rows[0].map((_, i) => rows.reduce((s, r) => s + r[i], 0))
const by = (a, k) => a.map((v) => v * k)
const spun = ([qx, qy, qz, qw], v) => {
  const t = by(cross([qx, qy, qz], v), 2)
  return sum(v, by(t, qw), cross([qx, qy, qz], t))
}

export function hung(geometry, drape) {
  const { position, normal, tie } = geometry.attributes
  const p = new Float32Array(position.count * 3)
  const n = new Float32Array(position.count * 3)
  const { hang } = drape
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    const turn = [normal.getX(i), normal.getY(i), normal.getZ(i)]
    const t = [tie.getX(i), tie.getY(i), tie.getZ(i), tie.getW(i)]
    const at = drapeAt(drape, x, z)
    const across = unit(sub(drapeAt(drape, x + 0.04, z), at))
    const along = unit(sub(drapeAt(drape, x, z + 0.04), at))
    const up = unit(cross(along, across))
    const ahead = t[3] < 1.5
    const pitch = ahead ? hang.x : hang.y
    const way = unit([(x < 0 ? -1 : 1) * hang.z, Math.sin(pitch), (ahead ? -1 : 1) * Math.cos(pitch)])
    const u = unit([way[2], 0, -way[0]])
    const v = cross(u, way)
    p.set(sum(at, by(up, y), by(u, t[0]), by(way, t[1]), by(v, t[2])), i * 3)
    n.set(unit(t[3] > 0.5 ? sum(by(u, turn[0]), by(way, turn[1]), by(v, turn[2])) : sum(by(across, turn[0]), by(up, turn[1]), by(along, turn[2]))), i * 3)
  }
  return { p, n }
}

export function paintRug(canvas, geometry, drape, place = [0, 0, 0], spin = [0, 0, 0, 1], grown = 1) {
  const { p, n } = hung(geometry, drape)
  const { color } = geometry.attributes
  const index = geometry.index.array
  const a = new Float32Array(9)
  const b = new Float32Array(9)
  const ao = new Float32Array(3).fill(1)
  for (let i = 0; i < index.length; i += 3) {
    let glow = 0
    const tone = [0, 0, 0]
    for (let c = 0; c < 3; c++) {
      const v = index[i + c]
      a.set(sum(by(spun(spin, [...p.subarray(v * 3, v * 3 + 3)]), grown), place), c * 3)
      b.set(spun(spin, [...n.subarray(v * 3, v * 3 + 3)]), c * 3)
      glow += color.getW(v) / 3
      for (let k = 0; k < 3; k++) tone[k] += color.getComponent(v, k) / 3
    }
    canvas.triangle(a, b, tone, ao, glow, 1)
  }
  return index.length / 3
}
export { drapeOf, seatOn, sizeOf, weave }
