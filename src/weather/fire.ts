import * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cameraPosition, clamp, cos, cross, floor, fract, length, max, mix, normalize, positionLocal, sin, smoothstep, sqrt, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { cards, moving, now, past, seedOf, staged, uBreeze, uCalm, uSteady, viewRight, viewUp, type Air } from './air'
import { tone } from './kits'

const ROOM = 96
const EMBERS = { low: 3, medium: 5, high: 6, ultra: 8 }
const ROWS = 5
const EMBER = 1.15
const FAR = 300

const strip = () => {
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let i = 0; i <= ROWS; i++) {
    const t = i / ROWS
    positions.push(-1, t, 0, 1, t, 0)
    uvs.push(0, t, 1, t)
    if (i < ROWS) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2)
  }
  return { positions, uvs, index }
}

const BANDS = [tone('#ff4a2b'), tone('#ff8a1f'), tone('#ffc42e'), tone('#fff3b8')].map(([r, g, b], i) => vec3(r, g, b).mul([1.15, 1.35, 1.6, 1.9][i]))

export class Fire {
  readonly flames: THREE.Mesh
  readonly embers: THREE.Mesh
  #places: THREE.InstancedBufferAttribute
  #looks: THREE.InstancedBufferAttribute
  #sources: THREE.InstancedBufferAttribute
  #sparks: number
  #fires = 0

  constructor(air: Air, noise: THREE.Texture) {
    this.#sparks = EMBERS[air.ctx.quality.tier]
    this.#places = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
    this.#looks = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 2), 2)
    this.#sources = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * this.#sparks * 4), 4)
    this.flames = this.#makeFlames(noise)
    this.embers = this.#makeEmbers()
  }

