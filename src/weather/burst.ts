import type * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cameraPosition, exp, float, floor, fract, length, max, mix, mod, positionLocal, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uDelta, uTime } from '../core/uniforms'
import { cards, moving, now, past, seedOf, smeared, spaced, staged, turned, uBreeze, veil, type Air } from './air'
import { Ring } from './ring'
import { flatPose, frameCell, sixWay, type Sheet } from './sixway'

const PUFFS = { low: 60, medium: 140, high: 260, ultra: 360 }
const BITS = { low: 160, medium: 380, high: 700, ultra: 1000 }
const GLOWING = 16

export interface Shot {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  from: number
  to: number
  drag: number
  fall: number
  r: number
  g: number
  b: number
  alpha: number
  cell: number
  glow: boolean
}

export const blankShot = (): Shot => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, from: 0.1, to: 0.5, drag: 1, fall: 0, r: 1, g: 1, b: 1, alpha: 0.5, cell: 0, glow: false })

export class Burst {
  readonly puffs: THREE.Mesh
  readonly bits: THREE.Mesh
  #clouds: Ring
  #grains: Ring
  #cloudy = -1
  #grainy = -1

  constructor(air: Air, sheet: Sheet, sprites: THREE.Texture) {
    const { tier } = air.ctx.quality
    this.#clouds = new Ring(PUFFS[tier], 16)
    this.#grains = new Ring(BITS[tier], 16)
    for (const ring of [this.#clouds, this.#grains]) for (let i = 0; i < ring.count; i++) ring.data[i * 16 + 3] = -1e4
    this.puffs = this.#makePuffs(air, sheet)
    this.bits = this.#makeBits(air, sprites)
  }

  #parts(ring: Ring) {
    return { origin: ring.part(4, 0), launch: ring.part(4, 4), form: ring.part(4, 8), tone: ring.part(4, 12) }
  }

  #nodes() {
    const origin = (attribute as any)('origin', 'vec4')
    const launch = (attribute as any)('launch', 'vec4')
    const form = (attribute as any)('form', 'vec4')
    const tone = (attribute as any)('tone', 'vec4')
    const path = (time: any, windy: number) => {
      const t = time.sub(origin.w).max(0).toVar()
      const drag = form.z.max(0.01)
      const slid = exp(t.mul(drag).negate()).oneMinus().div(drag).toVar()
      return origin.xyz.add(launch.xyz.mul(slid)).add(vec3(0, form.w.mul(-0.5).mul(t).mul(t), 0)).add((uBreeze as any).mul(t.sub(slid)).mul(windy))
    }
    return { origin, launch, form, tone, path }
  }

