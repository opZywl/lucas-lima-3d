import { Group, Mesh, Vector3 } from 'three/webgpu'
import type { Crowd } from '../crowd'
import { clamp, elastic, smooth } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict } from '../play'
import { chute, glide, glideTime, loaded, pass, type Drop } from '../rules/glide'
import { rung } from '../rules/slalom'
import { GOLD, PAPER, WHITE, tone } from '../tones'
import { semitone } from '../voice'

const ROOM = 18
const DEER = 4
const SIZE = 1.9
const HIGH = 12
const OVER = 4.5
const SWOOP = 7
const AHEAD = [44, 32, 22]
const TILTS = [-1, -0.5, 0, 0.5, 1]
const TRIES = 8
const DOWN = { x: 0, y: -1, z: 0 }
const REACH = 92
const PACE = 17
const GAP = 0.34
const STAY = 24
const HIT = 1.6
const ROOMS = [3, 2, 1.2]
const EARLY = 3.6
const PAUSE = 2.2
const CASTS = 14
const FUSE = 7
const GREEN = tone('#57e08c')
const ALARM = tone('#ff4058')
const KINDS = ['gift_a', 'gift_b', 'gift_bomb'] as const

type Way = ReturnType<typeof pass>

interface Gift extends Drop {
  state: 'gone' | 'fall' | 'rest'
  kind: 0 | 1 | 2
  yaw: number
  rest: number
  mark: Mark | null
}

export default class Sleigh extends Play {
  #team = new Group()
  #deer!: Crowd
  #boxes!: Crowd[]
  #chutes!: Crowd
  #gifts: Gift[] = Array.from({ length: ROOM }, () => ({ state: 'gone', kind: 0, yaw: 0, rest: 0, mark: null, from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 }, age: 0, wait: 1 }))
  #way: Way = { from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, dx: 0, dz: 1 }
  #run = 0
  #flying = false
  #passes = 0
  #rest = 0
  #height = 40
  #sent = 0
  #next = 0
  #bell = 0
  #at = new Vector3()
  #seat = { x: 0, y: 0, z: 0 }
  #time = 0

  async build() {
    const { kit, group } = this
    await kit.models.load()
    const body = new Mesh(kit.models.get('sleigh'), kit.models.paint)
    body.castShadow = body.receiveShadow = true
    this.#deer = kit.cast('deer', DEER)
    this.#team.add(body, this.#deer.mesh)
    this.#team.scale.setScalar(SIZE)
    this.#deer.mesh.matrixAutoUpdate = true
    this.#boxes = KINDS.map((name) => kit.cast(name, ROOM))
    this.#chutes = kit.cast('parachute', ROOM)
    group.add(this.#team, ...this.#boxes.map(({ mesh }) => mesh), this.#chutes.mesh)
    await Promise.all([kit.enter(group), kit.bits.prepare(['paper', 'star*', 'ball', 'flake'])])
    group.visible = false
  }

  open() {
    for (const gift of this.#gifts) this.#drop(gift)
    for (const crowd of [...this.#boxes, this.#chutes]) crowd.clear()
    this.#passes = this.#sent = this.#time = this.#run = 0
    this.#rest = 0
    this.#flying = false
    this.#team.visible = false
    this.group.visible = true
    return true
  }

  #drop(gift: Gift) {
    gift.state = 'gone'
    gift.mark?.free()
    gift.mark = null
  }

  #top({ from, to }: Way) {
    const { kit } = this
    let top = -Infinity
    for (let k = 0.2; k <= 0.8; k += 0.05) {
      const x = from.x + (to.x - from.x) * k
      const z = from.z + (to.z - from.z) * k
      const earth = kit.ctx.ground.height(x, z)
      top = Math.max(top, kit.world.physics.raycast({ x, y: earth + 50, z }, DOWN, 50, 'solid')?.point.y ?? earth)
    }
    return top
  }

  #seen({ from, to }: Way, height: number) {
    const { kit } = this
    const { position, forward } = kit.car
    const eye = { x: position.x - forward.x * 7.7, y: position.y + 2.75, z: position.z - forward.z * 7.7 }
    let seen = 0
    for (let k = 0.1; k <= 0.9; k += 0.08) {
      const dx = from.x + (to.x - from.x) * k - eye.x
      const dy = height + (1 - Math.sin(k * Math.PI)) * SWOOP - eye.y
      const dz = from.z + (to.z - from.z) * k - eye.z
      const deep = dx * forward.x + dz * forward.z
      const wide = Math.abs(dx * forward.z - dz * forward.x)
      if (deep < 8 || wide > deep * 0.75 || dy > Math.hypot(deep, wide) * 0.4) continue
      const long = Math.hypot(dx, dy, dz)
      if (!kit.world.physics.raycast(eye, { x: dx / long, y: dy / long, z: dz / long }, long, 'solid')) seen++
    }
    return seen
  }

  #roomy(x: number, z: number) {
    let free = 0
    for (let i = 0; i < TRIES; i++) if (!Number.isNaN(this.kit.free(x + Math.cos((i / TRIES) * Math.PI * 2) * 7, z + Math.sin((i / TRIES) * Math.PI * 2) * 7, 1.2, 16))) free++
    return free * 2 >= TRIES
  }

