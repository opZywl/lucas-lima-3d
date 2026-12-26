import * as THREE from 'three/webgpu'
import { normalLocal, transformNormalToView } from 'three/tsl'
import type { Ctx } from '../core/context'
import { painted } from '../core/paint'
import { uDelta, uNight, uTime } from '../core/uniforms'
import { moving, seeded } from '../weather/air'
import { Ring } from '../weather/ring'
import { attribute, cameraPosition, cos, exp, faceDirection, float, max, mix, positionLocal, sin, smoothstep, step, varyingProperty, vec3 } from '../weather/tsl'
import { DRAG, SINK, landing, reachAt } from './paper'

const TONES = ['#ffbde7', '#ffbde7', '#eeff95', '#eeff95', '#84ffb5', '#84ffb5', '#9fdcff', '#ffc59b'].map((tone) => new THREE.Color(tone))
const STRIDE = 12
const POPS = [
  { wait: 0, side: 0, share: 0.4 },
  { wait: 0.13, side: 1, share: 0.3 },
  { wait: 0.26, side: -1, share: 0.3 }
]
const PIECES = 380
const FOLD = 0.2
const now = uTime as any
const past = now.sub(uDelta)

function sheet() {
  const corners = [
    [-0.5, 0, -0.5],
    [0, FOLD, -0.5],
    [0, FOLD, 0.5],
    [-0.5, 0, 0.5],
    [0.5, 0, -0.5],
    [0.5, 0, 0.5]
  ]
  const order = [0, 2, 1, 0, 3, 2, 1, 5, 4, 1, 2, 5]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => corners[i]), 3))
  geometry.computeVertexNormals()
  return geometry
}

const traits = () => ({ from: (attribute as any)('paperStart', 'vec4'), flight: (attribute as any)('paperFlight', 'vec4'), dye: (attribute as any)('paperDye', 'vec4') })

const turned = (point: any, angle: any, heading: any) => {
  const c = cos(angle)
  const s = sin(angle)
  const rolled = vec3(point.x, point.y.mul(c).sub(point.z.mul(s)), point.y.mul(s).add(point.z.mul(c)))
  const a = cos(heading)
  const b = sin(heading)
  return vec3(rolled.x.mul(a).add(rolled.z.mul(b)), rolled.y, rolled.z.mul(a).sub(rolled.x.mul(b)))
}

const pose = (time: any) => {
  const { from, flight, dye } = traits()
  const seed = dye.w
  const age = time.sub(from.w).toVar()
  const t = age.clamp(0, flight.w).toVar()
  const loose = smoothstep(flight.w, flight.w.sub(0.35).max(0), age).toVar()
  const pace = seed.mul(7.13).fract().mul(6).add(6)
  const roll = seed.mul(43).add(exp(t.mul(-0.9)).oneMinus().mul(pace).mul(1.9)).add(t.mul(2.2)).toVar()
  const flat = roll.div(Math.PI).round().mul(Math.PI)
  return { from, flight, seed, age, t, loose, roll: mix(flat, roll, loose), heading: seed.mul(91).add(t.mul(seed.mul(3.3).fract().sub(0.5)).mul(3)) }
}

const placed = (time: any) => {
  const { from, flight, seed, age, t, loose, roll, heading } = pose(time)
  const slid = exp(t.mul(-DRAG)).oneMinus().div(DRAG).toVar()
  const sway = smoothstep(0.4, 1.5, t)
  const beat = t.mul(seed.mul(1.9).add(2.6)).add(seed.mul(40))
  const spot = vec3(from.x.add(flight.x.mul(slid)).add(sin(beat).mul(sway).mul(0.34)), from.y.add(flight.y.add(SINK).mul(slid)).sub(t.mul(SINK)).add(cos(beat.mul(2)).mul(sway).mul(loose).mul(0.09)), from.z.add(flight.z.mul(slid)).add(cos(beat.mul(0.9)).mul(sway).mul(0.34))).toVar()
  const stay = flight.w.add(seed.mul(5.7).fract().mul(1.9)).add(1.1)
  const size = seed.mul(17.3).fract().mul(0.08).add(0.1).mul(smoothstep(0, 0.07, age)).mul(smoothstep(stay.add(0.45), stay, age)).mul(step(0, age))
  const clear = smoothstep(2.4, 8, (cameraPosition as any).sub(spot).length())
  return spot.add(turned((positionLocal as any).mul(vec3(1, 1, seed.mul(11.7).fract().mul(0.5).add(0.85))).mul(size).mul(clear), roll, heading))
}

