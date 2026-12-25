import * as THREE from 'three/webgpu'
import { Vehicle } from '../src/physics/vehicle.ts'
import { Physics, type DynamicSpec, type StaticSpec, type SyncTarget } from '../src/physics/world.ts'
import type { Surface } from '../src/types.ts'
import { createGround, DYNAMICS, PLANS, sampleHeights, STATICS, TRACK } from './fisica.track.ts'
import { createStage } from './stage.ts'

const query = new URLSearchParams(location.search)
const plan = PLANS[query.get('auto') ?? '']
const until = Number(query.get('until') ?? 0)
const strobe = Number(query.get('strobe') ?? 0)
const view = query.get('view') ?? 'chase'

const stage = await createStage({ floor: 0, eye: [8, 5, 12], at: [0, 1, 0] })
const { scene, camera, events, car } = stage
const ground = createGround(TRACK, () => new THREE.Vector3())
Object.assign(stage.ground, ground)

const TINT: Record<Surface, number> = { asphalt: 0x4c4c50, stone: 0x9a958c, wood: 0x8a6239, metal: 0x8d9299, grass: 0x4f6b34, dirt: 0x7a5a3c, mud: 0x4d3b2a, sand: 0xcfb98a, wetsand: 0x9c8660, snow: 0xe6ebf2, ice: 0xa9d3e6, water: 0x2a6f8f }
const KIND: Record<string, number> = { wood: 0xa87642, plastic: 0xe9e9ec, ball: 0xd9482f, metal: 0x9aa0a6, stone: 0x8c8880 }

const physics = await Physics.create({ ground, events })
const terrain = sampleHeights(ground, TRACK.size, TRACK.cell)
physics.setTerrain(terrain)

const drawGround = () => {
  const { heights, columns, rows, sizeX, sizeZ } = terrain
  const geometry = new THREE.PlaneGeometry(sizeX, sizeZ, columns - 1, rows - 1).rotateX(-Math.PI / 2)
  const position = geometry.attributes.position
  const colors = new Float32Array(position.count * 3)
  const color = new THREE.Color()
  for (let i = 0; i < position.count; i++) {
    position.setY(i, heights[i])
    const x = position.getX(i)
    const z = position.getZ(i)
    const tile = (Math.floor(x / 5) + Math.floor(z / 5)) % 2 ? 0.88 : 1
    color.setHex(TINT[ground.surface(x, z)]).multiplyScalar(tile)
    color.toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.95 }))
  mesh.receiveShadow = true
  scene.add(mesh)
  const sea = new THREE.Mesh(new THREE.CircleGeometry(34, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: 0x1f6f94, roughness: 0.12, transparent: true, opacity: 0.72 }))
  sea.position.set(85, -0.5, 70)
  scene.add(sea)
}

const shapeOf = (spec: StaticSpec | DynamicSpec) => {
  if (spec.shape === 'box') return new THREE.BoxGeometry(spec.half![0] * 2, spec.half![1] * 2, spec.half![2] * 2)
  if (spec.shape === 'ball') return new THREE.SphereGeometry(spec.radius, 24, 16)
  if (spec.shape === 'cylinder') return new THREE.CylinderGeometry(spec.radius, spec.radius, spec.height, 20)
  const hull = new THREE.BufferGeometry()
  const [a, b, c, d, e, f, g, h] = Array.from({ length: 8 }, (_, i) => Array.from(spec.points!).slice(i * 3, i * 3 + 3))
  const quads = [[c, d, h, g], [e, g, h, f], [a, c, g, e], [b, f, h, d], [a, b, d, c]]
  hull.setAttribute('position', new THREE.Float32BufferAttribute(quads.flatMap(([p, q, r, s]) => [p, q, r, p, r, s].flat()), 3))
  hull.computeVertexNormals()
  return hull
}

drawGround()
physics.addStatics(STATICS)
for (const spec of STATICS) {
  const mesh = new THREE.Mesh(shapeOf(spec), new THREE.MeshStandardNodeMaterial({ color: TINT[spec.surface], roughness: 0.8, side: THREE.DoubleSide }))
  mesh.position.fromArray(spec.at as number[])
  if (spec.quat) mesh.quaternion.fromArray(spec.quat as number[])
  else mesh.rotation.y = spec.yaw ?? 0
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh)
}

