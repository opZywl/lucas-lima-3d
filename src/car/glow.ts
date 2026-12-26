import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as nodes from 'three/tsl'
import { lampOf, type LampName } from './bones'
import { GLARE } from './lamps'
import { motionBehind } from './still'

const { abs, attribute, cameraProjectionMatrix, int, modelViewMatrix, normalView, normalize, positionGeometry, positionViewDirection, smoothstep, uv, varying, vec3, vec4 } = nodes as any

const WARM = [1, 0.74, 0.34]
const RED = [1, 0.06, 0.05]
const AMBER = [1, 0.4, 0.03]
const COOL = [1, 0.95, 0.85]

interface Halo {
  at: number[]
  aim: number[]
  size: number
  tint: number[]
  power: number
  lamp: LampName
}

const two = (at: number[], rest: Omit<Halo, 'at' | 'lamp'>, names: [LampName, LampName]): Halo[] => [-1, 1].map((side, i) => ({ ...rest, at: [at[0] * side, at[1], at[2]], aim: [rest.aim[0] * side, rest.aim[1], rest.aim[2]], lamp: names[i] }))

const HALOS: Halo[] = [
  ...two([0.51, 1, -1.84], { aim: [0, 0, -1], size: 0.5, tint: WARM, power: 0.17 }, ['head_l', 'head_r']),
  ...two([0.69, 0.99, 1.68], { aim: [0, 0, 1], size: 0.6, tint: RED, power: 0.22 }, ['tail', 'tail']),
  ...two([0.69, 1.12, 1.66], { aim: [0.25, 0, 1], size: 0.5, tint: AMBER, power: 0.15 }, ['blink_l', 'blink_r']),
  ...two([0.86, 1.05, -1.62], { aim: [0.6, 0, -0.8], size: 0.5, tint: AMBER, power: 0.15 }, ['blink_l', 'blink_r']),
  ...[-0.45, -0.15, 0.15, 0.45].map((x): Halo => ({ at: [x, 2.155, -0.78], aim: [0, 0, -1], size: 0.5, tint: COOL, power: 0.06, lamp: 'bar' }))
]

export const makeHalos = (levels: any, night: any) => {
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
      glow.set([...halo.tint.map((value) => value * halo.power), lampOf(halo.lamp)], v * 4)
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

  const material: any = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true })
  material.name = 'car halos'
  const lamp = attribute('glow', 'vec4')
  const corner = uv()
  const center = modelViewMatrix.mul(vec4(positionGeometry, 1)).xyz.toVar()
  const toward = normalize(center).negate()
  const facing = modelViewMatrix.mul(vec4(attribute('normal', 'vec3'), 0)).xyz.dot(toward)
  const level = levels.element(int(lamp.w.add(0.5))).sub(GLARE).max(0).mul(smoothstep(-0.05, 0.6, facing)).toVar()
  const grown = attribute('size', 'float').mul(smoothstep(0, 0.4, level).mul(0.45).add(0.55)).mul(smoothstep(0, 0.02, level))
  const nearer = grown.mul(1.15).min(center.length().mul(0.45))
  const spot = center.add(toward.mul(nearer)).add(vec3(corner.mul(grown).mul(nearer.div(center.length()).oneMinus()), 0))
  material.vertexNode = cameraProjectionMatrix.mul(vec4(spot, 1))
  const reach = corner.length().toVar()
  const shape = smoothstep(1, 0, reach).pow(2.4).mul(0.85).add(smoothstep(0.62, 0.5, reach).mul(0.12))
  material.colorNode = varying(lamp.rgb.mul(level)).mul(shape).mul(night.mul(0.75).add(0.25))
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'car_halos'
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  return mesh
}

export const makeCones = (haze: any, ground: any, moving: boolean) => {
  const height = 6.4
  const cone = new THREE.CylinderGeometry(0.15, 1.45, height, 28, 5, true).translate(0, -height / 2, 0).rotateX(Math.PI / 2 - 0.085)
  const pair = mergeGeometries([cone.clone().rotateY(0.045).translate(-0.51, 1, -1.84), cone.clone().rotateY(-0.045).translate(0.51, 1, -1.84)])
  cone.dispose()
  const lamps = new Float32Array(pair.getAttribute('position').count)
  lamps.fill(1, lamps.length / 2)
  pair.setAttribute('lamp', new THREE.BufferAttribute(lamps, 1))
  const material: any = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending })
  material.name = 'car cones'
  const along = uv().y.oneMinus().toVar()
  const facing = abs(normalView.dot(positionViewDirection))
  const level = varying(haze.x.mul(attribute('lamp', 'float').oneMinus()).add(haze.y.mul(attribute('lamp', 'float'))))
  material.colorNode = vec3(1, 0.84, 0.58)
  material.opacityNode = along.oneMinus().pow(1.35).mul(smoothstep(0, 0.02, along)).mul(smoothstep(0.02, 0.62, facing)).mul(level).mul(0.085)
  if (moving) material.mrtNode = motionBehind(ground)
  const mesh = new THREE.Mesh(pair, material)
  mesh.name = 'car_cones'
  mesh.renderOrder = 6
  mesh.frustumCulled = false
  return mesh
}