  #depart() {
    const { kit } = this
    const { position, forward } = kit.car
    const across = Math.atan2(forward.x, forward.z) + (Math.PI / 2) * (this.#passes % 2 ? 1 : -1)
    const lead = Math.min(40, kit.pace * 3)
    let most = -Infinity
    for (const ahead of AHEAD) {
      const x = position.x + forward.x * (ahead + lead)
      const z = position.z + forward.z * (ahead + lead)
      const roomy = this.#roomy(x, z) ? 5 : 0
      for (const tilt of TILTS) {
        const way = pass(x, z, across + tilt, REACH, 0)
        const height = Math.max(position.y + HIGH, this.#top(way) + OVER)
        const worth = this.#seen(way, height) + roomy + Math.random()
        if (worth <= most) continue
        most = worth
        this.#way = way
        this.#height = height
      }
    }
    this.#run = 0
    this.#flying = true
    this.#passes++
    this.#next = 0.5
    this.#team.visible = true
  }

  soon(dt: number, left: number) {
    if (!this.#passes && left < EARLY) this.#depart()
    this.#fly(dt, false)
  }

  #fly(dt: number, live: boolean) {
    const { kit } = this
    this.#time += dt
    if (!this.#flying) {
      this.#rest -= dt
      if (this.#rest <= 0 && (live ? this.left > 14 : false)) this.#depart()
      return
    }
    this.#run += (PACE * dt) / (REACH * 2)
    const k = this.#run
    const { from, to, dx, dz } = this.#way
    const dip = Math.sin(clamp(k) * Math.PI)
    const x = from.x + (to.x - from.x) * k
    const z = from.z + (to.z - from.z) * k
    const y = this.#height + (1 - dip) * SWOOP + Math.sin(this.#time * 2.2) * 0.8
    this.#team.position.set(x, y, z)
    this.#team.rotation.set((k - 0.5) * -0.34 + Math.sin(this.#time * 2.2) * 0.05, Math.atan2(-dx, -dz), Math.sin(this.#time * 1.7) * 0.08, 'YXZ')
    for (let i = 0; i < DEER; i++) {
      const row = Math.floor(i / 2)
      const beat = this.#time * 9 + i * 0.9 + row * 1.3
      const pitch = Math.cos(beat) * 0.2
      this.#deer.put(i, i % 2 ? 0.82 : -0.82, 0.1 + Math.abs(Math.sin(beat * 0.5)) * 0.55, -4.3 - row * 3.1, Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2), 1)
    }
    this.#deer.commit()
    kit.world.rig.heed(this.#team.position)
    this.#bell -= dt
    if (this.#bell <= 0) {
      this.#bell = 0.34
      kit.voice.say('note', { position: this.#team.position, rate: 1.9 + (Math.round(this.#time * 3) % 2) * 0.24, volume: 0.55, near: 34 })
    }
    kit.bits.toss({ shape: 'star*', count: 1, x: x - dx * 4, y: y + 0.6, z: z - dz * 4, colors: GOLD, out: 1.4, up: 0.4, size: 0.55, life: 0.9, gravity: 2, spread: 1 })
    if (live && k > 0.37 && k < 0.66) {
      this.#next -= dt
      if (this.#next <= 0) {
        this.#next = GAP
        this.#throw(x, y, z)
      }
    }
    if (k < 1) return
    this.#flying = false
    this.#team.visible = false
    this.#rest = PAUSE
  }

  #throw(x: number, y: number, z: number) {
    const { kit } = this
    const gift = this.#gifts.find(({ state }) => state === 'gone')
    if (!gift) return
    for (let i = 0; i < CASTS * ROOMS.length; i++) {
      const angle = Math.random() * Math.PI * 2
      const far = 2 + (i % CASTS) * 1.1
      const tx = x + Math.cos(angle) * far
      const tz = z + Math.sin(angle) * far
      const tier = Math.floor(i / CASTS)
      const ty = kit.free(tx, tz, ROOMS[tier], 16)
      if (Number.isNaN(ty) || (tier < 2 && !kit.lane(kit.car.position, tx, ty, tz)) || this.#gifts.some((other) => other.state !== 'gone' && Math.hypot(other.to.x - tx, other.to.z - tz) < 3)) continue
      const index = this.#sent++
      gift.kind = loaded(index) ? 2 : ((index % 2) as 0 | 1)
      Object.assign(gift.from, { x, y: y - 1, z })
      Object.assign(gift.to, { x: tx, y: ty, z: tz })
      gift.age = gift.rest = 0
      gift.wait = glideTime(y - 1 - ty)
      gift.yaw = Math.random() * Math.PI * 2
      gift.state = 'fall'
      gift.mark = kit.marks.take()
      gift.mark?.set({ x: tx, y: ty, z: tz, radius: 1.8, color: gift.kind === 2 ? ALARM : GREEN, alpha: 0, fill: 0 })
      return
    }
  }

  step(dt: number): Verdict | null {
    this.#fly(dt, true)
    return this.#fall(dt, true)
  }

  #fall(dt: number, live: boolean): Verdict | null {
    const { kit } = this
    let news: Verdict | null = null
    this.#gifts.forEach((gift, i) => {
      for (const crowd of this.#boxes) crowd.hide(i)
      if (gift.state === 'gone') return this.#chutes.hide(i)
      gift.age += dt
      const seat = this.#seat
      const open = chute(gift.age)
      let sway = 0
      let squash = 1
      if (gift.state === 'fall') {
        glide(gift, seat)
        sway = Math.sin(gift.age * 2.1 + i) * 0.22 * open
        if (gift.mark) gift.mark.alpha = smooth(gift.age / 1.5) * 0.9
        if (gift.age >= gift.wait) {
          gift.state = 'rest'
          gift.rest = 0
          kit.voice.say('gift', { position: gift.to, volume: 0.35, rate: 0.7, near: 12 })
          kit.bits.toss({ shape: 'ball', count: 5, x: gift.to.x, y: gift.to.y + 0.2, z: gift.to.z, colors: [WHITE], out: 3.4, up: 1, size: 0.7, life: 0.55, gravity: -1, drag: 3 })
        }
      } else {
        gift.rest += dt
        Object.assign(seat, gift.to)
        squash = 0.72 + 0.28 * elastic(gift.rest / 0.8)
        if (gift.kind === 2) {
          const k = gift.rest / FUSE
          squash += Math.sin(gift.rest * (6 + k * 22)) * 0.09
          if (gift.mark) gift.mark.set({ fill: Math.max(0.01, k), radius: 3.4 })
          if (Math.random() < 0.3) kit.bits.toss({ shape: 'star*', count: 1, x: seat.x, y: seat.y + 1.7, z: seat.z, colors: GOLD, out: 1.4, up: 2.4, size: 0.24, life: 0.35, gravity: 4 })
          if (k >= 1) return this.#boom(gift, i)
        } else if (gift.rest > STAY) return this.#drop(gift)
      }
      const touched = live && kit.gap(seat.x, seat.y + 0.6 * SIZE * 0.6, seat.z) < (gift.kind === 2 ? 0.7 : HIT)
      if (touched) {
        if (gift.kind === 2) return this.#boom(gift, i)
        news = this.#smash(gift, i) ?? news
        return
      }
      const shrink = gift.state === 'rest' && gift.kind !== 2 ? 1 - smooth((gift.rest - STAY + 0.5) / 0.5) : 1
      const size = 1.12 * smooth(gift.age / 0.35) * shrink
      const half = sway / 2
      const c = Math.cos(gift.yaw / 2)
      const s = Math.sin(gift.yaw / 2)
      const wide = 1 + (1 - squash) * 0.6
      this.#boxes[gift.kind].put(i, seat.x + Math.sin(sway) * 1.4, seat.y, seat.z, c * Math.sin(half), s * Math.cos(half), -s * Math.sin(half), c * Math.cos(half), size * wide, size * squash, size * wide)
      const fold = gift.state === 'rest' ? 1 - smooth(gift.rest / 0.7) : 1
      if (fold <= 0.01) return this.#chutes.hide(i)
      const canopy = open * 1.25
      this.#chutes.put(i, seat.x + Math.sin(sway) * 1.4, seat.y + 1.15 * size, seat.z, c * Math.sin(half * 1.6), s * Math.cos(half * 1.6), -s * Math.sin(half * 1.6), c * Math.cos(half * 1.6), canopy * (2 - fold), canopy * fold, canopy * (2 - fold))
    })
    for (const crowd of [...this.#boxes, this.#chutes]) crowd.commit()
    return news
  }

  #boom(gift: Gift, i: number) {
    const { kit } = this
    const { x, y, z } = this.#seat
    this.#drop(gift)
    this.#chutes.hide(i)
    kit.world.blast?.explode(this.#at.set(x, y + 0.6, z), 6, 8, 'gift')
  }

  #smash(gift: Gift, i: number) {
    const { kit } = this
    const { x, y, z } = this.#seat
    this.#drop(gift)
    this.#chutes.hide(i)
    const { flow } = kit
    const colors = gift.kind ? [tone('#37c8b4'), tone('#ff6fa8'), WHITE] : [tone('#ff4f6d'), tone('#ffe28a'), WHITE]
    kit.bits.toss({ shape: 'paper', count: 16, x, y: y + 0.8, z, colors: [...colors, PAPER[2]], out: 6, up: 6.5, size: 0.46, life: 1.3, gravity: 9, drag: 1.4, spin: 10, bounce: 0.3, vx: flow.x * 0.7, vz: flow.z * 0.7 })
    kit.bits.toss({ shape: 'star*', count: 5, x, y: y + 1, z, colors: GOLD, out: 5, up: 6, size: 0.5, life: 0.7, gravity: 8 })
    kit.voice.say('smash', { position: { x, y, z }, near: 16 })
    kit.voice.say('gift', { rate: semitone(rung(this.done)) })
    kit.shake(0.12)
    return this.count()
  }

  peek() {
    return this.#gifts.filter(({ state, kind }) => state !== 'gone' && kind !== 2).map(({ to }) => to)
  }

  leave() {
    for (const gift of this.#gifts) if (gift.state !== 'gone') gift.rest = Math.max(gift.rest, gift.kind === 2 ? 0 : STAY - 0.5)
    for (const gift of this.#gifts) if (gift.state !== 'gone' && gift.kind === 2) this.#drop(gift)
  }

  fade(dt: number) {
    this.#fly(dt, false)
    this.#fall(dt, false)
    for (const gift of this.#gifts) if (gift.state === 'fall') this.#drop(gift)
    return !this.#flying && this.#gifts.every(({ state }) => state === 'gone')
  }

  shut() {
    for (const gift of this.#gifts) this.#drop(gift)
    super.shut()
  }
}
