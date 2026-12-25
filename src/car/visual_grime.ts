import * as THREE from 'three/webgpu'
import { abs, cross, dFdx, dFdy, dot, exp, float, max, mix, normalView, normalize, positionView, pow, smoothstep, texture, uniform, vec3 } from 'three/tsl'
import type { Surface, WheelState } from '../types'

const MUD: Partial<Record<Surface, number>> = { mud: 0.075, dirt: 0.016, grass: 0.004, wetsand: 0.004 }
const SAND: Partial<Record<Surface, number>> = { sand: 0.045, wetsand: 0.02, dirt: 0.004 }
const SNOW: Partial<Record<Surface, number>> = { snow: 0.05, ice: 0.012 }

export const triplanar = (map: THREE.Texture, point: any, normal: any, scale: number) => {
  const raw = pow(abs(normal), vec3(4)).toVar()
  const share = raw.div(raw.x.add(raw.y).add(raw.z)).toVar()
  const at = point.mul(scale)
  return (texture as any)(map, at.zy).mul(share.x).add((texture as any)(map, at.xz).mul(share.y)).add((texture as any)(map, at.xy).mul(share.z))
}

export const embossed = (height: any, strength: any): any => {
  const surface = normalView as any
  const right: any = (dFdx as any)(positionView)
  const down: any = (dFdy as any)(positionView)
  const across = (cross as any)(down, surface)
  const along = (cross as any)(surface, right)
  const area = (dot as any)(right, across)
  const slope = area.sign().mul((dFdx as any)(height).mul(across).add((dFdy as any)(height).mul(along))).mul(strength)
  return (normalize as any)(area.abs().mul(surface).sub(slope))
}

const bump = (at: any, center: number, width: number) => exp(at.sub(center).div(width).pow(2).negate())

export interface Film {
  cover: any
  tone: any
  rough: any
  height: any
  smudge: any
  grain: any
  damp: any
}

export class Grime {
  readonly mud = uniform(0)
  readonly sand = uniform(0)
  readonly snow = uniform(0)
  readonly damp = uniform(0)
  #map: THREE.Texture

  constructor(map: THREE.Texture) {
    this.#map = map
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.colorSpace = THREE.NoColorSpace
  }

