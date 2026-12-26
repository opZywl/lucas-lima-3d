import * as THREE from 'three/webgpu'
import * as nodes from 'three/tsl'
import type { Assets } from '../core/assets'
import { painted } from '../core/paint'
import type { Beat } from './beat'
import { COLOURS, FACTORY } from './palette'
import { Spring, clamp, ease, overshoot, smooth, unit } from './springs'

const { Fn, If, attribute, clamp: hold, cos, exp, float, int, mat3, max, mix, normalLocal, positionGeometry, sin, smoothstep, uniform, uniformArray, varying, vec3, vec4 } = nodes as any

const INKS = ['stripe_a', 'stripe_b', 'rope', 'cowl', 'dark', 'steel', 'cream', 'blade', 'wood']
const TONES = [FACTORY.trim, FACTORY.main, '#fff8f0', FACTORY.trim, COLOURS.dark, COLOURS.steel, COLOURS.white, COLOURS.gold, COLOURS.wood]
const ROUGH = [0.4, 0.4, 0.9, 0.42, 0.7, 0.45, 0.6, 0.4, 0.85]
const HINGE = new THREE.Vector3(0, 1.02, 2.62)
const SHAFT = new THREE.Vector3(0, 0, 2.86)
const HUB = new THREE.Vector3(0, -0.1, 3.02)
const OPEN = 0.9
const CLOSE = 0.55
const DROP = 0.32
const STOWED = -1.75
const RUDDER = 0.85
const WHIRL = 34

const pivoted = (out: THREE.Matrix4, { x, y, z }: THREE.Vector3) => {
  const e = out.elements
  e[12] = x - (e[0] * x + e[4] * y + e[8] * z)
  e[13] = y - (e[1] * x + e[5] * y + e[9] * z)
  e[14] = z - (e[2] * x + e[6] * y + e[10] * z)
  return out
}

function read(data: ArrayBuffer) {
  const [vertices, corners, unit] = new Uint32Array(data, 0, 3)
  let at = 16
  const lift = (count: number) => {
    const from = new Int16Array(data, at, count)
    at += count * 2
    return Float32Array.from(from, (value) => value / unit)
  }
  const place = lift(vertices * 3)
  const core = lift(vertices * 3)
  const flat = new Int8Array(data, at, vertices * 2)
  at += vertices * 2
  const mark = new Uint8Array(data.slice(at, at + vertices * 4))
  at += vertices * 4
  const normal = new Float32Array(vertices * 3)
  for (let i = 0; i < vertices; i++) {
    const x = flat[i * 2] / 127
    const z = flat[i * 2 + 1] / 127
    const y = 1 - Math.abs(x) - Math.abs(z)
    const fold = Math.max(0, -y)
    const nx = x - Math.sign(x) * fold
    const nz = z - Math.sign(z) * fold
    const size = Math.hypot(nx, y, nz)
    normal.set([nx / size, y / size, nz / size], i * 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  geometry.setAttribute('core', new THREE.BufferAttribute(core, 3))
  geometry.setAttribute('mark', new THREE.BufferAttribute(mark, 4, true))
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(data.slice(at, at + corners * 2)), 1))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0.2), 3.6)
  return geometry
}

export class Floats {
  readonly mesh: THREE.Mesh
  fold = 0
  open = 0
  #puff = uniform(0)
  #bounce = uniform(1)
  #press = uniform(0)
  #time = uniform(0)
  #motor = uniform(new THREE.Matrix4())
  #blade = uniform(new THREE.Matrix4())
  #tones = TONES.map((hex) => new THREE.Color(hex))
  #squash = new Spring(3.4, 0.17)
  #tilt = new Spring(2.6, 0.3)
  #whirl = 0
  #spin = 0
  #helm = 0
  #part = new THREE.Matrix4()

  static async create(assets: Assets) {
    return new Floats(read(await assets.binary('car/boat.bin')))
  }

