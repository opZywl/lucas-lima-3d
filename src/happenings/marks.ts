import { DoubleSide, DynamicDrawUsage, ExtrudeGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Shape, type BufferGeometry, type Material, type Object3D } from 'three/webgpu'
import { Fn, atan, attribute, cameraPosition, float, fract, length, max, mix, normalize, positionGeometry, positionPrevious, sin, smoothstep, step, uv, varying, varyingProperty, vec3, vec4 } from 'three/tsl'
import type { Engine } from '../core/engine'
import { painted } from '../core/paint'
import { uTime } from '../core/uniforms'
import { Crowd } from './crowd'
import { INK, type Tone } from './tones'

const ROOM = 48
const ARROWS = 24

export type MarkKind = 'ring' | 'shade' | 'tile'
const CODES: Record<MarkKind, number> = { ring: 0, shade: 1, tile: 2 }

export class Mark {
  on = false
  kind: MarkKind = 'ring'
  x = 0
  y = 0
  z = 0
  radius = 2
  fill = 0
  alpha = 1
  arrow = 0
  beam = 0
  turn = 0
  color: Tone = [1, 1, 1]

  set(values: Partial<Omit<Mark, 'set' | 'free'>>) {
    Object.assign(this, values)
    return this
  }

  free() {
    this.on = false
  }
}

export const anchored = (make: () => any) =>
  (Fn as any)((builder: any) => {
    const place = make().toVar()
    if (builder.needsPreviousData?.()) positionPrevious.assign(place)
    return place
  })()

const instanced = (source: BufferGeometry, parts: Record<string, InstancedBufferAttribute>, count: number) => {
  const geometry = new InstancedBufferGeometry()
  geometry.setIndex(source.index)
  for (const [name, value] of Object.entries(source.attributes)) geometry.setAttribute(name, value)
  for (const [name, value] of Object.entries(parts)) geometry.setAttribute(name, value)
  geometry.instanceCount = count
  return geometry
}

const arrow = () => {
  const shape = new Shape()
  shape.moveTo(0, 0)
  shape.lineTo(-0.5, 0.52)
  shape.lineTo(-0.22, 0.52)
  shape.lineTo(-0.2, 1.14)
  shape.lineTo(0.2, 1.14)
  shape.lineTo(0.22, 0.52)
  shape.lineTo(0.5, 0.52)
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelOffset: -0.04, bevelSegments: 3, curveSegments: 1 })
  geometry.translate(0, 0.1, -0.09)
  geometry.deleteAttribute('uv')
  return geometry
}

export class Marks {
  #engine: Engine
  #all: Mark[] = Array.from({ length: ROOM }, () => new Mark())
  #seat = new Float32Array(ROOM * 4)
  #look = new Float32Array(ROOM * 4)
  #form = new Float32Array(ROOM * 4)
  #tall = new Float32Array(ROOM)
  #parts: InstancedBufferAttribute[]
  #decals: Mesh
  #beams: Mesh
  #arrows: Crowd
  #time = 0
  #empty = false

