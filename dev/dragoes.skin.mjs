import { BROW, CHEEKS, EYE, FRECKLE, FUSE, LINES, LOOK, MOUTH, NIGHT, PIXEL, RIM, SCALE, STARS, TAIL } from '../src/wings/draw/signs.ts'

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t
const hash = (x, y) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return v - Math.floor(v)
}
const curve = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const hex = (text) => [1, 3, 5].map((i) => curve(parseInt(text.slice(i, i + 2), 16) / 255))
const DEEP = hex('#0b0a35')
const FAR = hex('#251a7c')
const CLOUD = hex('#4a2bb8')
const LINE = hex('#86b4ff')
const STAR = hex('#e6f1ff')
const COLD = hex('#5a48ff')
const GLOSS = hex('#6d86ff')
const WARM = hex('#86b8ff')
const DIM = hex('#1b1d52')
const LIT = hex('#4fd2ff')
const CORE = hex('#e4fbff')
const IRIS = [hex('#0f5fe0'), hex('#27b4ff'), hex('#a8f1ff')]
const PUPIL = hex('#060614')
const WHITE_OF = hex('#0c0e40')

function night(x, y, z, S, grain, out) {
  const glimmer = S[NIGHT + 1]
  const time = S[NIGHT + 2]
  const u = Math.abs(x)
  const v = z + y * 0.6
  const far = smooth(-1.8, 2.4, v)
  const cloud = smooth(0.15, 0.95, Math.sin(u * 0.8 + Math.sin(v * 1.2) * 1.1) * Math.cos(v * 0.9 - u * 0.4)) * 0.35
  for (let k = 0; k < 3; k++) out[k] = mix(mix(DEEP[k], FAR[k], far), CLOUD[k], cloud)
  let shine = 0
  for (const [size, from, big] of [[0.3, 0.42, 0.034], [0.95, 0.5, 0.085]]) {
    const cx = Math.floor(u / size)
    const cy = Math.floor(v / size)
    const h = hash(cx + 3.1, cy + 7.7)
    if (h < from) continue
    const dx = Math.abs(u / size - cx - 0.3 - hash(cx, cy) * 0.4) * size
    const dy = Math.abs(v / size - cy - 0.3 - hash(cy, cx + 5) * 0.4) * size
    const r = big * (0.55 + h * 0.6)
    const d = size > 0.5 ? (Math.sqrt(dx) + Math.sqrt(dy)) ** 2 * 0.62 : Math.hypot(dx, dy)
    shine = Math.max(shine, smooth(r + grain, Math.max(0, r - grain), d) * (0.55 + 0.45 * Math.sin(time * (1.5 + h * 3) + h * 40)))
  }
  let line = 9
  for (const [a, b] of LINES) {
    const [ax, ay] = STARS[a]
    const [bx, by] = STARS[b]
    const wx = bx - ax
    const wy = by - ay
    const t = Math.min(0.88, Math.max(0.12, ((u - ax) * wx + (z - ay) * wy) / (wx * wx + wy * wy)))
    line = Math.min(line, Math.hypot(u - ax - wx * t, z - ay - wy * t))
  }
  let node = 9
  for (const [a, b] of STARS) node = Math.min(node, (Math.sqrt(Math.abs(u - a)) + Math.sqrt(Math.abs(z - b))) ** 2 * 0.6)
  const thin = Math.max(0.016, grain * 0.7)
  const drawn = smooth(thin + grain, thin, line) * (0.016 / thin) * 0.55
  const lit = smooth(0.115 + grain, 0.1, node)
  for (let k = 0; k < 3; k++) out[k] += (STAR[k] * Math.max(shine * 0.9, lit) + LINE[k] * drawn) * glimmer
}

const tmp = [0, 0, 0]
const mouth = (z) => {
  for (let i = 0; i < MOUTH.length - 1; i++) if (z < MOUTH[i + 1][0]) return mix(MOUTH[i][1], MOUTH[i + 1][1], (z - MOUTH[i][0]) / (MOUTH[i + 1][0] - MOUTH[i][0]))
  return 0.95
}