  #makePuffs(air: Air, sheet: Sheet) {
    const { origin, launch, form, tone, path } = this.#nodes()
    const seed = seedOf()
    const right = varyingProperty('vec3', 'puffRight') as any
    const up = varyingProperty('vec3', 'puffUp') as any
    const towards = varyingProperty('vec3', 'puffTowards') as any
    const traits = varyingProperty('vec4', 'puffTraits') as any
    const dye = varyingProperty('vec3', 'puffDye') as any
    const warm = varyingProperty('vec3', 'puffWarm') as any
    const material = veil(air.ctx)
    material.positionNode = (Fn as any)(() => {
      const age = (uTime as any).sub(origin.w).div(launch.w).toVar()
      const alive = step(0, age).mul(step(age, 1)).toVar()
      const at = path(uTime as any, 0.75).toVar()
      const girth = mix(form.x, form.y, age.max(0).pow(0.55)).mul(alive).toVar()
      at.y.assign(max(at.y, air.heightAt(at.xz).add(girth.mul(0.34))))
      const pose = flatPose(at, cameraPosition)
      const away = length(at.sub(cameraPosition))
      const angle = seed.x.sub(0.5).mul(5).add(age.mul(seed.y.sub(0.5)).mul(2.2)).toVar()
      const flip = step(0.5, seed.z).mul(2).sub(1)
      const c = angle.cos()
      const s = angle.sin()
      right.assign(pose.right.mul(c).add(pose.up.mul(s)).mul(flip))
      up.assign(pose.up.mul(c).sub(pose.right.mul(s)))
      towards.assign(pose.towards)
      const glowing = step(9.5, tone.w).toVar()
      const alpha = tone.w.sub(glowing.mul(10))
      const fade = smoothstep(0, 0.05, age).mul(smoothstep(1, 0.3, age)).mul(smoothstep(girth.mul(0.55), girth.mul(1.9).add(0.4), away))
      traits.assign(vec4(mix(seed.w.mul(14).add(12), float(61), age.max(0).pow(0.8)), fade.mul(alpha), air.sun(at), glowing))
      dye.assign(tone.rgb)
      warm.assign(air.lamps(at).mul(0.07))
      const offset = turned(vec2(positionLocal.x.mul(flip), positionLocal.y), angle).mul(girth)
      return at.add(pose.right.mul(offset.x)).add(pose.up.mul(offset.y))
    })()
    material.colorNode = (Fn as any)(() => {
      const frame = traits.x
      const puff = sixWay(air, sheet, frameCell(sheet, frame), uv(), { right, up, towards }, traits.z, { cell: frameCell(sheet, frame.add(1)), share: fract(frame) })
      const alpha = puff.alpha.mul(traits.y).mul(spaced(0.45)).toVar()
      const lit = puff.light.add(warm).mul(dye)
      const burning = dye.mul(puff.alpha.mul(1.6))
      return vec4(mix(lit, burning, traits.w).mul(alpha), alpha.mul(traits.w.mul(-0.75).add(1)))
    })()
    return staged(cards(this.#clouds.count, this.#parts(this.#clouds) as any, 71), material, 'puffs', 3)
  }

  #makeBits(air: Air, sprites: THREE.Texture) {
    const { origin, launch, form, tone, path } = this.#nodes()
    const seed = seedOf()
    const dye = varyingProperty('vec4', 'bitDye') as any
    const cell = varyingProperty('vec3', 'bitCell') as any
    const landed = (time: any) => {
      const at = path(time, 0.35).toVar()
      const floorAt = max(air.heightAt(at.xz), origin.y.sub(1.6)).add(0.02)
      const under = at.y.sub(floorAt).toVar()
      at.y.assign(floorAt.add(mix(under.negate().mul(0.22).min(0.3), under, step(0, under))))
      return at
    }
    const spread = (at: any, velocity: any, time: any) => {
      const age = time.sub(origin.w).div(launch.w)
      const alive = step(0, age).mul(step(age, 1))
      const glowing = step(GLOWING - 0.5, tone.w)
      const away = length(at.sub(cameraPosition))
      const size = max(mix(form.x, form.y, age.max(0)), glowing.mul(away.mul(0.0016))).mul(alive).mul(smoothstep(0.35, 1.1, away))
      return smeared(at, positionLocal, size, seed.x.mul(6.28).add(time.mul(seed.y.sub(0.5)).mul(14).mul(glowing.oneMinus())), velocity.mul(glowing.mul(2.2).add(1)))
    }
    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const at = landed(now).toVar()
        const velocity = at.sub(landed(past)).div(max(uDelta, 0.001)).toVar()
        const age = (uTime as any).sub(origin.w).div(launch.w).clamp(0, 1).toVar()
        const whole = floor(tone.w).toVar()
        const glowing = step(GLOWING - 0.5, whole)
        const kind = whole.sub(glowing.mul(GLOWING)).toVar()
        const alpha = fract(tone.w).mul(1.02)
        const light = air.key(at).mul(0.24).add(air.ambient().mul(0.95)).add(air.lamps(at).mul(0.25)).toVar()
        const heat = age.oneMinus().toVar()
        const twinkle = sin((uTime as any).mul(seed.w.mul(22).add(14)).add(seed.z.mul(40))).mul(0.3).add(0.8)
        const hot = tone.rgb.mul(mix(vec3(1, 0.42, 0.24), vec3(1), smoothstep(0.1, 0.75, heat))).mul(heat.pow(1.3)).mul(twinkle)
        dye.assign(vec4(mix(tone.rgb.mul(light), hot, glowing), alpha.mul(mix(smoothstep(1, 0.7, age), float(1), glowing))))
        cell.assign(vec3((mod as any)(kind, 4), floor(kind.div(4)), glowing))
        return spread(at, velocity, now)
      },
      () => {
        const before = landed(past).toVar()
        return spread(before, landed(now).sub(before).div(max(uDelta, 0.001)), past)
      }
    )
    material.colorNode = (Fn as any)(() => {
      const look = (texture as any)(sprites, cell.xy.add(uv()).div(4)).toVar()
      const alpha = look.r.mul(dye.a).toVar()
      const shine = look.g.mul(1.6).add(look.r.mul(look.r).mul(0.25)).toVar()
      Discard(mix(alpha, shine, cell.z).lessThan(0.03))
      const solid = vec4(dye.rgb.mul(look.g.mul(1.25).add(0.2)).mul(alpha), alpha)
      return mix(solid, vec4(dye.rgb.mul(shine), 0), cell.z)
    })()
    return staged(cards(this.#grains.count, this.#parts(this.#grains) as any, 73), material, 'bits', 5)
  }

  #write(ring: Ring, shot: Shot, time: number, code: number) {
    const at = ring.next()
    const { data } = ring
    data[at] = shot.x
    data[at + 1] = shot.y
    data[at + 2] = shot.z
    data[at + 3] = time
    data[at + 4] = shot.vx
    data[at + 5] = shot.vy
    data[at + 6] = shot.vz
    data[at + 7] = shot.life
    data[at + 8] = shot.from
    data[at + 9] = shot.to
    data[at + 10] = shot.drag
    data[at + 11] = shot.fall
    data[at + 12] = shot.r
    data[at + 13] = shot.g
    data[at + 14] = shot.b
    data[at + 15] = code
  }

  puff(shot: Shot, time: number) {
    this.#write(this.#clouds, shot, time, shot.alpha + (shot.glow ? 10 : 0))
    this.#cloudy = Math.max(this.#cloudy, time + shot.life)
  }

  bit(shot: Shot, time: number) {
    this.#write(this.#grains, shot, time, shot.cell + (shot.glow ? GLOWING : 0) + Math.min(0.98, shot.alpha))
    this.#grainy = Math.max(this.#grainy, time + shot.life)
  }

  update(time: number) {
    this.#clouds.flush()
    this.#grains.flush()
    this.puffs.visible = time < this.#cloudy
    this.bits.visible = time < this.#grainy
  }
}
