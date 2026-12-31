import { ExtrudeGeometry, Shape, Vector3 } from 'three/webgpu'
import { varyingProperty } from 'three/tsl'
import { magic } from '../../audio/magic'
import { painted } from '../../core/paint'
import { Crowd } from '../../happenings/crowd'
import { Play, type Verdict, type Words } from '../../happenings/play'
import { rung } from '../../happenings/rules/slalom'
import { Spell } from '../../happenings/spell'
import { tone, tones, type Tone } from '../../happenings/tones'
import { semitone } from '../../happenings/voice'
import { tone as shade, type Mood } from '../../sky/moods'
import { clamp, ease, lerp, TAU } from '../../wings/math'
import { Field, JUMP, SIGN, linked, type Drop, type Driver } from './field'
import { Flurry } from './flurry'
import { Glow, TRAIL } from './glow'

const ROOM = 40
const WONDER = 'etherrain'
const EARLY = 5
const BULK = 1.5
const RING = 3.25
const WAIST = 1.2
const TURN = 0.5
const BEAD = 0.27
const STROKE = 0.36
const OPEN = 1.1
const WIDE = 1.5
const TIP = 0.62
const MIDDLE = 1.3
const CROWN = 3.5
const BODY = [1.05, 2.35] as const
const APART = 0.95
const TALL = 11
const FOUNTAIN = 14
const FLOURISH = 2.7
const STAGGER = 0.09
const SPEED = 62
const PERCHED = 2.5
const DOWN = { x: 0, y: -1, z: 0 }
const SIDES = [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]] as const
const WARM: Tone = tone('#ffe4ab')
const COOL: Tone = tone('#bfe4ff')
const DUST = tones('#fff3cf', '#ffd98a', '#b9e2ff')
const NIGHT: Partial<Mood> = {
  sun: shade('#e6dcff', 2.3),
  zenith: shade('#0b0a4c'),
  middle: shade('#26409c'),
  skyline: shade('#5f8fd6', 0.8),
  halo: shade('#e2d2ff'),
  cloudTop: shade('#cfd0ff', 0.92),
  cloudLow: shade('#3a3a9c', 0.9),
  stars: 3,
  aurora: 0.8,
  bloom: 0.3
}
const HUNG: Words = [{ en: 'BACK WHERE THEY BELONG.', pt: 'DE VOLTA AO LUGAR.' }, { en: 'he hung them up one by one', pt: 'ele pendurou uma por uma' }]
const FLOWN: Words = [{ en: 'THE SKY WANTED THEM BACK.', pt: 'O CÉU PEDIU DE VOLTA.' }, { en: 'no hard feelings', pt: 'sem ressentimento' }]

const sparkle = () => {
  const shape = new Shape()
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * TAU + Math.PI / 2
    const reach = i % 2 ? 0.17 : i % 4 ? 0.46 : 0.62
    if (i) shape.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach)
    else shape.moveTo(Math.cos(angle) * reach, Math.sin(angle) * reach)
  }
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.11, bevelSize: 0.07, bevelOffset: -0.03, bevelSegments: 2, curveSegments: 1 })
  geometry.translate(0, 0, -0.04)
  geometry.deleteAttribute('uv')
  return geometry
}

export default class EtherRain extends Play {
  #bodies!: Crowd
  #glow = new Glow(ROOM)
  #flurry = new Flurry()
  #sky!: Spell
  #field = new Field(ROOM, (x, z) => this.#settle(x, z))
  #driver: Driver = { x: 0, y: 0, z: 0, vx: 0, vz: 0 }
  #perched = false
  #poured = false
  #verdict: Verdict | null = null
  #gone = 0
  #landed = 0
  #ray = { x: 0, y: 0, z: 0 }
  #right = new Vector3()
  #seat = new Vector3()
  #up = new Vector3(0, 1, 0)
  #lean = new Vector3(0, 1, 0)
  #spot = new Vector3()
  #turn = 0
  #aside = 0

