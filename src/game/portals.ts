import * as THREE from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, float, fract, fwidth, length, max, mix, positionWorld, smoothstep, step, uv, varying, vec3, vec4, uniform } from 'three/tsl'
import { uTime } from '../core/uniforms'
import { painted } from '../core/paint'
import type { Gate } from './gate'
import { Spring } from './spring'

const SPAN = 9.6
const HEIGHT = 5
const CORNER = 1.7
const THICK = 0.46
const STRIPES = 15
const POP = 0.3

interface Look {
  gate: Gate | null
  size: Spring
  main: Spring
  burst: number
}

const col = (hex: string) => {
  const { r, g, b } = new THREE.Color(hex)
  return vec3(r, g, b)
}

function archGeometry() {
  const half = SPAN / 2 + THICK * 0.6
  const points: THREE.Vector3[] = []
  for (let i = 0; i <= 4; i++) points.push(new THREE.Vector3(-half, -1 + ((HEIGHT - CORNER + 1) * i) / 4, 0))
  for (let i = 1; i <= 6; i++) {
    const turn = (i / 6) * (Math.PI / 2)
    points.push(new THREE.Vector3(-half + CORNER * (1 - Math.cos(turn)), HEIGHT - CORNER + CORNER * Math.sin(turn), 0))
  }
  const left = points.map((p) => p.clone())
  for (let i = 1; i < 6; i++) points.push(new THREE.Vector3(-half + CORNER + ((half - CORNER) * 2 * i) / 6, HEIGHT, 0))
  for (const p of left.reverse()) points.push(new THREE.Vector3(-p.x, p.y, 0))
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
  return new THREE.TubeGeometry(curve, 72, THICK, 12, false)
}

export class Portals {
  readonly mesh = new THREE.Group()
  still = false
  bare: Gate | null = null
  #arch: THREE.InstancedMesh
  #film: THREE.InstancedMesh
  #tints = new Float32Array(4)
  #tint: THREE.InstancedBufferAttribute
  #scroll = uniform(0)
  #looks: Look[] = [0, 1].map(() => ({ gate: null, size: new Spring(0, 150, 10), main: new Spring(0, 120, 11), burst: 0 }))
  #matrix = new THREE.Matrix4()
  #turn = new THREE.Quaternion()
  #at = new THREE.Vector3()
  #scale = new THREE.Vector3()
  #up = new THREE.Vector3(0, 1, 0)