const handles = physics.addDynamics(DYNAMICS)
const families = new Map<string, { mesh: THREE.InstancedMesh; target: SyncTarget }>()
DYNAMICS.forEach((spec, i) => {
  const key = `${spec.shape}|${spec.half ?? ''}|${spec.radius ?? ''}|${spec.impact}`
  if (families.has(key)) return
  const mine = DYNAMICS.flatMap((other, k) => (`${other.shape}|${other.half ?? ''}|${other.radius ?? ''}|${other.impact}` === key ? [handles[k]] : []))
  const mesh = new THREE.InstancedMesh(shapeOf(spec), new THREE.MeshStandardNodeMaterial({ color: KIND[spec.impact] ?? 0xffffff, roughness: 0.7 }), mine.length)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  scene.add(mesh)
  families.set(key, { mesh, target: { handles: mine, matrices: mesh.instanceMatrix.array } })
  void i
})

const buildCar = (color: number, opacity = 1) => {
  const root = new THREE.Group()
  const paint = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.35, metalness: 0.2, transparent: opacity < 1, opacity })
  const dark = new THREE.MeshStandardNodeMaterial({ color: 0x15161a, roughness: 0.4, transparent: opacity < 1, opacity })
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.62, 4.15), paint)
  lower.position.y = 0.8
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.62, 2.2), dark)
  cabin.position.set(0, 1.42, 0.25)
  const lights = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.05), new THREE.MeshStandardNodeMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2 }))
  lights.position.set(0, 0.95, -2.08)
  root.add(lower, cabin, lights)
  for (const mesh of [lower, cabin]) mesh.castShadow = mesh.receiveShadow = opacity === 1
  return root
}

const buildWheel = () => {
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 28).rotateZ(Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: 0x1a1a1c, roughness: 0.9 }))
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.6, 0.1), new THREE.MeshStandardNodeMaterial({ color: 0xc9ccd2, roughness: 0.4 }))
  tyre.castShadow = true
  tyre.add(bar)
  return tyre
}

const body = buildCar(0xb3201c)
const wheels = Array.from({ length: 4 }, buildWheel)
scene.add(body, ...wheels)

const start = plan?.from ?? { x: 0, z: 10, yaw: 0 }
const vehicle = new Vehicle(physics, car)
vehicle.respawn({ ...start, speed: (plan?.from.kmh ?? 0) / 3.6 })

physics.addWalkers(2)
const people = Array.from({ length: 2 }, () => {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 1.2, 6, 12), new THREE.MeshStandardNodeMaterial({ color: 0xd8b08a }))
  mesh.castShadow = true
  scene.add(mesh)
  return mesh
})
const stroll = (time: number) => {
  for (let i = 0; i < 2; i++) {
    const x = -12 + i * 3
    const z = 14 + Math.sin(time * 0.35 + i) * 5
    people[i].position.set(x, 0.87, z)
    physics.setWalker(i, x, 0, z)
  }
}

const log: { t: number; v: number; drift: number; yaw: number; y: number; slip: number; gear: number }[] = []
const impacts: string[] = []
events.on('impact', (hit) => impacts.push(`${hit.kind} ${hit.force.toFixed(2)}`))
events.on('splash', (hit) => impacts.push(`splash ${hit.force.toFixed(2)}`))

const keys = new Set<string>()
addEventListener('keydown', (e) => {
  keys.add(e.code)
  if (e.code === 'KeyR') vehicle.respawn(start)
  if (e.code === 'KeyT') vehicle.respawn({ x: car.position.x, z: car.position.z, y: car.position.y + 1, yaw: Math.atan2(-car.forward.x, -car.forward.z) })
  if (e.code === 'KeyO') physics.resetAll()
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault()
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => keys.clear())
const held = (...codes: string[]) => (codes.some((code) => keys.has(code)) ? 1 : 0)
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false }