  constructor(engine: Engine) {
    this.#engine = engine
    this.#parts = [this.#seat, this.#look, this.#form].map((data) => {
      const part = new InstancedBufferAttribute(data, 4)
      part.setUsage(DynamicDrawUsage)
      return part
    })
    const tall = new InstancedBufferAttribute(this.#tall, 1)
    tall.setUsage(DynamicDrawUsage)
    this.#parts.push(tall)
    const [seat, look, form] = this.#parts
    const flat = new PlaneGeometry(2, 2, 10, 10).rotateX(-Math.PI / 2)
    flat.deleteAttribute('normal')
    const wall = new PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0)
    wall.deleteAttribute('normal')
    this.#decals = this.#mesh(instanced(flat, { seat, look, form }, ROOM), this.#ground(), 'marks', 2)
    this.#beams = this.#mesh(instanced(wall, { seat, look, tall }, ROOM), this.#beam(), 'beams', 6)
    const solid = painted({ rough: 0.5 })
    solid.emissiveNode = (varyingProperty as any)('vec3', 'vInstanceColor').mul(0.5)
    this.#arrows = new Crowd('arrows', arrow(), solid, ARROWS, { tinted: true })
  }

  #mesh(geometry: BufferGeometry, material: Material, name: string, order: number) {
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = order
    return mesh
  }

  async enter(enter: (object: Object3D) => Promise<void>) {
    await Promise.all([this.#decals, this.#beams, this.#arrows.mesh].map(enter))
    this.#hide()
  }

  #hide() {
    this.#decals.visible = this.#beams.visible = this.#arrows.mesh.visible = false
    this.#empty = true
  }

  #ground() {
    const { maps } = this.#engine
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 })
    const seat: any = attribute('seat', 'vec4')
    const look: any = varying(attribute('look', 'vec4') as any)
    const form: any = varying(attribute('form', 'vec4') as any)
    const own: any = attribute('form', 'vec4')
    const corner: any = varying(positionGeometry.xz as any)
    material.positionNode = anchored(() => {
      const c = own.z.cos()
      const s = own.z.sin()
      const at: any = positionGeometry.xz.mul(seat.w)
      const spun = vec3(at.x.mul(c).sub(at.y.mul(s)), 0, at.x.mul(s).add(at.y.mul(c)))
      const place = spun.add(seat.xyz).toVar()
      const earth = (maps.heightAt as any)(place.xz).add(own.w.abs()).toVar()
      place.y.assign(mix(max(seat.y, earth), earth, step(0, own.w)).add(0.09))
      return place
    })
    material.colorNode = (Fn as any)(() => {
      const away = length(corner).toVar()
      const soft = float(0.03)
      const band = (from: number, to: number) => smoothstep(from, float(from).add(soft), away).mul(smoothstep(to, float(to).sub(soft), away))
      const angle: any = (atan as any)(corner.y, corner.x).div(Math.PI * 2)
      const dashes = smoothstep(0.33, 0.29, fract(angle.mul(9).add(uTime.mul(0.35))).sub(0.5).abs())
      const outer = band(0.84, 0.99)
      const inner = band(0.62, 0.72).mul(dashes)
      const disc = smoothstep(form.y.max(0.001), form.y.sub(soft).max(0), away).mul(step(0.01, form.y)).mul(0.5)
      const ring = max(max(outer, inner.mul(0.85)), disc)
      const shade = smoothstep(0.98, 0.62, away)
      const box = max(corner.x.abs(), corner.y.abs()).toVar()
      const round = length(max(corner.abs().sub(0.72), 0)).toVar()
      const slab = smoothstep(0.25, 0.22, round)
      const live = smoothstep(0.3, 0.9, form.y)
      const core = smoothstep(0.94, 0.3, box).mul(form.y)
      const rim = smoothstep(0.1, 0.13, round).mul(live)
      const tile = slab.mul(mix(float(0.6), float(1), live))
      const glass = mix(look.rgb.mul(core.mul(0.5).add(0.75)), vec3(...INK), rim)
      const kind = form.x
      const alpha = kind.lessThan(0.5).select(ring, kind.lessThan(1.5).select(shade, tile))
      return vec4(kind.greaterThan(1.5).select(glass, look.rgb), alpha.mul(look.a))
    })()
    return material
  }

  #beam() {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide, forceSinglePass: true })
    const seat: any = attribute('seat', 'vec4')
    const look: any = varying(attribute('look', 'vec4') as any)
    const tall: any = attribute('tall', 'float')
    material.positionNode = anchored(() => {
      const gap: any = cameraPosition.sub(seat.xyz)
      const side = normalize(vec3(gap.z, 0, gap.x.negate()))
      const wide = float(0.9).add(length(gap.xz).mul(0.008)).mul(step(0.01, tall))
      return seat.xyz.add(side.mul(positionGeometry.x.mul(wide))).add((vec3 as any)(0, positionGeometry.y.mul(tall).sub(0.3), 0))
    })
    material.colorNode = (Fn as any)(() => {
      const at: any = uv()
      const across = at.x.sub(0.5).mul(2).abs().oneMinus()
      const core = across.max(0).pow(2.2)
      const fade = at.y.oneMinus().max(0).pow(1.5)
      const wave = sin(at.y.mul(26).sub(uTime.mul(5))).mul(0.16).add(0.84)
      return vec4(look.rgb.mul(core.mul(0.35).add(0.9)), core.mul(fade).mul(wave).mul(look.a).mul(0.85))
    })()
    return material
  }

  take(): Mark | null {
    const mark = this.#all.find((item) => !item.on)
    if (!mark) return null
    return mark.set({ on: true, kind: 'ring', x: 0, y: 0, z: 0, radius: 2, fill: 0, alpha: 1, arrow: 0, beam: 0, turn: 0, color: [1, 1, 1] })
  }

  clear() {
    for (const mark of this.#all) mark.on = false
  }

  step(dt: number) {
    this.#time += dt
    if (!this.#all.some((mark) => mark.on)) {
      if (!this.#empty) this.#hide()
      return
    }
    this.#empty = false
    const { ground, camera, car } = this.#engine.ctx
    let count = 0
    let arrows = 0
    let beams = false
    for (const mark of this.#all) {
      if (!mark.on) continue
      const i = count++ * 4
      const [r, g, b] = mark.color
      const lift = mark.y - ground.height(mark.x, mark.z)
      this.#seat[i] = mark.x
      this.#seat[i + 1] = mark.y
      this.#seat[i + 2] = mark.z
      this.#seat[i + 3] = mark.radius
      this.#look[i] = r
      this.#look[i + 1] = g
      this.#look[i + 2] = b
      this.#look[i + 3] = mark.alpha
      this.#form[i] = CODES[mark.kind]
      this.#form[i + 1] = mark.fill
      this.#form[i + 2] = mark.turn
      this.#form[i + 3] = lift < 0.35 ? Math.max(0.0001, lift) : -0.0001
      this.#tall[i / 4] = mark.beam
      if (mark.beam > 0) beams = true
      const clear = Math.min(1, Math.max(0, (Math.hypot(car.position.x - mark.x, car.position.z - mark.z) - 3.5) / 3.5))
      if (mark.arrow <= 0 || clear <= 0.02 || arrows >= ARROWS) continue
      const beat = this.#time * 5.2 + mark.x
      const hop = Math.abs(Math.sin(beat))
      const squash = 1 - Math.max(0, 0.3 - hop) * 0.9
      const away = Math.hypot(camera.position.x - mark.x, camera.position.z - mark.z)
      const size = (1.05 + Math.min(2.2, away * 0.016)) * clear
      const yaw = Math.atan2(camera.position.x - mark.x, camera.position.z - mark.z)
      const wide = (2 - squash) * size
      this.#arrows.turn(arrows, mark.x, mark.y + mark.arrow + hop * 0.6 * size, mark.z, yaw, wide, squash * size, wide)
      this.#arrows.tint(arrows++, r, g, b)
    }
    for (let i = arrows; i < ARROWS; i++) this.#arrows.hide(i)
    this.#arrows.commit()
    this.#arrows.mesh.visible = arrows > 0
    for (const part of this.#parts) part.needsUpdate = true
    ;(this.#decals.geometry as InstancedBufferGeometry).instanceCount = count
    ;(this.#beams.geometry as InstancedBufferGeometry).instanceCount = count
    this.#decals.visible = true
    this.#beams.visible = beams
  }
}