  body(point: any, normal: any, shade: any, open: any, simple = false): Film {
    const noise = (simple ? (texture as any)(this.#map, point.zy.add(point.xz.mul(0.37)).mul(0.8)) : triplanar(this.#map, point, normal, 0.8)).toVar()
    const low = smoothstep(1.02, 0.34, point.y)
    const flank = smoothstep(0.55, 0.8, abs(normal.x))
    const spray = bump(point.z, -0.62, 0.5).add(bump(point.z, 1.78, 0.4)).mul(smoothstep(1.3, 0.55, point.y)).mul(flank.mul(0.8).add(0.2))
    const tail = smoothstep(1.55, 1.9, point.z).mul(smoothstep(1.45, 0.6, point.y))
    const up = smoothstep(0.35, 0.85, normal.y)
    return this.#mix(noise, low, spray.add(tail.mul(0.75)), up, shade, open)
  }

  glass(point: any, normal: any, simple = false): Film {
    const film = this.body(point, normal, float(0.85), float(0.55), simple)
    const ends = smoothstep(0.55, 0.75, abs(normal.z)).toVar()
    const rim = smoothstep(1.47, 1.14, point.y).mul(0.58).add(smoothstep(0.26, 0.64, abs(point.x)).mul(ends).mul(0.5)).add(smoothstep(1.56, 1.66, point.y).mul(0.3))
    const frost = this.snow.mul(smoothstep(0.42, 0.98, rim.add(film.smudge.mul(0.42)).add(film.grain.sub(0.5).mul(0.34)))).toVar()
    const dust = this.sand.mul(0.34).add(this.mud.mul(0.26)).mul(film.smudge.mul(0.6).add(film.grain.mul(0.4))).mul(ends.mul(0.6).add(0.4))
    const cover = max(max(film.cover, frost), dust).toVar()
    const tone = mix(film.tone, vec3(0.8, 0.86, 0.95), frost.div(max(cover, 0.001)).clamp(0, 1))
    return { ...film, cover, tone, rough: mix(film.rough, float(0.62), frost) }
  }

  wheel(point: any, normal: any, shade: any, share: any): Film {
    const noise = triplanar(this.#map, point, normal, 1.6).toVar()
    const reach = point.yz.length()
    const tread = smoothstep(0.33, 0.41, reach)
    const rim = smoothstep(0.24, 0.05, reach).mul(0.35)
    return this.#mix(noise, tread.mul(0.55).add(0.28).add(rim).mul(share), tread.mul(0.55).mul(share), float(0.3), shade, float(0.55))
  }

  #mix(noise: any, low: any, spray: any, up: any, shade: any, open: any): Film {
    const { mud, sand, snow, damp } = this
    const cloud = noise.r
    const drops = noise.g
    const grain = noise.b
    const patch = cloud.mul(0.66).add(grain.mul(0.34)).toVar()
    const nook = shade.oneMinus()
    const mudReach = mud.mul(low.mul(0.95).add(spray.mul(0.85)).add(nook.mul(low).mul(0.35)).clamp(0, 1.2)).toVar()
    const caked = smoothstep(0, 0.17, mudReach.mul(1.18).sub(patch.oneMinus()))
    const thrown = smoothstep(0, 0.12, drops.sub(mudReach.mul(2.6).min(0.96).oneMinus())).mul(smoothstep(0.02, 0.12, mudReach))
    const mudCover = max(caked, thrown).toVar()
    const sandReach = sand.mul(low.mul(0.72).add(spray.mul(0.42)).add(up.mul(open).mul(0.42)).add(nook.mul(0.4)).add(0.1).clamp(0, 1.15))
    const sandCover = sandReach.mul(cloud.mul(0.42).add(grain.mul(0.38)).add(0.42)).clamp(0, 0.68).toVar()
    const laid = up.mul(open)
    const settled = smoothstep(0, 0.22, snow.mul(laid).mul(1.5).sub(patch.oneMinus()))
    const blown = snow.mul(low.mul(0.34).add(spray.mul(0.5)).add(nook.mul(low).mul(0.3))).mul(grain.mul(0.9).add(0.35)).clamp(0, 0.72)
    const snowCover = max(settled, blown).toVar()
    const mudTone = mix(vec3(0.062, 0.038, 0.021), vec3(0.215, 0.142, 0.085), smoothstep(0.3, 0.72, grain.mul(0.55).add(cloud.mul(0.45)))).mul(mix(float(1), float(0.48), damp))
    const sandTone = mix(vec3(0.56, 0.44, 0.29), vec3(0.76, 0.64, 0.46), grain)
    const snowTone = mix(vec3(0.7, 0.78, 0.9), vec3(0.94, 0.96, 0.99), smoothstep(0.2, 0.7, grain))
    const cover = max(max(mudCover, sandCover), snowCover).toVar()
    const tone = mix(mix(sandTone, mudTone, mudCover), snowTone, snowCover.div(max(cover, 0.001)).clamp(0, 1))
    const rough = mix(mix(float(0.93), float(0.36), damp.mul(0.8)), float(0.72), snowCover)
    const height = mudCover.mul(grain.mul(0.5).add(0.5)).mul(0.0026).add(settled.mul(0.006)).add(settled.mul(cloud).mul(0.004)).add(settled.mul(grain).mul(0.0005))
    return { cover, tone, rough, height, smudge: cloud, grain, damp: damp.mul(0.6) }
  }
}

export class DirtMeter {
  mud = 0
  sand = 0
  snow = 0
  damp = 0

  set(values: { mud?: number; sand?: number; snow?: number; damp?: number }) {
    Object.assign(this, values)
  }

  step(dt: number, wheels: WheelState[], pace: number, submerged: number, snowing: number, rain: number) {
    const drive = Math.min(1, pace / 9)
    let mud = 0
    let sand = 0
    let snow = 0
    let wash = submerged > 0.04 ? 1.1 : 0
    for (const wheel of wheels) {
      if (!wheel.contact) continue
      const stir = drive * (1 + wheel.slip * 1.6)
      mud += (MUD[wheel.surface] ?? 0) * stir
      sand += (SAND[wheel.surface] ?? 0) * stir
      snow += (SNOW[wheel.surface] ?? 0) * stir
      if (wheel.surface === 'water') wash = Math.max(wash, 0.55 * drive)
    }
    snow += snowing * 0.012
    const rinse = Math.exp(-dt * (wash + rain * 0.012))
    const melt = Math.exp(-dt * (snowing > 0.3 ? 0 : 0.045 + drive * 0.03))
    this.mud = Math.min(1, this.mud * rinse + mud * dt)
    this.sand = Math.min(1, this.sand * rinse * Math.exp(-dt * drive * (sand > 0 ? 0 : 0.012)) + sand * dt)
    const before = this.snow
    this.snow = Math.min(1, this.snow * rinse * melt + snow * dt)
    const thaw = Math.max(0, before - this.snow) * 3
    const target = wash > 0 ? 1 : Math.max(rain * 0.7, Math.min(0.5, thaw / Math.max(dt, 0.001)))
    this.damp += (target - this.damp) * (1 - Math.exp(-dt * (target > this.damp ? 6 : 0.09)))
  }
}
