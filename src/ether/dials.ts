import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { shared, sharedArray } from '../core/uniforms.ts'

const { attribute, int, mix, vec3, vec4 } = tsl as any

export const RINGS = 8

const vectors = (count: number, make = () => new THREE.Vector4()) => sharedArray(Array.from({ length: count }, make)) as any

export const createDials = (bones: number) => ({
  bones: vectors(bones * 3),
  swell: shared(0) as any,
  blink: shared(0) as any,
  heart: shared(new THREE.Vector3()) as any,
  drift: shared(new THREE.Vector3()) as any,
  pulse: shared(new THREE.Vector4(9, 9, 9, 9)) as any,
  rings: vectors(RINGS, () => new THREE.Vector4(0, 0, 9, 0)),
  feet: vectors(4),
  mouth: shared(new THREE.Vector4(0, 0, 0, 9)) as any,
  gust: shared(new THREE.Vector3()) as any,
  shine: shared(1) as any,
  arch: shared(new THREE.Vector4(0, 0, 0, 1)) as any,
  flight: shared(99) as any,
  lively: shared(1) as any
})

export type Dials = ReturnType<typeof createDials>
export type Boned = Pick<Dials, 'bones'>

export const tint = (hex: string, gain = 1): any => {
  const { r, g, b } = new THREE.Color(hex)
  return vec3(r * gain, g * gain, b * gain)
}

export const airy = (name: string, glass: boolean) => {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: glass ? THREE.CustomBlending : THREE.AdditiveBlending })
  if (glass) Object.assign(material, { blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor })
  material.forceSinglePass = true
  material.name = glass ? `mirror ${name}` : name
  return { material, lit: (tone: any): any => vec4(tone, glass ? tone.r.max(tone.g).max(tone.b).min(1) : 1) }
}

export const carried = ({ bones }: Boned, skin: any = attribute('skin', 'vec4')) => {
  const [a, b] = [skin.x, skin.y].map((id) => int(id.mul(255).add(0.5)).mul(3).toVar())
  const rows = [0, 1, 2].map((r) => mix(bones.element(b.add(r)), bones.element(a.add(r)), skin.z).toVar()) as any[]
  return {
    point: (p: any): any => vec3(rows[0].dot(vec4(p, 1)), rows[1].dot(vec4(p, 1)), rows[2].dot(vec4(p, 1))),
    way: (n: any): any => vec3(rows[0].xyz.dot(n), rows[1].xyz.dot(n), rows[2].xyz.dot(n))
  }
}

export const single = ({ bones }: Boned, joint: any) => {
  const at = int(joint.w.add(0.5)).mul(3).toVar()
  const p = vec4(joint.xyz, 1).toVar()
  return vec3(...([0, 1, 2].map((r) => bones.element(at.add(r)).dot(p)) as [any, any, any])).toVar()
}
