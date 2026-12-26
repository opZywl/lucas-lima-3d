import type { ColliderData } from '../../biomes/data.ts'
import { PACE } from '../../physics/pace.ts'
import { ACTS } from '../acting/index.ts'
import { REAL } from '../real.ts'
import type { Heap } from '../surroundings.ts'
import { clamp, span } from './dice.ts'
import { goes } from './moving.ts'
import { calm, tell } from './news.ts'
import type { Person, Town } from './person.ts'
import { perform, SCRIPTS } from './scripts.ts'
import { blocks, STEP_UP, type Slab, type Solids } from './solids.ts'
import { FASTEST, launch, leap } from './stunts.ts'
import { FORM, measure, POSE, type Things } from './things.ts'

const LESSONS = 160
const SIZES = 6
const MOST = 56
const FLAT = 0.17
const SIGHT = 52
const LEAPT = 1.2
const RUSH = 45
const SHIFT = 0.12
const TWIST = 0.995
const SAME = 0.05
const EXACT = 0.05
const ROUGH = 0.35
const STOREY = 2.4
const QUIET = 0.3
const SLOW = 0.3
const LIVELY = 0.32
const ROLLCALL = 16
const ROUNDS = 8
const INTO = 0.05
const PULL = (9.81 * PACE * PACE) / 2
const WARN = 0.7
const LATE = 0.17
const BERTH = 0.42
const TOUCH = 0.34
const HEAD = 1.7
const TRIFLE = 4
const HEAVY = 12
const KNOCK = 2.2
const SMACK = 4
const FARTHEST = 12
const EXIT = 0.36
const FALLING = 3
const DEEP = 0.3
const BRUSK = 8
const SLOP = 0.06
const LEVELS = [0.2, 0.8, 1.4]
const [RESTS, STIRS, GONE] = [0, 1, 2]

const stays = ({ mode, kept, chaired }: Person) => mode === 'fly' || mode === 'leap' || mode === 'swim' || mode === 'ride' || kept || chaired

class Danger {
  index = 0
  x = REAL
  y = REAL
  z = REAL
  vx = REAL
  vy = REAL
  vz = REAL
  tx = REAL
  tz = REAL
  speed = REAL
  wide = REAL
  long = REAL
  tall = REAL
  mass = REAL
  readonly axes = new Float64Array(9)
  readonly half = new Float64Array(3)

  set(index: number, pose: Float32Array, form: Float32Array, f: number, vx: number, vy: number, vz: number, mass: number) {
    const s = index * POSE
    const { axes, half } = this
    const x = pose[s + 3]
    const y = pose[s + 4]
    const z = pose[s + 5]
    const w = pose[s + 6]
    axes[0] = 1 - 2 * (y * y + z * z)
    axes[1] = 2 * (x * y + w * z)
    axes[2] = 2 * (x * z - w * y)
    axes[3] = 2 * (x * y - w * z)
    axes[4] = 1 - 2 * (x * x + z * z)
    axes[5] = 2 * (y * z + w * x)
    axes[6] = 2 * (x * z + w * y)
    axes[7] = 2 * (y * z - w * x)
    axes[8] = 1 - 2 * (x * x + y * y)
    this.index = index
    this.x = pose[s] + axes[0] * form[f] + axes[3] * form[f + 1] + axes[6] * form[f + 2]
    this.y = pose[s + 1] + axes[1] * form[f] + axes[4] * form[f + 1] + axes[7] * form[f + 2]
    this.z = pose[s + 2] + axes[2] * form[f] + axes[5] * form[f + 1] + axes[8] * form[f + 2]
    this.vx = vx
    this.vy = vy
    this.vz = vz
    this.mass = mass
    this.speed = span(vx, vz)
    this.tx = this.speed > 0.05 ? vx / this.speed : 0
    this.tz = this.speed > 0.05 ? vz / this.speed : 1
    this.wide = this.long = this.tall = 0
    for (let k = 0; k < 3; k++) {
      half[k] = form[f + 3 + k]
      const ax = axes[k * 3]
      const az = axes[k * 3 + 2]
      this.long += half[k] * Math.abs(ax * this.tx + az * this.tz)
      this.wide += half[k] * Math.abs(az * this.tx - ax * this.tz)
      this.tall += half[k] * Math.abs(axes[k * 3 + 1])
    }
  }
}