export class Confetti {
  readonly mesh: THREE.Mesh
  readonly count: number
  calm = false
  #ctx: Ctx
  #ring: Ring
  #random = seeded(2207)
  #until = 0

  constructor(ctx: Ctx) {
    this.#ctx = ctx
    this.count = ctx.quality.tier === 'low' ? 800 : 1600
    const ring = (this.#ring = new Ring(this.count, STRIDE))
    for (let i = 0; i < this.count; i++) {
      const tone = TONES[i % TONES.length]
      ring.data[i * STRIDE + 3] = -1e4
      ring.data.set([tone.r, tone.g, tone.b, this.#random()], i * STRIDE + 8)
    }
    const base = sheet()
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', base.attributes.position)
    geometry.setAttribute('normal', base.attributes.normal)
    geometry.setAttribute('paperStart', ring.part(4, 0))
    geometry.setAttribute('paperFlight', ring.part(4, 4))
    geometry.setAttribute('paperDye', ring.part(4, 8))
    geometry.instanceCount = this.count
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9000)
    this.mesh = new THREE.Mesh(geometry, this.#material())
    this.mesh.name = 'confetti'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
  }

  #material() {
    const material: any = painted({ rough: 0.9 })
    material.name = 'confetti'
    material.side = THREE.DoubleSide
    const tone = varyingProperty('vec3', 'confettiTone') as any
    const facet = varyingProperty('vec3', 'confettiFacet') as any
    material.positionNode = moving(
      () => {
        const { roll, heading } = pose(now)
        tone.assign(traits().dye.rgb)
        facet.assign(turned(normalLocal as any, roll, heading))
        return placed(now)
      },
      () => placed(past)
    )
    const side = (faceDirection as any).toVar()
    const shade = vec3(tone).mul(mix(float(0.86), float(1), step(0, side)))
    material.colorNode = shade
    material.emissiveNode = shade.mul(mix(float(0.1), float(0.34), uNight as any))
    material.normalNode = (transformNormalToView as any)(facet).normalize().mul(side)
    return material
  }

  fire(at: THREE.Vector3, power = 1, drift?: THREE.Vector3) {
    const { ground } = this.#ctx
    const random = this.#random
    const { data } = this.#ring
    const time = uTime.value
    const total = Math.min(this.count, Math.max(24, Math.round(PIECES * Math.min(1.4, Math.max(0.1, power)) * (this.calm ? 0.22 : this.count / 1600))))
    const strong = 0.75 + Math.min(1.4, power) * 0.25
    const turnTo = random() * Math.PI * 2
    for (const pop of POPS) {
      const pieces = Math.round(total * pop.share)
      const x = at.x + Math.cos(turnTo) * pop.side * 1.7
      const z = at.z + Math.sin(turnTo) * pop.side * 1.7
      for (let i = 0; i < pieces; i++) {
        const slot = this.#ring.next()
        const angle = random() * Math.PI * 2
        const lean = Math.sqrt(random())
        const push = (0.55 + random() * 0.6) * strong
        const vx = Math.cos(angle) * lean * 9.5 * push + (drift?.x ?? 0)
        const vz = Math.sin(angle) * lean * 9.5 * push + (drift?.z ?? 0)
        const vy = (15.5 - lean * 6.5) * push * (this.calm ? 0.6 : 1)
        const px = x + Math.cos(angle) * 0.8
        const pz = z + Math.sin(angle) * 0.8
        const py = at.y + 0.2 + random() * 0.5
        const far = reachAt(1, 2.5)
        const floor = Math.max(ground.height(px + vx * far, pz + vz * far), ground.water(px + vx * far, pz + vz * far)) + 0.05
        const land = landing(py, vy, Math.min(floor, py + 3))
        data[slot] = px
        data[slot + 1] = py
        data[slot + 2] = pz
        data[slot + 3] = time + pop.wait + random() * 0.05
        data[slot + 4] = vx
        data[slot + 5] = vy
        data[slot + 6] = vz
        data[slot + 7] = land
        this.#until = Math.max(this.#until, time + pop.wait + land + 3.6)
      }
    }
  }

  update() {
    this.mesh.visible = uTime.value < this.#until
    if (this.mesh.visible) this.#ring.flush()
  }
}
