import { cast, live, park } from './mata.fuga.mjs'
import { drive, forest, ground } from './mata.ronda.mjs'

const DT = 1 / 60
const WIDE = 1.6
const FOV = (49 * Math.PI) / 180
const ASIDE = 3.3
const turnOf = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
const smoother = (x, a, b) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export class Lens {
  eye = [0, 0, 0]
  target = [0, 0, 0]
  scene = [0, 0, 0]
  yaw = 0
  swivel = 0
  crane = 0
  ready = 0
  staged = 0
  high = 0
  aside = 0
  tall = 0.22
  facing = false
  wide

  constructor(yaw, wide = WIDE) {
    this.yaw = yaw
    this.wide = wide
  }

  survey(x, y, z, high, aside, facing, dt = DT) {
    const k = this.crane < 0.02 ? 1 : 1 - Math.exp(-2.2 * dt)
    this.scene = this.scene.map((v, i) => v + ([x, y, z][i] - v) * k)
    this.high += (high - this.high) * k
    this.aside += (aside * ASIDE * clamp(this.wide / 1.6, 0.35, 1) - this.aside) * k
    this.tall += ((facing ? 0.36 : 0.22) - this.tall) * k
    this.staged = 0.3
    this.facing = facing
  }

  step(car, dt = DT) {
    this.staged -= dt
    this.ready = damp(this.ready, this.staged > 0 ? 1 : 0, 2.6, dt)
    this.crane = damp(this.crane, this.ready, 2.6, dt)
    const aim = this.staged > 0 && this.facing ? Math.atan2(car.x - this.scene[0], car.z - this.scene[2]) : Math.atan2(-car.fx, -car.fz)
    this.swivel = damp(this.swivel, clamp(turnOf(aim - this.yaw) * (2.6 + Math.min(car.speed, 26) * 0.11), -4.2, 4.2), 14, dt)
    this.yaw = turnOf(this.yaw + this.swivel * dt)
    const { crane } = this
    const x = car.x + Math.sin(this.yaw) * 7.7 + Math.cos(this.yaw) * this.aside * crane
    const z = car.z + Math.cos(this.yaw) * 7.7 - Math.sin(this.yaw) * this.aside * crane
    const y = Math.max(car.y + 2.75 + this.high * crane, ground(x, z) + 0.6)
    this.eye = [x, y, z]
    this.target = [car.x, car.y + 1.3, car.z]
    if (crane < 0.001) return
    const flat = Math.hypot(car.x - x, car.z - z)
    const far = Math.hypot(this.scene[0] - x, this.scene[2] - z)
    if (flat < 0.5 || far < 0.5) return
    const own = Math.atan2(car.x - x, car.z - z)
    const low = Math.atan2(this.target[1] - y, flat)
    const gap = turnOf(Math.atan2(this.scene[0] - x, this.scene[2] - z) - own)
    const share = crane * (1 - smoother(Math.abs(gap), 1.2, 2))
    const side = 0.42 * clamp(this.wide / 1.6, 0.35, 1)
    const turn = own + clamp(gap * 0.5, -side, side) * share
    const rise = low + clamp((Math.atan2(this.scene[1] - y, far) - low) * 0.5, -this.tall, this.tall) * share
    this.target = [x + Math.sin(turn) * flat, y + Math.tan(rise) * flat, z + Math.cos(turn) * flat]
  }

  spot(x, y, z) {
    const [ex, ey, ez] = this.eye
    const f = this.target.map((v, i) => v - this.eye[i])
    const long = Math.hypot(...f)
    const [fx, fy, fz] = f.map((v) => v / long)
    const flat = Math.hypot(fx, fz)
    const [rx, rz] = [-fz / flat, fx / flat]
    const [ux, uy, uz] = [-rz * fy, rz * fx - rx * fz, rx * fy]
    const [dx, dy, dz] = [x - ex, y - ey, z - ez]
    const deep = dx * fx + dy * fy + dz * fz
    const tall = Math.tan(FOV / 2)
    return deep <= 0.3 ? null : [(dx * rx + dz * rz) / (deep * tall * this.wide), (dx * ux + dy * uy + dz * uz) / (deep * tall), deep]
  }

  clear(x, y, z) {
    const [ex, ey, ez] = this.eye
    const far = Math.hypot(x - ex, z - ez)
    for (let d = 1; d < far - 1.2; d += 0.7) {
      const t = d / far
      if (ey + (y - ey) * t - ground(ex + (x - ex) * t, ez + (z - ez) * t) < 0) return false
    }
    return true
  }

  sees(x, y, z, edge = 0.96) {
    const at = this.spot(x, y, z)
    return !!at && Math.abs(at[0]) < edge && Math.abs(at[1]) < edge && this.clear(x, y, z)
  }
}

export function touch(dog, car) {
  const { quad } = dog
  const { bones } = quad
  const { p } = bones
  const chest = quad.torso * 3
  const head = dog.heads.M.bone * 3
  const c = Math.cos(quad.yaw)
  const s = Math.sin(quad.yaw)
  const mx = p[chest] * 0.6 + p[0] * 0.4
  const mz = p[chest + 2] * 0.6 + p[2] * 0.4
  const out = (x, z) => {
    const wx = quad.x + x * c + z * s
    const wz = quad.z - x * s + z * c
    const a = Math.abs((wx - car.x) * car.fx + (wz - car.z) * car.fz) - 2.25
    const b = Math.abs((wz - car.z) * car.fx - (wx - car.x) * car.fz) - 1.2
    return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)
  }
  let least = out(p[head], p[head + 2] - 0.4) - 1.75
  for (let i = -2; i <= 2; i++) {
    for (const k of [-1, 1]) {
      least = Math.min(least, out(mx + k * 1.35, mz + i * 1.05), out(mx + i * 0.675, mz + k * 2.1))
    }
  }
  return least
}

