import * as THREE from 'three/webgpu'
import table from '../shared/props.json'
import { createStage } from './stage.ts'

type Vec3 = [number, number, number]

interface Solid {
  shape: string
  at: Vec3
  half?: Vec3
  radius?: number
  height?: number
  quat?: [number, number, number, number]
}

interface Blank {
  center: Vec3
  normal: Vec3
  width: number
  height: number
  roll?: number
  tone?: string
}

interface Prop {
  pack: string
  node: string
  size: Vec3
  triangles: number
  center?: Vec3
  half?: Vec3
  parts?: Solid[]
  nets?: Solid[]
  blank?: Blank
  blanks?: Blank[]
}

const props = table as unknown as Record<string, Prop>
const query = new URLSearchParams(location.search)
const single = query.get('prop')
const wanted = single ? single.split(',') : (query.get('pack') ?? 'common').split(',')
const names = Object.keys(props).filter((name) => (single ? wanted.includes(name) : wanted.includes('all') || wanted.includes(props[name].pack)))
const from = Number(query.get('from') ?? 0)
const shown = names.slice(from, from + Number(query.get('count') ?? 60))
const real = query.get('real') === '1'
const stage = await createStage({ floor: 400, fov: 16 })
const { scene, camera, assets, sun } = stage

const CELL = 2
const AISLE = 3.05
const columns = Number(query.get('columns') ?? Math.ceil(Math.sqrt(shown.length * 1.55)))
const rows = Math.ceil(shown.length / columns)
const labels: { box: HTMLDivElement; at: THREE.Vector3 }[] = []

function outline({ shape, at, half, radius = 0.1, height = 0.1, quat }: Solid, color: number) {
  const geometry = shape === 'box' ? new THREE.BoxGeometry(...(half!.map((v) => v * 2) as Vec3)) : shape === 'ball' ? new THREE.SphereGeometry(radius, 16, 10) : new THREE.CylinderGeometry(radius, radius, height, 16)
  const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 1), new THREE.LineBasicNodeMaterial({ color }))
  lines.position.set(...at)
  if (quat) lines.quaternion.set(...quat)
  return lines
}

function writing({ center, normal, width, height, roll = 0, tone }: Blank, text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = Math.round((1024 * height) / width)
  const pen = canvas.getContext('2d')!
  pen.strokeStyle = pen.fillStyle = tone === 'dark' ? '#f4efe4' : '#1b1512'
  pen.lineWidth = 8
  pen.strokeRect(6, 6, canvas.width - 12, canvas.height - 12)
  const size = Math.min(canvas.height * 0.5, 190)
  pen.font = `700 ${size}px sans-serif`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width * 0.86)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardNodeMaterial({ map, transparent: true, roughness: 0.8 }))
  const out = new THREE.Vector3(...normal).normalize()
  plane.position.set(...center).addScaledVector(out, 0.004)
  plane.lookAt(plane.position.clone().add(out))
  plane.rotateZ(roll)
  return plane
}

let triangles = 0
for (const [i, name] of shown.entries()) {
  const prop = props[name]
  const { scene: pack } = await assets.gltf(`props/${prop.pack}.glb`)
  const node = pack.getObjectByName(prop.node)
  if (!node) throw new Error(`${name} nao esta no pacote ${prop.pack}`)
  const holder = new THREE.Group()
  const model = node.clone()
  model.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = mesh.receiveShadow = true
    triangles += mesh.geometry.index!.count / 3
  })
  holder.add(model)
  if (query.get('solid') === '1') {
    const own = prop.parts ?? [{ shape: 'box', at: prop.center!, half: prop.half! }]
    for (const solid of own) holder.add(outline(solid, 0xff2a5f))
    for (const net of prop.nets ?? []) holder.add(outline(net, 0x1fd0ff))
  }
  if (query.get('blank') === '1') (prop.blanks ?? (prop.blank ? [prop.blank] : [])).forEach((blank) => holder.add(writing(blank, 'LUCAS LIMA')))
  const [w, h, d] = prop.size
  const fit = real || single ? 1 : (CELL * 0.74) / Math.max(Math.hypot(w, d) * 0.86, h * 0.92)
  holder.scale.setScalar(fit)
  const column = i % columns
  const row = Math.floor(i / columns)
  const gap = single ? Math.max(...shown.map((other) => Math.hypot(props[other].size[0], props[other].size[2]))) * 1.15 : CELL
  holder.position.set((column - (Math.min(columns, shown.length) - 1) / 2) * gap, 0, (row - (rows - 1) / 2) * AISLE)
  holder.rotation.y = Number(query.get('yaw') ?? 2.55)
  scene.add(holder)
  if (query.get('label') === '0') continue
  const box = document.createElement('div')
  box.textContent = `${name}  ${prop.size.map((v) => v.toFixed(2)).join(' x ')} m  ${prop.triangles} t`
  box.style.cssText = 'position:absolute;transform:translate(-50%,0);font:10px/1.2 monospace;color:#141214;white-space:nowrap;pointer-events:none'
  if (query.get('night') === '1') box.style.color = '#f2f0ec'
  document.body.append(box)
  labels.push({ box, at: holder.position.clone().add(new THREE.Vector3(0, 0, CELL * 0.43)) })
}

const focus = new THREE.Vector3(0, 0.3, 0)
let span = Math.max(columns * CELL * 1.13, ((rows * AISLE * 0.56 + 0.6) * innerWidth) / innerHeight) * 1.02
let look = new THREE.Vector3(0, 0.62, 1)
if (single) {
  const tall = Math.max(...shown.map((name) => props[name].size[1]))
  const wide = shown.length * Math.max(...shown.map((name) => Math.hypot(props[name].size[0], props[name].size[2]))) * 1.15
  span = Math.max(wide, (tall * innerWidth) / innerHeight) * 1.12
  focus.y = tall * 0.46
  look = new THREE.Vector3(0, 0.3, 1)
}
const dir = query.get('dir')?.split(',').map(Number)
if (dir) look.set(dir[0], dir[1], dir[2])
if (query.get('focus')) focus.set(...(query.get('focus')!.split(',').map(Number) as Vec3))
span /= Number(query.get('zoom') ?? 1)
const distance = span / 2 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect)
if (!query.has('eye')) camera.position.copy(look.normalize().multiplyScalar(distance).add(focus))
if (!query.has('at')) camera.lookAt(focus)
camera.near = distance / 100
camera.far = distance * 30
camera.updateProjectionMatrix()
const reach = Math.max(span * 0.62, 1.2)
sun.position.set(-reach * 0.7, reach * 1.6, reach * 0.9)
Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.01, far: reach * 5 })
sun.shadow.normalBias = reach * 0.0012
sun.shadow.camera.updateProjectionMatrix()

const spot = new THREE.Vector3()
stage.onFrame(() => {
  for (const { box, at } of labels) {
    spot.copy(at).project(camera)
    box.style.left = `${((spot.x + 1) / 2) * innerWidth}px`
    box.style.top = `${((1 - spot.y) / 2) * innerHeight}px`
  }
})
Object.assign(window, { __props: { shown, triangles } })
await stage.start()
