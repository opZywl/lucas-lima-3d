import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, int, max, mix, modelViewMatrix, mrt, normalize, positionGeometry, positionPrevious, positionWorld, smoothstep, uv, varying, vec3, vec4, velocity } from 'three/tsl'
import spec from '@shared/car.json'
import type { Channel } from './visual_parts'
import { channelOf } from './visual_parts'

const RED = [1, 0.004, 0.004]
const AMBER = [1, 0.16, 0.002]
const WARM = [1, 0.93, 0.82]
const COOL = [0.93, 0.97, 1]

interface Halo {
  at: number[]
  aim: number[]
  size: number
  tint: number[]
  power: number
  channel: Channel
}

const { lights } = spec
const both = (points: number[][], rest: Omit<Halo, 'at'>): Halo[] => points.map((at) => ({ at, ...rest }))
const HALOS: Halo[] = [
  ...both(lights.head, { aim: [0, 0, -1], size: 0.85, tint: WARM, power: 0.02, channel: 'head' }),
  ...both(lights.tail, { aim: [0, 0, 1], size: 0.46, tint: RED, power: 0.36, channel: 'tail' }),
  ...both(lights.brake.slice(0, 2), { aim: [0, 0, 1], size: 0.82, tint: RED, power: 0.32, channel: 'brake' }),
  ...both(lights.brake.slice(2), { aim: [0, 0, 1], size: 0.5, tint: RED, power: 0.22, channel: 'brake' }),
  ...both(lights.reverse, { aim: [0, 0, 1], size: 0.6, tint: WARM, power: 0.045, channel: 'reverse' }),
  ...both([lights.blink.left[0], lights.blink.left[1]], { aim: [-0.6, 0, -0.8], size: 0.5, tint: AMBER, power: 0.2, channel: 'blink_l' }),
  ...both([lights.blink.right[0], lights.blink.right[1]], { aim: [0.6, 0, -0.8], size: 0.5, tint: AMBER, power: 0.2, channel: 'blink_r' }),
  ...both([lights.blink.left[2]], { aim: [-0.2, 0, 1], size: 0.6, tint: AMBER, power: 0.22, channel: 'blink_l' }),
  ...both([lights.blink.right[2]], { aim: [0.2, 0, 1], size: 0.6, tint: AMBER, power: 0.22, channel: 'blink_r' }),
  ...both([-0.36, 0, 0.36].map((x) => [x, 1.905, -0.52]), { aim: [0, 0, -1], size: 0.7, tint: COOL, power: 0.009, channel: 'bar' })
]

export const settled = (place: () => any): any =>
  (Fn as any)((_: any, builder: any) => {
    const spot = place().toVar()
    if (builder.needsPreviousData?.()) (positionPrevious as any).assign(spot)
    return spot
  })()

const still = (spot: any): any => {
  const motion = velocity as any
  const place = (vec4 as any)(spot, 1)
  const now = motion.currentProjectionMatrix.mul(cameraViewMatrix).mul(place)
  const before = motion.previousProjectionMatrix.mul(motion.previousCameraViewMatrix).mul(place)
  return (mrt as any)({ velocity: now.xy.div(now.w).sub(before.xy.div(before.w)).add(motion.mul(0)) })
}

export const groundMotion = () => still(positionWorld)

export const motionBehind = (ground: any) => {
  const eye = cameraPosition as any
  const ray = normalize((positionWorld as any).sub(eye)).toVar()
  const reach = eye.y.sub(ground).max(0.05).div(max(ray.y.negate(), 0.002)).min(600)
  return still(eye.add(ray.mul(reach)))
}