export function filmed(x, z, yaw, kind = 'bite', seed = 5, wide = WIDE) {
  const all = cast(seed)
  const { dog, wolf, car, tale } = all
  const lens = new Lens(yaw, wide)
  all.hands.survey = (...args) => lens.survey(...args)
  for (let i = 0; i < 240; i++) {
    park(car, x, z, yaw)
    live(all, DT)
    lens.step(car)
  }
  const out = { begun: tale.start(kind), gap: 99, gapAt: '', eye: 99, eyeAt: '', show: 0, dog: 0, wolf: 0, both: 0, far: 0, rows: [] }
  let mark = ''
  for (let i = 0; i < 60 * 60 && tale.on; i++) {
    park(car, x, z, yaw)
    ;[car.lens.x, car.lens.y, car.lens.z] = lens.eye
    live(all, DT)
    lens.step(car)
    const { quad } = dog
    if (dog.chain.loose && !dog.hop.on) {
      const gap = touch(dog, car)
      if (gap < out.gap) [out.gap, out.gapAt] = [gap, `${tale.scene} ${tale.age.toFixed(1)}`]
    }
    if (dog.chain.loose) {
      const near = Math.hypot(lens.eye[0] - quad.x, lens.eye[2] - quad.z) - 2.6
      if (near < out.eye) [out.eye, out.eyeAt] = [near, `${tale.scene} ${tale.age.toFixed(1)}`]
    }
    const main = tale.scene === 'stare' || tale.scene === 'pass' || tale.scene === 'bite'
    const a = lens.sees(quad.x, quad.y + 2, quad.z)
    const b = wolf.act === 'told' && lens.sees(wolf.quad.x, wolf.quad.y + 1.7, wolf.quad.z)
    if (main) {
      out.show++
      out.dog += a
      out.wolf += b
      out.both += a && b
      out.far += Math.hypot(lens.eye[0] - wolf.quad.x, lens.eye[2] - wolf.quad.z)
    }
    const now = `${tale.scene} ${tale.part}`
    if (now !== mark) {
      mark = now
      const spot = (at) => (at ? `${at[0].toFixed(2)},${at[1].toFixed(2)} a ${at[2].toFixed(0)}` : 'atras')
      out.rows.push(`${now.padEnd(14)} cao ${spot(lens.spot(quad.x, quad.y + 2, quad.z))} ${a ? 've' : '--'} lobo ${spot(lens.spot(wolf.quad.x, wolf.quad.y + 1.7, wolf.quad.z))} ${b ? 've' : '--'} olho ${lens.eye.map((v) => v.toFixed(0)).join(',')}`)
    }
  }
  const road = forest.road.near(tale.spot.x, tale.spot.z)
  out.where = `s${road.s.toFixed(0)}`
  out.home = dog.chain.loose ? 'SOLTO' : 'preso'
  return out
}

export const YARD = [[232, -172, 1.57], [235, -168, 1.3], [234, -177, 1.7], [229, -176, 1.57], [239.5, -172, 1.57], [240, -166, 2.2], [237, -181, 1.2], [226, -168, 2.4], [239, -176, 0.3]]

if (process.argv[1]?.replaceAll('\\', '/').endsWith('dev/mata.camera.mjs')) {
  const [, , where = 'yard', kind = 'bite', seed = '5', wide = '1.6'] = process.argv
  const way = { x: 0, z: 0, yaw: 0 }
  const lane = (s, dir) => {
    const { x, z, yaw } = forest.road.at(s, way)
    return [x, z, dir > 0 ? yaw : yaw + Math.PI]
  }
  const sites = where === 'yard' ? YARD : where === 'lane' ? [110, 120, 130, 140, 146, 152, 158, 164, 170, 178, 186, 194].flatMap((s) => [lane(s, 1), lane(s, -1)]) : where.split(';').map((site) => site.split(',').map(Number))
  for (const [x, z, yaw] of sites) {
    const out = filmed(x, z, yaw, kind, Number(seed), Number(wide))
    const share = (n) => `${Math.round((100 * n) / Math.max(1, out.show))}%`
    const near = forest.road.near(x, z)
    console.log(`${x.toFixed(0)},${z.toFixed(0)} ${yaw.toFixed(2)} (s${near.s.toFixed(0)}/${near.off.toFixed(1)}) ${out.begun ? '' : 'NAO COMECOU'} cena ${out.where} juntos ${share(out.both)} cao ${share(out.dog)} lobo ${share(out.wolf)} a ${(out.far / Math.max(1, out.show)).toFixed(0)} m | carro ${out.gap.toFixed(2)} em ${out.gapAt} | lente ${out.eye.toFixed(1)} em ${out.eyeAt} ${out.home}`)
    if (sites.length < 3) console.log(out.rows.join('\n'))
  }
  void drive
}