  constructor() {
    this.#tint = new THREE.InstancedBufferAttribute(this.#tints, 2)
    this.#tint.setUsage(THREE.DynamicDrawUsage)
    const arch = archGeometry()
    const film = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
    arch.setAttribute('gateLook', this.#tint)
    film.setAttribute('gateLook', this.#tint)
    this.#arch = new THREE.InstancedMesh(arch, this.#balloon(), 2)
    this.#film = new THREE.InstancedMesh(film, this.#curtain(), 2)
    this.#arch.castShadow = true
    this.#film.renderOrder = 4
    this.mesh.name = 'portals'
    this.mesh.add(this.#arch, this.#film)
    for (const mesh of [this.#arch, this.#film]) {
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      for (let i = 0; i < 2; i++) mesh.setMatrixAt(i, this.#matrix.makeScale(0, 0, 0))
    }
    this.#arch.name = 'gates'
    this.#film.name = 'curtains'
    this.mesh.visible = false
  }

  #balloon() {
    const material: any = painted({ rough: 0.55 })
    material.name = 'gate'
    const look: any = varying(attribute('gateLook', 'vec2') as any)
    const tone = (Fn as any)(() => {
      const band = fract(uv().x.mul(STRIPES).sub(this.#scroll)).toVar()
      const edge = max(fwidth(uv().x.mul(STRIPES)), 0.001).toVar()
      const white = smoothstep(edge.negate(), edge, band.sub(0.5)).mul(smoothstep(edge.negate(), edge, float(1).sub(band)))
      const body = mix(col('#3fb9ff'), col('#ff3f86'), look.x)
      return mix(body, col('#fff6e6'), white.mul(mix(float(0.55), float(1), look.x)))
    })().toVar()
    material.colorNode = tone
    material.emissiveNode = tone.mul(mix(float(0.05), float(0.22), look.x))
    return material
  }

  #curtain() {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
    material.name = 'curtain'
    const look: any = varying(attribute('gateLook', 'vec2') as any)
    const shade = (Fn as any)(() => {
      const at = uv().toVar()
      const aside = abs(at.x.sub(0.5)).mul(2).toVar()
      const row = at.y.mul(2.6).add(aside.mul(0.75)).sub(this.#scroll.mul(0.9)).toVar()
      const beat = fract(row).toVar()
      const wide = max(fwidth(row), 0.002).toVar()
      const arrow = smoothstep(wide.negate(), wide, beat.sub(0.62)).mul(smoothstep(wide.negate(), wide, float(1).sub(beat))).mul(step(aside, 0.62)).mul(smoothstep(0.02, 0.12, at.y)).mul(smoothstep(0.98, 0.86, at.y))
      const near = smoothstep(7, 18, length(cameraPosition.sub(positionWorld)))
      const alpha = arrow.mul(0.62).add(0.15).mul(look.y).mul(near)
      return (vec4 as any)(mix(col('#ff7fb0'), vec3(1), arrow), alpha)
    })().toVar()
    material.colorNode = shade.rgb
    material.opacityNode = shade.a
    return material
  }

  burst() {
    const [first, second] = this.#looks
    second.gate = first.gate
    second.size.rest(1)
    second.main.rest(1)
    second.burst = POP
    first.gate = null
    first.size.rest(0)
  }

  show(next: Gate | null, after: Gate | null, dt: number) {
    const [first, second] = this.#looks
    if (next !== first.gate && next) {
      first.gate = next
      first.size.rest(0)
      first.main.rest(0)
    }
    if (second.burst <= 0 && second.gate !== after) {
      second.gate = after
      second.size.rest(0)
      second.main.rest(0)
    }
    this.#scroll.value += dt * 0.9
    let shown = false
    this.#looks.forEach((look, i) => {
      const gone = i === 0 ? !next : !after && look.burst <= 0
      let size = Math.max(0, look.size.step(gone ? 0 : 1, dt))
      let veil = size
      if (look.burst > 0) {
        look.burst = Math.max(0, look.burst - dt)
        const age = 1 - look.burst / POP
        size = age < 0.45 ? 1 + Math.sin((age / 0.45) * (Math.PI / 2)) * (this.still ? 0.04 : 0.24) : (this.still ? 1.04 : 1.24) * (1 - ((age - 0.45) / 0.55) ** 2)
        veil = (1 - age) * 0.4
        if (look.burst <= 0) {
          look.gate = null
          look.size.rest(0)
          size = 0
        }
      }
      const main = look.main.step(i === 0 || look.burst > 0 ? 1 : 0, dt)
      const { gate } = look
      if (!gate || size < 0.01) {
        if (gone) look.gate = null
        this.#matrix.makeScale(0, 0, 0)
        this.#arch.setMatrixAt(i, this.#matrix)
        this.#film.setMatrixAt(i, this.#matrix)
        return
      }
      shown = true
      const bare = gate === this.bare
      const breath = this.still ? 0 : Math.sin(uTime.value * 3.1 + i) * 0.018
      this.#at.set(gate.at.x, gate.at.y, gate.at.z)
      this.#turn.setFromAxisAngle(this.#up, gate.yaw)
      const tall = bare ? gate.height / HEIGHT : 1
      this.#scale.set((gate.width / SPAN) * (0.55 + 0.45 * size), Math.max(0.001, size) * (1 + breath), Math.min(1.3, 0.3 + 0.7 * size) * (1 - breath))
      this.#arch.setMatrixAt(i, bare ? this.#matrix.makeScale(0, 0, 0) : this.#matrix.compose(this.#at, this.#turn, this.#scale))
      this.#scale.set(gate.width * (0.55 + 0.45 * Math.min(1, size)), HEIGHT * tall * Math.max(0.001, Math.min(1, size)) * 0.98, 1)
      this.#film.setMatrixAt(i, this.#matrix.compose(this.#at, this.#turn, this.#scale))
      this.#tints[i * 2] = main
      this.#tints[i * 2 + 1] = Math.min(1, veil) * (i === 0 || look.burst > 0 ? 1 : 0)
    })
    this.mesh.visible = shown
    if (!shown) return
    this.#arch.instanceMatrix.needsUpdate = true
    this.#film.instanceMatrix.needsUpdate = true
    this.#tint.needsUpdate = true
  }
}