export const haloGeometry = () => {
  const count = HALOS.length
  const points = new Float32Array(count * 12)
  const normals = new Float32Array(count * 12)
  const corners = new Float32Array(count * 8)
  const glow = new Float32Array(count * 16)
  const size = new Float32Array(count * 4)
  const index: number[] = []
  HALOS.forEach((halo, i) => {
    const aim = new THREE.Vector3(...(halo.aim as [number, number, number])).normalize()
    for (let k = 0; k < 4; k++) {
      const v = i * 4 + k
      points.set(halo.at, v * 3)
      normals.set([aim.x, aim.y, aim.z], v * 3)
      corners.set([k === 0 || k === 3 ? -1 : 1, k < 2 ? -1 : 1], v * 2)
      glow.set([...halo.tint.map((value) => value * halo.power), channelOf(halo.channel)], v * 4)
      size[v] = halo.size
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(corners, 2))
  geometry.setAttribute('glow', new THREE.BufferAttribute(glow, 4))
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 4)
  return geometry
}

export const haloMaterial = (levels: any, night: any) => {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true })
  const glow = (attribute as any)('glow', 'vec4')
  const size = (attribute as any)('size', 'float')
  const aim = (attribute as any)('normal', 'vec3')
  const corner = uv() as any
  const center = (modelViewMatrix as any).mul((vec4 as any)(positionGeometry, 1)).xyz.toVar()
  const toward = normalize(center).negate()
  const facing = (modelViewMatrix as any).mul((vec4 as any)(aim, 0)).xyz.dot(toward)
  const level = levels.element((int as any)(glow.w.add(0.5))).mul(smoothstep(0, 0.65, facing)).toVar()
  const grown = size.mul(smoothstep(0, 0.02, level))
  const nearer = grown.mul(1.15).min(center.length().mul(0.45))
  const spot = center.add(toward.mul(nearer)).add((vec3 as any)(corner.mul(grown).mul(nearer.div(center.length()).oneMinus()), 0))
  material.vertexNode = (cameraProjectionMatrix as any).mul((vec4 as any)(spot, 1))
  const soft = corner.length().oneMinus().max(0).toVar()
  const shape = soft.pow(3.2).mul(0.42).add(soft.pow(12).mul(0.5))
  material.colorNode = (varying as any)(glow.rgb.mul(level)).mul(shape).mul((night as any).mul(0.8).add(0.2))
  return material
}

const SPAN = { x: 2.8, front: -4.2, back: 6.4 }

export const spillGeometry = () => {
  const depth = SPAN.back - SPAN.front
  return new THREE.PlaneGeometry(SPAN.x * 2, depth, 8, 14).rotateX(-Math.PI / 2).translate(0, 0, (SPAN.back + SPAN.front) / 2)
}

export const spillMaterial = (levels: any, strength: any, heightAt: (point: any) => any) => {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  const point = (varying as any)(positionGeometry)
  const from = (lamp: number[], spread: any) => {
    const away = point.xz.sub((vec3 as any)(lamp[0], lamp[2], 0).xy)
    const span = away.dot(away).add(lamp[1] * lamp[1])
    return spread(away).mul(lamp[1]).div(span.mul(span))
  }
  const behind = (away: any) => away.y.max(0)
  const around = (away: any) => away.length().mul(0.7).add(0.1)
  const level = (channel: Channel) => levels.element(channelOf(channel))
  const rear = from(lights.tail[0], behind).add(from(lights.tail[1], behind)).toVar()
  const red = rear.mul(level('tail').add(level('brake')))
  const white = rear.mul(level('reverse')).mul(0.34)
  const left = from(lights.blink.left[0], around).add(from(lights.blink.left[2], around)).mul(level('blink_l'))
  const right = from(lights.blink.right[0], around).add(from(lights.blink.right[2], around)).mul(level('blink_r'))
  const edge = smoothstep(SPAN.x, SPAN.x - 1, point.x.abs()).mul(smoothstep(SPAN.back, SPAN.back - 1.6, point.z)).mul(smoothstep(SPAN.front, SPAN.front + 1.2, point.z))
  const under = mix(1, 0.12, smoothstep(1.05, 0.8, point.x.abs()).mul(smoothstep(2.15, 1.7, point.z.abs())))
  material.colorNode = (vec3 as any)(...RED).mul(red).add((vec3 as any)(...WARM).mul(white)).add((vec3 as any)(...AMBER).mul(left.add(right)).mul(0.5)).mul(edge).mul(under).mul(strength)
  material.positionNode = settled(() => (vec3 as any)((positionGeometry as any).x, heightAt(positionGeometry).add(0.02), (positionGeometry as any).z))
  ;(material as any).mrtNode = groundMotion()
  return material
}