export class Clutter {
  readonly #solids: Solids
  readonly #things: Things
  readonly #heaps: readonly Heap[]
  readonly #taken: Uint8Array
  #count = 0
  #state = new Uint8Array(0)
  #loose = new Uint8Array(0)
  #home = new Int32Array(0)
  #was = new Float32Array(0)
  #pace = new Float32Array(0)
  #laid = new Float32Array(0)
  #quiet = new Float32Array(0)
  readonly #forms: (Float32Array | null)[] = []
  readonly #slabs: (Slab[] | null)[] = []
  readonly #busy: number[] = []
  readonly #gone: number[] = []
  readonly #strays: number[] = []
  readonly #dangers = Array.from({ length: MOST }, () => new Danger())
  readonly #probe = new Danger()
  readonly #touch = { gap: REAL, x: REAL, z: REAL, push: REAL }
  readonly #impulse = { x: REAL, y: REAL, z: REAL }
  #hot = 0
  #tick = 0
  #sizes = 0

  constructor(solids: Solids, things: Things, heaps: readonly Heap[] = []) {
    this.#solids = solids
    this.#things = things
    this.#heaps = heaps
    this.#taken = new Uint8Array(heaps.length)
  }

  get matched() {
    return this.#taken.reduce((sum, one) => sum + one, 0)
  }

  get strays() {
    return this.#strays.length
  }

  get moving() {
    return this.#busy.length
  }