  #makeFlames(noise: THREE.Texture) {
    const geometry = new THREE.InstancedBufferGeometry()
    const { positions, uvs, index } = strip()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setAttribute('place', this.#places)
    geometry.setAttribute('look', this.#looks)
    geometry.setIndex(index)
    geometry.instanceCount = 0
    const place = (attribute as any)('place', 'vec4')
    const look = (attribute as any)('look', 'vec2')
    const phase = varyingProperty('float', 'flamePhase') as any
    const pace = mix(0.55, 1, uCalm)
    const bent = (time: any, keep: boolean) => {
      const h = positionLocal.y
      const at = place.xyz
      const flat = vec3((cameraPosition as any).x.sub(at.x), 0, (cameraPosition as any).z.sub(at.z)).toVar()
      const away = length(flat).toVar()
      const right = cross(vec3(0, 1, 0), flat.div(away.max(0.01))).toVar()
      const beat = sin(time.mul(6.1).mul(pace).add(look.y.mul(40))).toVar()
      const tall = place.w.mul(beat.mul(0.09).add(1)).mul(step(away, FAR))
      const wide = look.x.mul(beat.mul(-0.07).add(1)).mul(step(away, FAR))
      const sway = sin(time.mul(3.4).mul(pace).add(look.y.mul(30)).sub(h.mul(2.6))).mul(h).mul(place.w).mul(0.1)
      if (keep) phase.assign(look.y)
      return at.add(right.mul(positionLocal.x.mul(wide).add(sway))).add(vec3(0, h.mul(tall), 0)).add((uBreeze as any).mul(h.mul(h)).mul(place.w).mul(0.09))
    }
    const material: any = new THREE.NodeMaterial()
    material.lights = false
    material.fog = false
    material.positionNode = moving(() => bent(now, true), () => bent(past, false))
    material.colorNode = (Fn as any)(() => {
      const h = uv().y.toVar()
      const time = now.mul(pace)
      const x = uv().x.mul(2).sub(1).toVar()
      const waved = x.add(sin(h.mul(6.5).sub(time.mul(8.4)).add(phase.mul(50))).mul(h).mul(0.17)).add(sin(h.mul(11).sub(time.mul(12.6)).add(phase.mul(90))).mul(h).mul(0.08)).toVar()
      const lick = (texture as any)(noise, vec2(x.mul(0.11).add(phase), h.mul(0.13).sub(time.mul(0.2)))).r.sub(0.5).mul(2).toVar()
      const high = clamp(h.add(lick.mul(h).mul(h.oneMinus()).mul(1.9)), 0, 1).toVar()
      const belly = sqrt(clamp(h.mul(4.5).add(0.32), 0, 1)).mul(high.oneMinus().max(0).pow(0.8)).mul(0.92).toVar()
      const depth = belly.sub(waved.abs()).toVar()
      Discard(depth.lessThan(0.03))
      const heat = depth.mul(1.55).add(h.mul(-0.32)).add(0.12).toVar()
      const tones = mix(mix(mix(BANDS[0], BANDS[1], step(0.24, heat)), BANDS[2], step(0.46, heat)), BANDS[3], step(0.78, heat))
      return vec4(tones.mul(uSteady), 1)
    })()
    material.side = THREE.DoubleSide
    return staged(geometry, material, 'flames', 0)
  }

  #makeEmbers() {
    const source = (attribute as any)('source', 'vec4')
    const seed = seedOf()
    const heat = varyingProperty('float', 'emberHeat') as any
    const life = seed.x.mul(0.8).add(EMBER)
    const stand = (time: any, keep: boolean) => {
      const run = time.div(life).add(seed.y).toVar()
      const age = fract(run).toVar()
      const lap = floor(run).toVar()
      const luck = (k: number) => (fract as any)(sin(lap.mul(17.13).add(seed.z.mul(91.7)).add(k)).mul(24634.63))
      const size = source.w
      const angle = luck(1).mul(6.283)
      const s = age.mul(life).toVar()
      const rise = sqrt(size).mul(luck(3).mul(1.1).add(1.7)).mul(s).mul(age.mul(-0.25).add(1))
      const swing = vec3(sin(s.mul(5.1).add(luck(4).mul(40))), 0, cos(s.mul(4.3).add(luck(6).mul(50)))).mul(age.mul(size.mul(0.35).add(0.12)))
      const at = source.xyz.add(vec3(cos(angle), 0, sin(angle)).mul(luck(2).mul(0.3).mul(size))).add(vec3(0, rise.add(size.mul(0.5)), 0)).add(swing).add((uBreeze as any).mul(s.mul(age)).mul(0.6)).toVar()
      const away = length(at.sub(cameraPosition)).toVar()
      const wide = max(size.mul(0.045).add(0.02).mul(luck(5).mul(0.6).add(0.7)), away.mul(0.0014)).mul(smoothstep(0, 0.08, age)).mul(smoothstep(1, 0.5, age)).mul(smoothstep(110, 80, away))
      if (keep) heat.assign(age)
      const spin = s.mul(4).add(luck(7).mul(6.28)).toVar()
      const c = cos(spin)
      const d = sin(spin)
      return at.add(viewRight().mul(positionLocal.x.mul(c).sub(positionLocal.y.mul(d)).mul(wide))).add(viewUp().mul(positionLocal.x.mul(d).add(positionLocal.y.mul(c)).mul(wide)))
    }
    const material: any = new THREE.NodeMaterial()
    material.lights = false
    material.fog = false
    material.positionNode = moving(() => stand(now, true), () => stand(past, false))
    material.colorNode = (Fn as any)(() => {
      const p = uv().mul(2).sub(1).abs()
      Discard(max(p.x, p.y).add(p.x.mul(p.y).mul(0.5)).greaterThan(1))
      return vec4(mix(BANDS[2], BANDS[0], smoothstep(0.3, 0.7, heat)).mul(1.25).mul(uSteady), 1)
    })()
    const mesh = staged(cards(ROOM * this.#sparks, { source: this.#sources }, 59), material, 'embers', 0)
    ;(mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 0
    return mesh
  }

  add(at: THREE.Vector3, size: number, phase: number) {
    if (this.#fires >= ROOM) return
    const big = size > 0.95
    const height = size * (big ? 2.1 : 2.7)
    this.#places.setXYZW(this.#fires, at.x, at.y - size * 0.08, at.z, height)
    this.#looks.setXY(this.#fires, height * (big ? 0.46 : 0.36), phase)
    const first = this.#fires * this.#sparks
    for (let i = 0; i < this.#sparks; i++) this.#sources.setXYZW(first + i, at.x, at.y, at.z, size)
    this.#fires++
    this.#places.needsUpdate = this.#looks.needsUpdate = this.#sources.needsUpdate = true
    ;(this.flames.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#fires
    ;(this.embers.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#fires * this.#sparks
  }

  update() {
    this.flames.visible = this.embers.visible = this.#fires > 0
  }
}