export function ownSkin(kind, b, n, v, open, S, mood, eye, w, out) {
  const [nx, ny, nz] = n
  const x = b[0] * SCALE
  const y = b[1] * SCALE
  const z = b[2] * SCALE
  const facing = Math.max(0, nx * v[0] + ny * v[1] + nz * v[2])
  const edge = 1 - facing
  const sunny = nx * mood.sun[0] + ny * mood.sun[1] + nz * mood.sun[2]
  const grain = w * PIXEL
  if (kind === 7) {
    const side = x > 0 ? 1 : -1
    const S0 = EYE + (x > 0 ? 0 : 4)
    const qx = (x * side - eye[0] * SCALE) / (eye[6] * SCALE)
    const qy = (y - eye[1] * SCALE) / (eye[6] * SCALE)
    const qz = (z - eye[2] * SCALE) / (eye[6] * SCALE)
    const o = eye.slice(3, 6)
    const l = Math.hypot(o[2], o[0])
    const lat = [o[2] / l, 0, -o[0] / l]
    const up = [o[1] * lat[2] - o[2] * lat[1], o[2] * lat[0] - o[0] * lat[2], o[0] * lat[1] - o[1] * lat[0]]
    const p = qx * lat[0] + qy * lat[1] + qz * lat[2]
    const q = qx * up[0] + qy * up[1] + qz * up[2]
    const gx = S[S0]
    const gy = S[S0 + 1]
    const a = p - gx
    const c = q - gy
    const ia = p - gx * 0.7
    const ib = q - gy * 0.7
    const r = Math.hypot(ia, ib)
    const e = mix(1.05, 2, smooth(0.15, 0.4, S[S0 + 2]))
    const inside = (Math.abs(a) / S[S0 + 2]) ** e + (Math.abs(c) / S[S0 + 3]) ** 2
    const rays = 1 + 0.1 * Math.sin(Math.atan2(ib, ia) * 16) * smooth(0.2, 0.5, r)
    const t = smooth(0.7, 0.2, r)
    const low = smooth(0.25, -0.55, ib)
    for (let k = 0; k < 3; k++) {
      let value = mix(IRIS[0][k], IRIS[1][k], Math.min(1, t * 1.6) * rays)
      value = mix(value, IRIS[2][k], low * 0.6)
      value = mix(value, IRIS[2][k], smooth(1.5, 1.0, inside) * smooth(0.9, 1.05, inside) * 0.8)
      value = mix(value, IRIS[2][k], smooth(0.6, 0.66, r) * 0.9)
      value = mix(value, WHITE_OF[k], smooth(0.71, 0.75, r))
      value = mix(value, PUPIL[k], smooth(1.06, 0.94, inside))
      const high = smooth(0.24, 0.2, Math.hypot(p * side + 0.24, q - 0.34)) + smooth(0.12, 0.09, Math.hypot(p * side - 0.3, q + 0.3)) * 0.7
      value = mix(value, 1, Math.min(1, high))
      out[k] = value * S[LOOK]
    }
    return
  }
  if (kind === 8) {
    const along = y > 1.9 && Math.abs(x) > 0.2 ? -0.08 : (z - BROW) / (TAIL - BROW)
    const front = S[FUSE]
    const lit = Math.max(S[FUSE + 2], smooth(front - 0.02, front + 0.03, along) * S[FUSE + 3])
    const head = Math.exp(-(((along - front) / S[FUSE + 1]) ** 2)) * S[FUSE + 3]
    const soft = 0.6 + 0.4 * edge
    for (let k = 0; k < 3; k++) out[k] = DIM[k] * soft + LIT[k] * lit * 1.1 + CORE[k] * Math.max(0, head + lit * 0.3) * 0.9
    return
  }
  const hx = mood.sun[0] + v[0]
  const hy = mood.sun[1] + v[1]
  const hz = mood.sun[2] + v[2]
  const shine = Math.max(0, (nx * hx + ny * hy + nz * hz) / Math.hypot(hx, hy, hz))
  const side = 0.3 + 0.7 * smooth(-0.35, 0.55, sunny)
  const wing = kind === 9 || kind === 2
  const hem = wing ? Math.max(smooth(0.05, 0.01, open) * smooth(0.45, 0.8, edge) * smooth(1.4, 3, Math.abs(x)) * 0.8, smooth(0.955 - grain * 0.3, 0.985, open)) : 0
  const rim = kind === 3 ? Math.max(smooth(0.5, 0.86, edge) * 0.2, smooth(0.86, 1, open) * 0.5) : wing ? Math.max(hem * 0.75, smooth(0.6, 0.98, edge) * 0.14) : smooth(0.5, 0.86, edge) * (kind === 1 ? smooth(0.12, 0.62, open) : 1)
  const glass = kind === 10
  const gleam = (glass ? smooth(0.9, 0.95, shine) * 0.8 : smooth(0.8, 0.97, shine) * 0.075 * (wing ? 0.45 : 0.4 + 0.6 * open)) * S[RIM + 3]
  const sky = smooth(0.1, 1, ny) * 0.013 * S[RIM + 3]
  const base = kind === 3 ? 1.25 : glass ? 2 : 1
  for (let k = 0; k < 3; k++) {
    tmp[k] = [0.0042, 0.0038, 0.0105][k] * base + mix(COLD[k], WARM[k], side) * rim * side * 0.62 * S[LOOK + 2] + (glass ? WARM[k] : GLOSS[k]) * gleam + mood.high[k] * sky
  }
  if (kind === 1 || kind === 9) {
    let spot = 0
    const u = Math.abs(x)
    if (z < -2.7) {
      if (y < 1.9) for (const [sy, sz, r] of CHEEKS) spot = Math.max(spot, smooth(r + grain, Math.max(0, r - grain), Math.hypot(y - sy, z - sz)) * smooth(0.5, 0.6, u) * 1.5)
      const lip = y - mouth(z)
      spot += smooth(0.04, 0.012, Math.abs(lip)) * smooth(-3.42, -3.56, z) * 0.5
    } else if (y > -0.75 && y < 1.2) {
      const zone = wing ? smooth(0.3, 0.9, open) * 0.8 : smooth(-0.7, -0.1, y) * smooth(5.4, 4.2, z)
      const at = [u / FRECKLE, y / FRECKLE, z / FRECKLE]
      const cell = at.map(Math.floor)
      const [cx, cy, cz] = cell
      const h = hash(cx + cz * 3.7, cy + cz * 1.9)
      const near = [hash(cy + 9, cz), hash(cz + 5, cx), hash(cx + 3, cy)]
      const away = Math.hypot(...at.map((v, i) => (v - cell[i] - 0.25 - near[i] * 0.5) * FRECKLE))
      const r = h * h * 0.03 + 0.012
      spot = smooth(r + grain, Math.max(0, r - grain), away) * zone
    }
    spot *= 0.2 + 0.5 * S[NIGHT + 3]
    for (let k = 0; k < 3; k++) tmp[k] += LINE[k] * spot
  }
  const whole = kind === 2 ? 1 : S[NIGHT]
  if (whole > 0) {
    night(x, y, z, S, grain, out)
    for (let k = 0; k < 3; k++) out[k] = mix(tmp[k], out[k] * (0.72 + 0.28 * smooth(-0.6, 0.6, sunny)) + mix(COLD[k], WARM[k], side) * rim * 0.4, whole)
  } else for (let k = 0; k < 3; k++) out[k] = tmp[k]
}