  async build() {
    const { kit, group } = this
    const skin = painted({ rough: 0.35 })
    skin.emissiveNode = (varyingProperty as any)('vec3', 'vInstanceColor').mul(0.95)
    this.#bodies = new Crowd('ether stars', sparkle(), skin, ROOM, { tinted: true })
    for (let i = 0; i < ROOM; i++) this.#bodies.tint(i, ...(i % 3 ? WARM : COOL))
    group.add(this.#bodies.mesh, this.#glow.mesh, this.#flurry.mesh)
    this.#sky = new Spell(kit.world.engine.sky, NIGHT)
    await Promise.all([kit.enter(group), kit.bits.prepare(['star*', 'ball*'])])
    group.visible = false
  }

  get #guardian() {
    return this.kit.world.ether?.guardian ?? null
  }

  open() {
    const { kit } = this
    this.#field.reset()
    this.#drive()
    let found = 0
    for (let i = 0; i < 12 && found < 3; i++) if (this.#field.sow(this.#driver, 20)) found++
    this.#field.reset()
    if (found < 3) return false
    this.#gone = this.#landed = 0
    this.#verdict = null
    this.#poured = false
    this.#up.set(0, 1, 0)
    this.#bodies.clear()
    for (let i = 0; i < ROOM; i++) this.#glow.hide(i)
    this.#flurry.tune(kit.ctx.quality.tier, kit.calm)
    this.#flurry.glow.value = 0
    this.#sky.goal = 1
    this.#sky.rate = 0.7
    this.#guardian?.rain(true)
    this.group.visible = true
    return true
  }

  #settle(x: number, z: number) {
    const { kit } = this
    const { ground } = kit.ctx
    const earth = ground.height(x, z)
    const wet = ground.water(x, z)
    if (wet > earth + 0.4) return this.#under(x, wet, z) ? NaN : wet
    return this.#perched ? this.#deck(x, z) : kit.free(x, z, 1.5, 9)
  }