  update(town: Town, dt: number) {
    const things = this.#things
    this.#hot = 0
    this.#sizes = SIZES
    this.#tick++
    if (this.#count < things.count) this.#learn()
    this.#rollcall(town)
    this.#patrol(town)
    if (things.stirring === false && !this.#busy.length) return
    for (let i = 0; i < this.#count; i++) this.#wake(i)
    const busy = this.#busy
    let kept = 0
    for (let k = 0; k < busy.length; k++) if (this.#follow(town, busy[k], dt)) busy[kept++] = busy[k]
    busy.length = kept
  }

  #grow(size: number) {
    if (size <= this.#state.length) return
    const room = Math.max(size, this.#state.length * 2, 256)
    const wider = <T extends Uint8Array | Int32Array | Float32Array>(old: T, each: number): T => {
      const next = new (old.constructor as new (length: number) => T)(room * each)
      next.set(old)
      return next
    }
    this.#state = wider(this.#state, 1)
    this.#loose = wider(this.#loose, 1)
    this.#home = wider(this.#home, 1)
    this.#quiet = wider(this.#quiet, 1)
    this.#was = wider(this.#was, 3)
    this.#pace = wider(this.#pace, 3)
    this.#laid = wider(this.#laid, POSE)
  }

  #learn() {
    const things = this.#things
    const { pose } = things
    const to = Math.min(things.count, this.#count + LESSONS)
    this.#grow(to)
    for (let i = this.#count; i < to; i++) {
      const s = i * POSE
      for (let k = 0; k < POSE; k++) this.#laid[s + k] = pose[s + k]
      for (let k = 0; k < 3; k++) this.#was[i * 3 + k] = pose[s + k]
      const heap = this.#heapAt(pose[s], pose[s + 1], pose[s + 2])
      this.#home[i] = heap
      this.#forms[i] = null
      this.#slabs[i] = heap < 0 ? null : this.#heaps[heap].slabs
      if (heap >= 0) {
        this.#taken[heap] = 1
        for (const slab of this.#heaps[heap].slabs) slab.owner = i
      }
    }
    this.#count = to
  }

  #heapAt(x: number, y: number, z: number) {
    const heaps = this.#heaps
    let best = -1
    let least = Infinity
    for (let k = 0; k < heaps.length; k++) {
      const heap = heaps[k]
      const flat = Math.abs(heap.x - x) + Math.abs(heap.z - z)
      if (flat > ROUGH || this.#taken[k]) continue
      const high = Math.abs(heap.y - y)
      if (heap.rough ? high > STOREY : flat + high > EXACT || flat + high >= least) continue
      best = k
      least = heap.rough ? least : flat + high
    }
    return best
  }

  #rollcall(town: Town) {
    const things = this.#things
    for (let i = this.#tick % ROLLCALL; i < this.#count; i += ROLLCALL) {
      const off = things.off?.(i) ?? false
      if (off === (this.#state[i] === GONE)) {
        if (!off) this.#wake(i)
        continue
      }
      if (off) {
        if (this.#state[i] === RESTS) this.#vanish(i)
        continue
      }
      this.#gone.splice(this.#gone.indexOf(i), 1)
      this.#state[i] = RESTS
      for (let k = 0; k < 3; k++) this.#was[i * 3 + k] = things.pose[i * POSE + k]
      this.#loose[i] = 1
      this.#settle(town, i)
    }
  }

  #patrol(town: Town) {
    const { near, solids } = town
    if (!this.#strays.length) return
    for (let i = this.#tick % ROUNDS; i < near.length; i += ROUNDS) {
      const p = near[i]
      if (stays(p) || !solids.hit(p.actor.x, p.base, p.actor.z, INTO) || !this.#strays.includes(solids.owner)) continue
      for (const slab of this.#slabs[solids.owner]!) if (blocks(slab, p.actor.x, p.base, p.actor.z, INTO)) {
        this.#evict(town, p, slab)
        break
      }
    }
  }

  #wake(i: number) {
    const { pose } = this.#things
    const was = this.#was
    const s = i * POSE
    const w = i * 3
    if (this.#state[i] !== RESTS || (pose[s] === was[w] && pose[s + 1] === was[w + 1] && pose[s + 2] === was[w + 2])) return
    this.#state[i] = STIRS
    this.#quiet[i] = 0
    this.#busy.push(i)
  }

  #vanish(i: number) {
    this.#lift(i)
    this.#state[i] = GONE
    this.#gone.push(i)
    for (let k = 0; k < 3; k++) this.#pace[i * 3 + k] = 0
    return false
  }

  #follow(town: Town, i: number, dt: number) {
    const things = this.#things
    const { pose } = things
    const was = this.#was
    const pace = this.#pace
    const s = i * POSE
    const w = i * 3
    const dx = pose[s] - was[w]
    const dy = pose[s + 1] - was[w + 1]
    const dz = pose[s + 2] - was[w + 2]
    was[w] = pose[s]
    was[w + 1] = pose[s + 1]
    was[w + 2] = pose[s + 2]
    if (things.off?.(i)) return this.#vanish(i)
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz)
    const jump = far > LEAPT + RUSH * dt
    let vx = jump ? 0 : dx / dt
    let vy = jump ? 0 : dy / dt
    let vz = jump ? 0 : dz / dt
    const ox = pace[w]
    const oy = pace[w + 1]
    const oz = pace[w + 2]
    pace[w] = vx
    pace[w + 1] = vy
    pace[w + 2] = vz
    if (!this.#loose[i] && this.#shifted(i)) this.#lift(i)
    this.#quiet[i] = far < SLOW * dt ? this.#quiet[i] + dt : 0
    if (jump || this.#quiet[i] > QUIET) {
      this.#state[i] = RESTS
      this.#settle(town, i)
      return false
    }
    const before = ox * ox + oy * oy + oz * oz
    if (before > vx * vx + vy * vy + vz * vz) {
      vx = ox
      vy = oy
      vz = oz
    }
    const { threat } = town
    if (vx * vx + vy * vy + vz * vz < LIVELY * LIVELY || Math.abs(pose[s] - threat.x) > SIGHT || Math.abs(pose[s + 2] - threat.z) > SIGHT) return true
    const form = this.#forms[i] ?? (this.#sizes-- > 0 ? this.#formOf(i) : null)
    if (!form) return true
    for (let f = 0; f < form.length && this.#hot < MOST; f += FORM) this.#dangers[this.#hot++].set(i, pose, form, f, vx, vy, vz, things.masses?.[i] ?? 20)
    return true
  }

  #formOf(i: number) {
    const shell = this.#things.bodies?.[i]
    return (this.#forms[i] ??= shell ? measure(shell) : null)
  }

  #shifted(i: number) {
    const { pose } = this.#things
    const laid = this.#laid
    const s = i * POSE
    const x = pose[s] - laid[s]
    const y = pose[s + 1] - laid[s + 1]
    const z = pose[s + 2] - laid[s + 2]
    return x * x + y * y + z * z > SHIFT * SHIFT || this.#turned(i, laid, s) < TWIST
  }

  #turned(i: number, other: Float32Array, at: number) {
    const { pose } = this.#things
    const s = i * POSE
    return Math.abs(pose[s + 3] * other[at + 3] + pose[s + 4] * other[at + 4] + pose[s + 5] * other[at + 5] + pose[s + 6] * other[at + 6])
  }

  #lift(i: number) {
    if (this.#loose[i]) return
    this.#loose[i] = 1
    const slabs = this.#slabs[i]
    if (slabs) this.#solids.lift(slabs)
    this.#slabs[i] = null
    const k = this.#strays.indexOf(i)
    if (k >= 0) this.#strays.splice(k, 1)
  }

  #settle(town: Town, i: number) {
    if (!this.#loose[i]) return
    const { pose } = this.#things
    const s = i * POSE
    this.#loose[i] = 0
    for (let k = 0; k < POSE; k++) this.#laid[s + k] = pose[s + k]
    const heap = this.#heaps[this.#home[i]]
    const back = heap && Math.abs(heap.x - pose[s]) + Math.abs(heap.z - pose[s + 2]) < SAME && Math.abs(heap.y - pose[s + 1]) < (heap.rough ? STOREY : SAME) && 1 - 2 * (pose[s + 3] ** 2 + pose[s + 5] ** 2) > TWIST
    const slabs = back ? heap.slabs : this.#boxed(i)
    if (!slabs.length) return
    this.#slabs[i] = slabs
    this.#solids.put(slabs)
    if (!back) this.#strays.push(i)
    for (const p of town.near) {
      if (stays(p)) continue
      const slab = slabs.find((one) => blocks(one, p.actor.x, p.base, p.actor.z, INTO))
      if (slab) this.#evict(town, p, slab)
    }
  }

  #boxed(i: number): Slab[] {
    const form = this.#formOf(i)
    if (!form) return []
    const { pose } = this.#things
    const s = i * POSE
    const probe = this.#probe
    const boxes: ColliderData[] = []
    for (let f = 0; f < form.length; f += FORM) {
      probe.set(i, pose, form, f, 0, 0, 0, 1)
      if (probe.y + probe.tall < this.#solids.ground.height(probe.x, probe.z) + FLAT) continue
      boxes.push({ shape: 'box', surface: 'wood', at: [probe.x, probe.y, probe.z], quat: [pose[s + 3], pose[s + 4], pose[s + 5], pose[s + 6]], half: [probe.half[0], probe.half[1], probe.half[2]] })
    }
    const slabs = this.#solids.heap(boxes)
    this.#solids.lift(slabs)
    for (const slab of slabs) {
      slab.owner = i
      slab.top = Math.max(slab.top, this.#solids.ground.height(slab.x, slab.z) + STEP_UP + FLAT)
    }
    return slabs
  }

  #evict(town: Town, p: Person, slab: Slab) {
    const { solids } = town
    const { x, z } = p.actor
    const dx = x - slab.x
    const dz = z - slab.z
    const a = dx * slab.cos + dz * slab.sin
    const b = dz * slab.cos - dx * slab.sin
    let best = Infinity
    let ux = 1
    let uz = 0
    for (let k = 0; k < 4; k++) {
      const sign = k & 1 ? -1 : 1
      const far = k < 2 ? slab.hx + EXIT - a * sign : slab.hz + EXIT - b * sign
      const nx = k < 2 ? slab.cos * sign : -slab.sin * sign
      const nz = k < 2 ? slab.sin * sign : slab.cos * sign
      const price = far + (solids.open(x + nx * far, p.base, z + nz * far) ? 0 : 50)
      if (price >= best) continue
      best = price
      ux = nx
      uz = nz
    }
    leap(town, p, ux, uz, Math.max(0.6, best % 50), 0.1)
    p.aimed = true
    p.aimX = slab.x
    p.aimZ = slab.z
  }

  covers(x: number, y: number, z: number, pad: number) {
    for (const i of this.#strays) for (const slab of this.#slabs[i]!) if (blocks(slab, x, y, z, pad)) return true
    return false
  }

  knock(i: number, vx: number, vz: number) {
    const things = this.#things
    if (i < 0 || !things.kick) return
    const mass = things.masses?.[i] ?? 20
    const share = (mass * Math.min(0.85, 24 / mass)) / PACE
    this.#impulse.x = vx * share
    this.#impulse.y = span(vx, vz) * 0.3 * share
    this.#impulse.z = vz * share
    things.kick(i, this.#impulse)
  }

  heed(town: Town, p: Person, dt: number) {
    p.wary -= dt
    p.numb -= dt
    const { mode, actor, base } = p
    if (!this.#hot || mode === 'swim' || mode === 'ride') return
    const flies = mode === 'fly'
    let danger: Danger | null = null
    let soon = WARN
    for (let i = 0; i < this.#hot; i++) {
      const d = this.#dangers[i]
      const rx = actor.x - d.x
      const rz = actor.z - d.z
      const reach = d.speed * WARN + d.long + d.wide + 0.8
      if (rx > reach || rx < -reach || rz > reach || rz < -reach) continue
      const along = rx * d.tx + rz * d.tz
      const aside = Math.abs(rz * d.tx - rx * d.tz)
      if (aside < d.wide + TOUCH && Math.abs(along) < d.long + TOUCH && Math.abs(d.y - base - 0.8) < d.tall + 1.2 && this.#meets(p, d) && this.#meet(town, p, d, dt)) return
      if (flies || p.wary > 0 || mode === 'leap' || d.mass < TRIFLE) continue
      const wait = this.#wait(d, along, aside, base)
      if (wait >= soon) continue
      danger = d
      soon = wait
    }
    if (danger) this.#dodge(town, p, danger, soon)
  }

  #wait(d: Danger, along: number, aside: number, base: number) {
    const bottom = d.y - d.tall - base
    if (d.vy < -FALLING && bottom > HEAD) {
      const wait = (d.vy + Math.sqrt(d.vy * d.vy + 4 * PULL * (bottom - HEAD))) / (2 * PULL)
      const ahead = along - d.speed * wait
      return aside < d.wide + BERTH && Math.abs(ahead) < d.long + BERTH ? wait : WARN
    }
    if (d.speed < 1.5 || along < 0 || aside > d.wide + BERTH) return WARN
    const wait = Math.max(0, along - d.long - 0.3) / d.speed
    return bottom + d.vy * wait - PULL * wait * wait > HEAD ? WARN : wait
  }

  #dodge(town: Town, p: Person, d: Danger, wait: number) {
    const { actor } = p
    const { luck, solids } = town
    p.wary = 0.7
    p.lookAt(d.x, d.y, d.z, 1)
    if (p.kept) return tell(p, SCRIPTS.scared, 0.02, d.x, d.z)
    if (p.floored && !p.small) return
    const keen = p.small ? 1 : actor.item === 'item:phone' || actor.item === 'item:camera' ? 0.4 : 0.76
    if (!p.small && (wait < LATE || luck() > keen)) {
      if (calm(p)) this.#play(town, p, d, SCRIPTS.jump)
      return
    }
    const lateral = (actor.z - d.z) * d.tx - (actor.x - d.x) * d.tz
    const size = Math.abs(lateral)
    const clear = d.wide + BERTH + 0.35
    const free = (sign: number, far: number) => solids.open(actor.x - d.tz * sign * far, p.base, actor.z + d.tx * sign * far)
    let dir = size < 0.12 ? p.side : Math.sign(lateral)
    let need = clear - size
    if (!free(dir, need) && free(-dir, clear + size)) {
      dir = -dir
      need = clear + size
    }
    leap(town, p, -d.tz * dir, d.tx * dir, Math.max(0.9, need), wait)
    this.#mark(p, d)
  }

  #mark(p: Person, d: Danger) {
    p.aimed = true
    p.aimX = d.x
    p.aimZ = d.z
  }

  #play(town: Town, p: Person, d: Danger, script: (typeof SCRIPTS)['jump']) {
    perform(town, p, script)
    this.#mark(p, d)
  }

  #meets({ actor }: Person, d: Danger) {
    const { axes, half } = d
    const { tall } = actor.look.shape
    const touch = this.#touch
    const rx = actor.x - d.x
    const rz = actor.z - d.z
    touch.gap = TOUCH
    for (let i = 0; i < 3; i++) {
      const ry = actor.y + LEVELS[i] * tall - d.y
      let x = 0
      let y = 0
      let z = 0
      for (let k = 0; k < 9; k += 3) {
        const a = rx * axes[k] + ry * axes[k + 1] + rz * axes[k + 2]
        const h = half[k / 3]
        const over = a > h ? a - h : a < -h ? a + h : 0
        x += axes[k] * over
        y += axes[k + 1] * over
        z += axes[k + 2] * over
      }
      const gap = Math.sqrt(x * x + y * y + z * z)
      if (gap >= touch.gap) continue
      touch.gap = gap
      touch.x = x
      touch.z = z
    }
    return touch.gap < TOUCH
  }

  #aside(p: Person, d: Danger) {
    const { actor } = p
    const touch = this.#touch
    const { gap } = touch
    if (gap < 0.03) {
      const x = actor.x - d.x
      const z = actor.z - d.z
      const lateral = z * d.tx - x * d.tz
      const sign = lateral < 0 ? -1 : 1
      const out = d.wide - Math.abs(lateral)
      const on = d.long - (x * d.tx + z * d.tz)
      touch.x = out < on ? -d.tz * sign : d.tx
      touch.z = out < on ? d.tx * sign : d.tz
      touch.push = TOUCH + Math.min(out, on, DEEP)
      return
    }
    const size = span(touch.x, touch.z)
    touch.x = size < 0.01 ? d.tx : touch.x / size
    touch.z = size < 0.01 ? d.tz : touch.z / size
    touch.push = TOUCH - gap
  }

  #carry(town: Town, p: Person, d: Danger) {
    const { actor } = p
    const { x: nx, z: nz, push } = this.#touch
    if (p.turns === 0 && p.rolls === 0) return false
    const x = actor.x + nx * push
    const z = actor.z + nz * push
    if (!town.solids.hit(x, actor.y, z, 0.05)) {
      actor.x = x
      actor.z = z
    }
    const more = d.vx * nx + d.vz * nz + 1.4 - p.dirX * nx - p.dirZ * nz
    if (more <= 0) return false
    p.dirX += nx * more
    p.dirZ += nz * more
    const over = span(p.dirX, p.dirZ) / FASTEST
    if (over > 1) {
      p.dirX /= over
      p.dirZ /= over
    }
    return false
  }

  #meet(town: Town, p: Person, d: Danger, dt: number) {
    const { actor, mode } = p
    this.#aside(p, d)
    this.#touch.push = Math.min(this.#touch.push, (d.speed + BRUSK) * dt + SLOP)
    if (mode === 'fly') return this.#carry(town, p, d)
    const { gap, x: nx, z: nz, push } = this.#touch
    const ram = gap < 0.03 ? d.speed : d.vx * nx + d.vz * nz
    const drop = d.vy < -FALLING && d.y > actor.y + actor.look.shape.tall ? d.vy * -0.6 : 0
    const force = Math.max(ram, drop)
    if (force > KNOCK && p.numb <= 0 && this.#hit(town, p, d, nx, nz, force)) return true
    if (p.chaired || p.kept) return false
    const x = actor.x + nx * push
    const z = actor.z + nz * push
    if (goes(town, p, x, z)) {
      actor.x = x
      actor.z = z
    }
    if (d.speed < LIVELY || p.numb > 0 || !calm(p)) return false
    p.numb = 1.2
    this.#play(town, p, d, SCRIPTS.step)
    return true
  }

  #hit(town: Town, p: Person, d: Danger, nx: number, nz: number, force: number) {
    const { actor, mode } = p
    p.numb = 0.9
    p.wary = 1
    if (p.kept) {
      tell(p, SCRIPTS.scared, 0.02, d.x, d.z)
      return true
    }
    if (p.small) {
      if (mode === 'leap') return false
      leap(town, p, nx, nz, 1.3 + Math.min(1.2, force * 0.08), 0.04)
      this.#mark(p, d)
      return true
    }
    if (d.mass >= HEAVY) {
      const heft = Math.min(1, d.mass / 60)
      const carry = 0.32 + 0.33 * heft
      town.thud(p, clamp(0.24 + force * 0.02 + heft * 0.14, 0.24, 0.7))
      launch(town, p, clamp(d.vx * carry + nx * 1.7, -FARTHEST, FARTHEST), 3.7 + Math.min(3.6, force * 0.22) + town.luck() * 0.5, clamp(d.vz * carry + nz * 1.7, -FARTHEST, FARTHEST))
      return true
    }
    if (force < SMACK || mode === 'leap' || p.chaired || actor.act === ACTS.plop) return false
    p.dirX = nx * Math.min(2.4, force * 0.2)
    p.dirZ = nz * Math.min(2.4, force * 0.2)
    town.thud(p, 0.2)
    this.#play(town, p, d, SCRIPTS.bonk)
    actor.feel('stars', 1.2)
    return true
  }
}
