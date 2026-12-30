import { DoubleSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry, type BufferGeometry } from 'three/webgpu'
import { Fn, attribute, cos, float, fract, frontFacing, mix, positionGeometry, sin, smoothstep, step, varying, vec2, vec3, uniform } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BufferAttribute, Color } from 'three/webgpu'
import { anchored } from './marks'
import type { Tone } from './tones'

const TURN = Math.PI * 2
export const TALL = 34

const layer = (index: number, around: number, up: number) => {
  const geometry = new PlaneGeometry(1, 1, around, up).translate(0.5, 0.5, 0)
  geometry.deleteAttribute('normal')
  const { count } = geometry.attributes.position
  geometry.setAttribute('layer', new BufferAttribute(new Float32Array(count).fill(index), 1))
  return geometry as BufferGeometry
}

export class Funnel {
  readonly mesh: Mesh
  readonly time = uniform(0)
  readonly grow = uniform(0)
  readonly dark = uniform(new Color())
  readonly middle = uniform(new Color())
  readonly light = uniform(new Color())

  constructor() {
    const geometry = mergeGeometries([layer(0, 26, 30), layer(1, 20, 24)])!
    const material = new MeshBasicNodeMaterial({ side: DoubleSide })
    const { time, grow } = this
    const which: any = attribute('layer', 'float')
    const own: any = varying(positionGeometry.xy as any)
    const kind: any = varying(which)
    material.positionNode = anchored(() => {
      const angle: any = positionGeometry.x.mul(TURN).sub((time as any).mul(mix(2.6, 1.7, which)))
      const h: any = positionGeometry.y.mul(grow)
      const wide = h.max(0).pow(1.55).mul(7.2).add(0.7).mul(mix(1, 0.62, which)).mul(sin(angle.mul(3).add(h.mul(14))).mul(0.06).add(1)).mul(mix(0.35, 1, grow as any))
      const bend = vec2(sin(h.mul(4.2).sub((time as any).mul(1.5))), cos(h.mul(3.4).sub((time as any).mul(1.2)))).mul(h.mul(3.1))
      return (vec3 as any)(cos(angle).mul(wide).add(bend.x), h.mul(TALL).add(0.1), sin(angle).mul(wide).add(bend.y))
    })
    const spiral: any = fract(own.x.mul(2).add(own.y.mul(6.4)).sub((time as any).mul(mix(0.62, 0.4, kind))))
    material.colorNode = (Fn as any)(() => {
      const light: any = sin(own.x.mul(TURN).sub((time as any).mul(mix(2.6, 1.7, kind))).add(0.8)).mul(0.5).add(0.5)
      const band = mix(mix(this.dark as any, this.middle as any, step(0.44, spiral)), this.light as any, step(0.74, spiral))
      const lit = mix(band.mul(0.72), band.mul(1.12), smoothstep(0.42, 0.52, light))
      return mix(lit.mul(0.62), lit, float((frontFacing as any).select(1, 0)).mul(kind.oneMinus().mul(0.35).add(0.65)))
    })()
    material.opacityNode = step(mix(0.25, 0.34, kind), spiral).mul(step(own.y, 0.985)) as any
    material.alphaTest = 0.5
    this.mesh = new Mesh(geometry, material)
    this.mesh.name = 'funnel'
    this.mesh.frustumCulled = false
  }

  paint(dark: Tone, middle: Tone, light: Tone) {
    this.dark.value.setRGB(...dark)
    this.middle.value.setRGB(...middle)
    this.light.value.setRGB(...light)
  }
}