  private constructor(geometry: THREE.BufferGeometry) {
    this.#tilt.reset(STOWED)
    this.mesh = new THREE.Mesh(geometry, this.#material())
    this.mesh.name = 'car_floats'
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.matrixAutoUpdate = false
  }

  #material() {
    const material: any = painted({})
    material.name = 'car floats'
    const mark = attribute('mark', 'vec4')
    const core = attribute('core', 'vec3')
    const ink = int(mark.x.mul(255).add(0.25))
    const role = mark.y.mul(255)
    material.positionNode = Fn(() => {
      const at = vec3(positionGeometry).toVar()
      If(role.greaterThan(0.5).and(role.lessThan(2.5)), () => {
        If(role.greaterThan(1.5), () => {
          at.assign(this.#blade.mul(vec4(at, 1)).xyz)
          normalLocal.assign(mat3(this.#blade).mul(normalLocal))
        })
        at.assign(this.#motor.mul(vec4(at, 1)).xyz)
        normalLocal.assign(mat3(this.#motor).mul(normalLocal))
      }).Else(() => {
        const own = hold(this.#puff.mul(1.5).sub(mark.w.mul(0.5)), 0, 1).toVar()
        const spring = float(1).sub(exp(own.mul(-5.5)).mul(cos(own.mul(10.5))))
        const limp = own.mul(own).mul(sin(mark.w.mul(31).add(this.#time.mul(44))).mul(own.oneMinus()).mul(0.55).add(1))
        const full = mix(limp, spring, this.#bounce).toVar()
        const heart = vec3(core).toVar()
        heart.xz.mulAssign(mix(float(0.7), float(1), smoothstep(0, 0.4, own)))
        const reach = at.sub(core).mul(full).toVar()
        reach.y.mulAssign(this.#press.mul(0.55).oneMinus())
        reach.xz.mulAssign(this.#press.mul(0.4).add(1))
        at.assign(heart.add(reach))
      })
      return at
    })()
    const tone = varying(uniformArray(this.#tones, 'color').element(ink))
    material.colorNode = tone
    material.roughnessNode = varying(uniformArray(ROUGH, 'float').element(ink))
    material.aoNode = varying(max(mark.z, 0.2))
    return material as THREE.Material
  }

  dress(main: string, trim: string) {
    this.#tones[0].set(trim)
    this.#tones[1].set(main)
    this.#tones[3].set(trim)
  }

  step(now: Beat, on: boolean) {
    const { dt, car, push, calm } = now
    const still = calm < 1
    this.open = clamp(this.open + (on ? dt / OPEN : -dt / CLOSE), 0, 1)
    const { open } = this
    this.mesh.visible = open > 0
    this.fold = smooth(open, 0, 0.5)
    if (!open) {
      this.#tilt.reset(STOWED)
      this.#whirl = 0
      return
    }
    this.#puff.value = unit((open - 0.1) / 0.9)
    this.#bounce.value += ((on ? 1 : 0) - this.#bounce.value) * ease(still ? 60 : 14, dt)
    this.#time.value = (this.#time.value + dt) % 100
    this.#squash.speed += clamp(push.y, -3, 6) * 0.7
    this.#squash.step(0, dt)
    this.#press.value = this.#squash.hold(-0.3, 0.5) * calm

    const down = on && open > DROP
    this.#tilt.step(down ? clamp(-now.car.speed * 0.004, -0.1, 0) : STOWED, dt)
    const size = overshoot((open - DROP) * 1.1)
    this.#helm += (-car.steer * 1.5 - this.#helm) * ease(12, dt)
    const motor = this.#motor.value.makeRotationX(this.#tilt.hold(STOWED - 0.2, 0.24)).scale(SIZE.setScalar(Math.max(0.0001, size)))
    pivoted(motor, HINGE)
    const helm = pivoted(this.#part.makeRotationY(clamp(this.#helm, -1, 1) * RUDDER), SHAFT)
    motor.multiply(helm)
    const wanted = down ? (car.reverse ? -1 : 1) * (0.12 + Math.max(car.throttle, car.brake * 0.6) * (car.boost ? 1.5 : 1)) : 0
    this.#whirl += (wanted - this.#whirl) * ease(5, dt)
    this.#spin = (this.#spin + this.#whirl * WHIRL * dt) % (Math.PI * 2)
    pivoted(this.#blade.value.makeRotationZ(-this.#spin), HUB)
  }

  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}

const SIZE = new THREE.Vector3()