  #under(x: number, y: number, z: number) {
    const ray = this.#ray
    ray.x = x
    ray.y = y + 16
    ray.z = z
    return this.kit.world.physics.raycast(ray, DOWN, 15.4, 'solid') !== null
  }

  #deck(x: number, z: number) {
    const { kit } = this
    const y = kit.floor(x, z, 5)
    if (Math.abs(y - kit.car.position.y) > PERCHED) return NaN
    for (const [dx, dz] of SIDES) if (Math.abs(kit.floor(x + dx, z + dz, 5) - y) > 0.5) return NaN
    return y
  }

  #drive() {
    const { car, ctx } = this.kit
    const { position, velocity } = car
    const driver = this.#driver
    driver.x = position.x
    driver.y = position.y
    driver.z = position.z
    driver.vx = velocity.x
    driver.vz = velocity.z
    this.#perched = !car.afloat && position.y - ctx.ground.height(position.x, position.z) > PERCHED
  }

  soon(dt: number, left: number) {
    if (left < EARLY) this.#field.open = true
    this.#pour()
    this.#run(dt, false)
  }

  #pour() {
    const guardian = this.#guardian
    if (this.#poured || !guardian?.calling) return
    this.#poured = true
    for (let i = 0; i < FOUNTAIN; i++) {
      const { x, y, z } = guardian.hang(i, this.#seat)
      this.#field.rise(x, y, z, i * 0.13)
    }
  }

  go() {
    this.#field.open = true
  }

  step(dt: number): Verdict | null {
    this.#pour()
    if (this.left < 5) this.#field.open = false
    const taken = this.#run(dt, true)
    if (!taken) return null
    this.#ring()
    return this.count(taken)
  }

  #ring() {
    const { kit } = this
    const { x, y, z } = kit.car.position
    const { flow } = kit
    kit.bits.toss({ shape: 'star*', count: 9, x, y: y + 1.4, z, colors: DUST, out: 5, up: 5, size: 0.42, life: 0.8, gravity: 5, drag: 1.5, vx: flow.x * 0.8, vz: flow.z * 0.8 })
    kit.voice.say('star', { rate: semitone(rung(Math.round(this.done * 0.7))) })
  }

  #run(dt: number, live: boolean) {
    this.#drive()
    this.#sky.step(dt)
    this.#flurry.glow.value = this.#sky.weight
    this.#glow.lively.value = this.kit.calm ? 0.2 : 1
    const taken = this.#field.step(dt, this.#driver, live)
    this.#level(dt)
    this.#draw()
    return taken
  }

  #level(dt: number) {
    const { kit } = this
    const lean = this.#lean.set(0, 1, 0).applyQuaternion(kit.car.quaternion)
    if (lean.y < 0.5) lean.set(0, 1, 0)
    this.#up.lerp(lean, 1 - Math.exp(-dt * 6)).normalize()
    this.#turn += dt * TURN * (kit.calm ? 0.3 : 1)
  }

  #draw() {
    const { camera } = this.kit.ctx
    const { elements } = camera.matrixWorld
    const flat = Math.sqrt(elements[0] * elements[0] + elements[2] * elements[2]) || 1
    this.#right.set(elements[0] / flat, 0, elements[2] / flat)
    const { x: rx, z: rz } = this.#right
    const { x: fx, z: fz } = this.kit.car.forward
    this.#aside = Math.abs(rx * fz - rz * fx) * BODY[0] + Math.abs(rx * fx + rz * fz) * BODY[1] + APART
    const yaw = Math.atan2(-rz, rx)
    const won = this.#verdict === 'won'
    const open = won ? ease(0, OPEN, this.#gone) : 0
    const spin = won && !this.kit.calm ? TAU * ease(OPEN * 0.6, OPEN + 0.9, this.#gone) : 0
    const beat = won && !this.kit.calm ? 1 + 0.09 * Math.sin(this.#gone * 5.2) * open : 1
    const { drops, time } = this.#field
    for (let i = 0; i < drops.length; i++) {
      const drop = drops[i]
      if (drop.mood === 'mine') this.#place(drop, open, beat)
      else if (drop.mood === 'home') this.#travel(drop)
      if (drop.mood === 'gone' || drop.size < 0.01) {
        this.#bodies.hide(i)
        this.#glow.hide(i)
        continue
      }
      const { x, y, z, size, mood, phase } = drop
      const held = mood === 'mine' || mood === 'home'
      this.#bodies.turn(i, x, y, z, held ? yaw + spin : phase + time * 1.5, size * BULK)
      const shade = mood === 'fall' || mood === 'hover' ? size * (mood === 'fall' ? 1 : 0.6) : 0
      this.#glow.set(i, x, y, z, size, drop.floor, shade, phase, i % 3 ? 0 : 1)
      this.#link(i, drop, open)
    }
    this.#bodies.commit()
    this.#glow.flush()
  }

  #place(drop: Drop, open: number, beat: number) {
    const { position } = this.kit.car
    const { x: ux, y: uy, z: uz } = this.#up
    const flat = Math.sqrt(ux * ux + uy * uy) || 1
    const ax = uy / flat
    const ay = -ux / flat
    const turn = (drop.seat / SIGN.length) * TAU + this.#turn
    const along = Math.cos(turn) * RING
    const deep = Math.sin(turn) * RING
    const high = WAIST + Math.sin(this.#field.time * 1.7 + drop.seat * 0.84) * 0.07
    let x = position.x + ux * high + ax * along - uz * ay * deep
    let y = position.y + uy * high + ay * along + uz * ax * deep
    let z = position.z + uz * high + (ux * ay - uy * ax) * deep
    if (open) {
      const [sx, sy] = SIGN[drop.seat]
      const side = Math.sign(sx)
      const wide = side * this.#aside + (sx - side * TIP) * WIDE * beat
      x = lerp(x, position.x + this.#right.x * wide, open)
      y = lerp(y, position.y + (side ? MIDDLE + sy * WIDE * beat : CROWN), open)
      z = lerp(z, position.z + this.#right.z * wide, open)
    }
    const k = ease(0, JUMP, drop.age)
    const { from } = drop
    drop.x = lerp(from.x, x, k)
    drop.y = lerp(from.y, y, k) + Math.sin(k * Math.PI) * 0.9
    drop.z = lerp(from.z, z, k)
    drop.size = lerp(1, lerp(BEAD, STROKE, open), k)
  }

  #flight(drop: Drop, share: number, out: Vector3) {
    const { from } = drop
    const goal = this.#seat
    const far = Math.sqrt((goal.x - from.x) ** 2 + (goal.y - from.y) ** 2 + (goal.z - from.z) ** 2)
    const run = share * share * (3 - 2 * share)
    return out.set(lerp(from.x, goal.x, run), lerp(from.y, goal.y, run) + Math.sin(run * Math.PI) * Math.min(16, far * 0.16), lerp(from.z, goal.z, run))
  }

  #travel(drop: Drop) {
    const { from } = drop
    const guardian = this.#guardian
    const goal = this.#seat
    if (guardian) guardian.hang(drop.seat, goal)
    else goal.set(from.x, from.y + 70, from.z)
    const k = drop.age / clamp(Math.sqrt((goal.x - from.x) ** 2 + (goal.y - from.y) ** 2 + (goal.z - from.z) ** 2) / SPEED, 1.4, 3)
    const spot = this.#flight(drop, clamp(k - 0.13, 0, 1), this.#spot)
    drop.midX = spot.x
    drop.floor = spot.y
    drop.midZ = spot.z
    this.#flight(drop, Math.min(1, k), spot)
    drop.x = spot.x
    drop.y = spot.y
    drop.z = spot.z
    if (k < 1) return
    drop.mood = 'gone'
    this.#landed++
    guardian?.cheer()
    if (this.#landed === this.#field.caught.length) guardian?.thank()
    if (this.#landed % 4 === 1) magic.play('starfall', { position: goal, volume: 1, rate: 1 + this.#landed * 0.03 })
  }

  #link(i: number, drop: Drop, open: number) {
    const { mood, x, y, z, size } = drop
    if (mood === 'mine') return this.#bond(i, drop, open)
    if (mood === 'home') return this.#glow.join(i, drop.midX, drop.floor, drop.midZ, TRAIL + 0.9)
    if (mood === 'rise') return this.#glow.join(i, x, y - drop.pace * 0.32, z, TRAIL + size * 0.9)
    if (mood === 'back') return this.#glow.join(i, x, y - 3 * ease(0, 1, drop.age), z, TRAIL + size * 0.6)
    if (mood === 'fall' || mood === 'hover') return this.#glow.join(i, drop.midX, y + TALL, drop.midZ, TRAIL + size * (mood === 'fall' ? 0.95 : 0.5))
    this.#glow.join(i, x, y, z, 0)
  }

  #bond(i: number, { seat, age, x, y, z }: Drop, open: number) {
    const { caught } = this.#field
    const other = caught[seat ? seat - 1 : SIGN.length - 1]
    if (other?.mood !== 'mine') return this.#glow.join(i, x, y, z, 0)
    const on = ease(JUMP * 0.7, JUMP * 1.6, Math.min(age, other.age)) * lerp(0.5, linked(seat) ? 1 : 0, open)
    this.#glow.join(i, other.x, other.y, other.z, on)
  }

  peek() {
    return this.#field.drops.filter(({ mood, y, rest }) => mood === 'hover' || (mood === 'fall' && y - rest < 9)).map(({ midX, rest, midZ }) => ({ x: midX, y: rest, z: midZ }))
  }

  words(verdict: Verdict) {
    return verdict === 'won' ? HUNG : FLOWN
  }

  leave(verdict: Verdict | null) {
    this.#verdict = verdict
    this.#gone = 0
    this.#field.leave()
    this.#sky.goal = 0
    this.#sky.rate = verdict ? 0.6 : 1.4
    if (verdict !== 'won') {
      for (const drop of this.#field.caught) this.#field.release(drop, 'back')
      this.#guardian?.rain(false)
      return
    }
    this.kit.ctx.events.emit('wonder', { id: WONDER })
    magic.play('starfall', { position: this.kit.car.position, volume: 1, rate: 1.1 })
  }

  fade(dt: number) {
    const before = this.#gone
    this.#gone += dt
    if (this.#verdict === 'won') {
      const { caught } = this.#field
      for (let i = 0; i < caught.length; i++) {
        const due = FLOURISH + i * STAGGER
        if (before <= due && this.#gone > due) this.#field.release(caught[i], 'home')
      }
    }
    this.#run(dt, false)
    return this.#field.empty && this.#sky.weight === 0
  }

  shut() {
    this.#guardian?.rain(false)
    this.#sky?.drop()
    this.#field.reset()
    super.shut()
  }
}
