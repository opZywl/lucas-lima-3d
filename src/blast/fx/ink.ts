import * as THREE from 'three/webgpu'
import { vec3, uniform } from '../../weather/tsl'
import { uSteady } from '../../weather/air'

export const flatInk = (side: THREE.Side = THREE.FrontSide) => {
  const material: any = new THREE.NodeMaterial()
  material.lights = false
  material.fog = false
  material.side = side
  return material
}

export const lit = (tone: any, power: any = 1) => vec3(tone).mul(uSteady as any).mul(power)

export const ink = (hex: string) => uniform(new THREE.Color(hex)) as any

const probe = new THREE.Color()

export const toneOf = (hex: string): [number, number, number] => {
  probe.set(hex)
  return [probe.r, probe.g, probe.b]
}