let clock = 0
const drive = () => {
  if (plan) {
    const { x, z } = car.position
    vehicle.setInput({ ...idle, ...plan.drive(clock, vehicle.speed, x, z, Math.atan2(-car.forward.x, -car.forward.z)) })
  } else vehicle.setInput({ throttle: held('KeyW', 'ArrowUp'), brake: held('KeyS', 'ArrowDown'), steer: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'), handbrake: held('Space'), boost: !!held('ShiftLeft', 'ShiftRight') })
}

const ghosts: THREE.Object3D[] = []
let cost = 0
const advance = (dt: number) => {
  drive()
  stroll(clock)
  const before = performance.now()
  physics.update(dt)
  cost += (performance.now() - before - cost) * 0.05
  if (strobe && Math.floor(clock / strobe) !== Math.floor((clock + dt) / strobe)) {
    const ghost = buildCar(0x3f7fd0, 0.45)
    ghost.position.copy(car.position)
    ghost.quaternion.copy(car.quaternion)
    ghosts.push(ghost)
    scene.add(ghost)
  }
  clock += dt
  log.push({ t: clock, v: car.speed * 3.6, drift: (vehicle.drift * 180) / Math.PI, yaw: vehicle.yawRate, y: car.position.y, slip: Math.max(...car.wheels.map((wheel) => wheel.slip)), gear: car.gear })
  if (log.length > 900) log.shift()
}

const panel = document.createElement('canvas')
panel.width = 460
panel.height = 190
panel.style.cssText = 'position:fixed;left:12px;bottom:12px;width:460px;height:190px;background:#110f10e6;border-radius:12px'
document.body.append(panel)
const pen = panel.getContext('2d')!
const line = (pick: (row: (typeof log)[number]) => number, low: number, high: number, color: string) => {
  pen.strokeStyle = color
  pen.beginPath()
  log.slice(-600).forEach((row, i) => pen.lineTo(8 + (i * 444) / 600, 182 - ((pick(row) - low) / (high - low)) * 100))
  pen.stroke()
}
const draw = () => {
  pen.clearRect(0, 0, 460, 190)
  pen.font = '12px monospace'
  pen.fillStyle = '#fff'
  pen.fillText(`${(car.speed * 3.6).toFixed(0)} km/h  ${car.reverse ? 'R' : car.gear}  ${(car.rpm * 6500).toFixed(0)} rpm  load ${car.load.toFixed(2)}${car.boost ? '  BOOST' : ''}${car.airborne ? '  AIR' : ''}`, 10, 18)
  pen.fillStyle = '#a1a1aa'
  pen.fillText(`drift ${((vehicle.drift * 180) / Math.PI).toFixed(0)}  wet ${car.submerged.toFixed(2)}  awake ${physics.dynamics.awake}  ${cost.toFixed(2)} ms`, 10, 34)
  pen.fillText(impacts.slice(-3).join(', '), 10, 50)
  car.wheels.forEach((wheel, i) => {
    const x = 330 + (i % 2) * 62
    const y = 8 + Math.floor(i / 2) * 32
    pen.fillStyle = '#27272a'
    pen.fillRect(x, y, 56, 26)
    pen.fillStyle = wheel.contact ? '#fafafa' : '#52525b'
    pen.fillRect(x, y + 26 - wheel.compression * 26, 10, wheel.compression * 26)
    pen.fillStyle = `rgb(255 ${255 - wheel.slip * 200} ${255 - wheel.slip * 255})`
    pen.fillText(wheel.surface.slice(0, 5), x + 14, y + 17)
  })
  line((row) => row.v, 0, 180, '#fafafa')
  line((row) => row.drift, -90, 90, '#a855f7')
  line((row) => row.y, -3, 9, '#00c2ff')
}

const chase = new THREE.Vector3()
const look = new THREE.Vector3()
const follow = (dt: number) => {
  const side = view === 'side' ? [9, 2.2, 0.5] : view === 'top' ? [0.01, 26, 10] : view === 'front' ? [3, 2, -8] : [0, 3.1, 7.6]
  const heading = Math.atan2(-car.forward.x, -car.forward.z)
  chase.fromArray(side as [number, number, number]).applyAxisAngle(THREE.Object3D.DEFAULT_UP, view === 'top' ? 0 : heading).add(car.position)
  if (view === 'chase') chase.y = Math.max(chase.y, ground.height(chase.x, chase.z) + 1)
  camera.position.lerp(chase, dt === 0 ? 1 : 1 - Math.exp(-dt * 7))
  look.copy(car.position).setY(car.position.y + 1)
  camera.lookAt(look)
}

const show = () => {
  body.position.copy(car.position)
  body.quaternion.copy(car.quaternion)
  wheels.forEach((wheel, i) => {
    const state = car.wheels[i]
    wheel.position.copy(state.center)
    wheel.quaternion.copy(car.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-state.spin, state.steer, 0, 'YXZ')))
  })
  for (const { mesh, target } of families.values()) if (physics.sync(target)) mesh.instanceMatrix.needsUpdate = true
  stage.sun.position.set(car.position.x + 14, car.position.y + 22, car.position.z + 10)
  stage.sun.target.position.copy(car.position)
}

if (until) for (let i = 0; i < until * 60; i++) advance(1 / 60)
show()
if (!query.has('eye')) follow(0)
draw()

stage.onFrame(({ dt }) => {
  if (!until) advance(dt)
  show()
  if (!query.has('eye')) follow(until ? 0 : dt)
  draw()
})

Object.assign(window, { __car: car, __vehicle: vehicle, __physics: physics, __log: log, __impacts: impacts, __cost: () => cost })
await stage.start()
