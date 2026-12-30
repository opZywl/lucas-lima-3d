import { EYE, FUSE, LOOK, NIGHT, PIXEL, RIM, SCALE, VEINS, WRIST, almond } from '../src/wings/draw/signs.ts'

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t
const curve = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const hex = (text) => [1, 3, 5].map((i) => curve(parseInt(text.slice(i, i + 2), 16) / 255))
export const TINTS = {
  gelo: [hex('#0a4fd8'), hex('#6fdcff'), hex('#f4fdff')],
  brasa: [hex('#a81206'), hex('#ff6a14'), hex('#fff0b8')],
  violeta: [hex('#4a10d8'), hex('#b25cff'), hex('#fbeaff')]
}
const SOOT = [0.0042, 0.004, 0.0058]
const COAL = [0.0155, 0.0165, 0.0225]
const COLD = hex('#8fb2e8')
const HAZE = hex('#5a6fc0')
const SMOKE = hex('#110c18')
const WINE = hex('#3d1434')
const EMBER = hex('#8f2f5c')
const LIT = hex('#8fd8ff')
const CORE = hex('#f0fbff')
const tint = () => TINTS[globalThis.TINT ?? 'gelo']

const ELBOW = [4.65, -0.45]
const BONE = hex('#b4ada0')
const ROOT = hex('#2b1a2c')
const GUM = hex('#220b22')
const IVORY = hex('#d9d6cc')
const SKULL = -8
const pebble = (x, y, z, f, w) => {
  const fade = smooth(0.42, 0.14, w * PIXEL * f)
  if (fade <= 0) return 1
  const a = Math.cos(x * f)
  const b = Math.cos(y * f)
  const c = Math.cos(z * f * 0.72)
  return 1 - fade * 0.34 * smooth(0.4, 0.05, Math.abs(a * b + b * c + c * a + 0.12))
}
const veined = (x, z, hub, grain) => {
  const dx = x - hub[0]
  const dz = z - hub[1]
  const r = Math.hypot(dx, dz)
  const turn = Math.atan2(dz, dx) + Math.sin(r * 0.8 + dx * 0.4) * 0.05
  const line = (k, wide, more) => smooth(wide + grain, wide * 0.25, (Math.abs(Math.sin(turn * k + more)) * r) / k)
  return Math.max(line(5.5, 0.075, 0.6) * smooth(9.5, 3, r), line(13, 0.045, r * 0.24) * 0.6 * smooth(1.2, 3, r) * smooth(11, 6, r)) * smooth(0.5, 1.4, r)
}
const near = (x, z) => {
  let best = 9
  for (const line of VEINS) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i]
    const [bx, bz] = line[i + 1]
    const wx = bx - ax
    const wz = bz - az
    const t = Math.min(1, Math.max(0, ((x - ax) * wx + (z - az) * wz) / (wx * wx + wz * wz)))
    best = Math.min(best, Math.hypot(x - ax - wx * t, z - az - wz * t))
  }
  return best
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
    const q = [(x * side - eye[0] * SCALE) / (eye[6] * SCALE), (y - eye[1] * SCALE) / (eye[6] * SCALE), (z - eye[2] * SCALE) / (eye[6] * SCALE)]
    const o = eye.slice(3, 6)
    const l = Math.hypot(o[2], o[0])
    const lat = [o[2] / l, 0, -o[0] / l]
    const a = q[0] * lat[0] + q[2] * lat[2]
    const c = q[1]
    const slit = Math.abs(a - S[S0]) / 0.075 + (Math.abs(c - S[S0 + 1]) / 0.3) ** 2
    const [deep, hue, hot] = tint()
    const long = Math.abs(a) / 0.74
    const glow = S[LOOK]
    const core = smooth(1.05, 0.1, long)
    const remote = Math.min(1, S[RIM + 1] * 3)
    const pupil = smooth(1.15, 0.8, slit) * smooth(2.2, 1.3, glow) * (1 - remote)
    const brim = smooth(2.6, 1.1, slit)
    for (let k = 0; k < 3; k++) out[k] = mix(mix(mix(deep[k], hue[k], smooth(0, 0.55, core)), hot[k], Math.max(smooth(0.35, 1, core) * 0.8, brim, remote * 0.8)) * (0.85 + 0.35 * core), 0.003, pupil) * glow * 1.15
    return
  }
  const hx = mood.sun[0] + v[0]
  const hy = mood.sun[1] + v[1]
  const hz = mood.sun[2] + v[2]
  const cover = mood.shade ?? 1
  const shine = Math.max(0, (nx * hx + ny * hy + nz * hz) / Math.hypot(hx, hy, hz)) * (0.6 + 0.4 * cover)
  const sky = smooth(-0.5, 0.8, ny)
  const toward = Math.max(0.22 + 0.78 * smooth(-0.3, 0.55, sunny) * (0.35 + 0.65 * cover), sky * 0.9)
  const far = S[RIM]
  const lit = smooth(-0.12, 0.95, sunny) * cover
  const rim = S[LOOK + 2]
  if (kind === 5 || kind === 4 || kind === 6) {
    const root = smooth(0.25, 0.85, open)
    const day = 0.16 + 0.84 * lit
    for (let k = 0; k < 3; k++) out[k] = kind === 5 ? mix(ROOT[k], BONE[k], root) * day * 0.8 + CORE[k] * smooth(0.93, 0.99, shine) * 0.3 + IVORY[k] * smooth(0.2, 0.85, open) * (0.02 + 0.16 * S[NIGHT + 3]) : kind === 6 ? GUM[k] * (0.12 + 0.6 * day) + CORE[k] * smooth(0.8, 0.97, shine) * 0.22 : 0.0015
    return
  }
  if (kind === 2 || kind === 9) {
    const belly = Math.min(1, open / 0.7)
    const hem = smooth(0.76, 1, open)
    const vein = veined(Math.abs(x), z, open > 0 && Math.abs(x) < 9.1 - Math.max(0, z + 2.85) * 0.1 ? ELBOW : [WRIST[0], WRIST[2]], grain) * smooth(0.05, 0.3, belly)
    if (kind === 9) {
      const soft = smooth(-0.35, 0.9, sunny) * cover
      for (let k = 0; k < 3; k++) out[k] = SOOT[k] * 0.8 + COAL[k] * (0.35 + 0.45 * vein) * soft * (0.55 + 0.45 * belly) + COLD[k] * smooth(0.8, 1, edge) * toward * 0.035 * rim + COLD[k] * hem * hem * smooth(0.965 - grain, 0.99, open) * toward * 0.13 * rim + COLD[k] * vein * toward * 0.018 * rim
    } else {
      const through = smooth(0.1, -0.75, sunny) * (0.4 + 0.6 * cover) * (mood.clear ?? 1)
      const glow = 0.05 + 0.2 * hem + through * (0.35 + 0.65 * belly) + lit * 0.12
      for (let k = 0; k < 3; k++) out[k] = (mix(SMOKE[k], WINE[k], Math.min(1, glow)) + EMBER[k] * through * (hem * 0.4 + belly * 0.1)) * (1 - 0.62 * vein) * (0.3 + 0.7 * smooth(0, 0.45, belly))
    }
  } else {
    const glass = kind === 10
    const slate = kind === 8
    const headed = smooth(-8.0, -9.2, z)
    const scale = kind === 1 || slate ? pebble(x, y, z, mix(13, 25, headed), w) : 1
    const ao = (glass || slate || kind === 1 ? Math.min(1, open * 2) : open) * scale
    const ridge = Math.max(0, open * 2 - 1)
    const front = 0.5 + 0.5 * Math.max(smooth(0.6, -2.6, z), smooth(1.9, 2.7, Math.abs(x)) * smooth(-0.2, 0.7, y))
    const brim = smooth(0.56 - far * 0.14, 0.95, edge) * toward * (0.35 + 0.65 * ao) * front * (glass ? 0.52 : 0.4) * (1 - 0.75 * smooth(2.35, 1.75, y) * smooth(SKULL - 0.4, SKULL - 1.1, z))
    const crest = (glass ? ridge * 0.45 : ridge) * Math.max(smooth(-0.15, 0.7, sunny + ny * 0.25), sky * 0.75) * front * 0.17
    const wet = glass ? smooth(0.9, 0.985, shine) * 0.42 + smooth(0.62, 0.95, shine) * 0.03 : smooth(0.8, 0.98, shine) * 0.026
    const base = kind === 3 ? 0.4 : 1
    const old = glass ? ridge * ridge * 0.03 * (0.35 + 0.65 * lit) : 0
    for (let k = 0; k < 3; k++) out[k] = (SOOT[k] * (glass ? 1.3 : slate ? 2.6 : 1) + COAL[k] * lit * ao * (slate ? 1.9 : glass ? 0.8 : 1)) * (0.4 + 0.6 * ao) * base + COLD[k] * (brim + crest) * rim * base + (glass ? CORE[k] : HAZE[k]) * wet * ao + mood.high[k] * smooth(0.1, 1, ny) * 0.006 * ao * base + old
  }
  if (z < SKULL && kind !== 2 && kind !== 9) {
    const [ox, oy, oz] = eye.slice(3, 6)
    const { long, tall } = almond(ox, oy, oz)
    const off = [Math.abs(x) - eye[0] * SCALE, y - eye[1] * SCALE, z - eye[2] * SCALE]
    const dot = (way) => off[0] * way[0] + off[1] * way[1] + off[2] * way[2]
    const swell = S[RIM + 1]
    const remote = Math.min(1, swell * 3)
    const along = dot(long)
    const rise = dot(tall) - Math.min(0, along) ** 2 * 0.3
    const round = Math.abs(rise) / (0.095 + 0.075 * swell) + (along / (along > 0 ? 0.26 + 0.03 * swell : 0.28 + 0.24 * swell)) ** 2
    const close = smooth(1.05, 0.6, Math.abs(dot([ox, oy, oz]) - eye[6] * SCALE))
    const gloom = 1 - smooth(5.5, 1.4, round) * close * (0.25 + 0.4 * remote)
    const [, hue, hot] = tint()
    const halo = smooth(2.9, 0.8, round) ** 2 * (0.055 + 0.13 * remote)
    const heart = smooth(1.2, 0.75, round) * remote * 0.85
    const open = close * S[LOOK] * smooth(0.25, 0.85, S[RIM + (x > 0 ? 2 : 3)])
    for (let k = 0; k < 3; k++) out[k] = out[k] * gloom + (hue[k] * halo + mix(hue[k], hot[k], smooth(1.1, 0.5, round)) * heart) * open
  }
  const veins = S[NIGHT + 1]
  if (veins > 0.001 && (kind === 2 || kind === 9 || kind === 1)) {
    const run = Math.abs(x) > 0.7 ? near(Math.abs(x) + Math.sin(z * 9 + Math.abs(x) * 5) * 0.045, z + Math.sin(Math.abs(x) * 11) * 0.045) : 9
    const line = smooth(0.045 + grain, 0.0, run)
    const halo = smooth(0.5, 0, run) * 0.16
    for (let k = 0; k < 3; k++) out[k] += (CORE[k] * line + LIT[k] * halo) * veins
  }
}
