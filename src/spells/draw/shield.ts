import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, IcosahedronGeometry, Mesh, MeshBasicNodeMaterial, Sphere, Vector3, Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import { sharedArray, uCar } from '../../core/uniforms.ts'
import { LASTS, TOUCHES, type Shell } from '../dome/shell.ts'
import { THIN, tint } from './tones.ts'

const { Fn, attribute, cameraPosition, distance, dot, exp, float, fwidth, max, min, mix, normalize, positionWorld, select, smoothstep, step, uniform, varying, varyingProperty, vec3, vec4 } = tsl as any

const DETAIL = 10
const SKIRT = -0.32
const RIM = 132
const BAND = 0.42
const LIFT = 0.1
const RING = 2
const NEAR = 5.4
const FRONT = 2.6
const FADE = 1.5
const WAVE = 1.7
const DAWN = vec3(...tint('#ff5f93'))
const DUSK = vec3(...tint('#a06bff'))
const PEACH = vec3(...tint('#ff9a62'))
const GOLD = vec3(...tint('#ffc957'))

export class Shield {
  readonly mesh: Mesh
  readonly #shell: Shell
  readonly #rows: Vector4[]
  readonly #veil = uniform(0)
  readonly #guest = uniform(1)

  constructor(shell: Shell, floor: (x: number, z: number) => number) {
    this.#shell = shell
    this.#rows = Array.from({ length: TOUCHES * 2 }, () => new Vector4())
    this.mesh = new Mesh(this.#weave(floor), this.#material())
    this.mesh.name = 'dome'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 5
  }

  get triangles() {
    return this.mesh.geometry.index!.count / 3
  }

  #weave(floor: (x: number, z: number) => number) {
    const { at, radius, height } = this.#shell
    const place: number[] = []
    const cells: [number[], number[], number[]] = [[], [], []]
    const share: number[] = []
    const index: number[] = []
    const ball = new IcosahedronGeometry(1, DETAIL)
    const { array, count } = ball.attributes.position
    const seat = (i: number) => {
      const [x, y, z] = [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]]
      if (y >= 0) return [at.x + x * radius, at.y + y * height, at.z + z * radius]
      const long = Math.hypot(x, z)
      return [at.x + (x / long) * radius, at.y + Math.asin(y) * radius, at.z + (z / long) * radius]
    }
    for (let i = 0; i < count; i += 3) {
      if (Math.max(array[i * 3 + 1], array[i * 3 + 4], array[i * 3 + 7]) < SKIRT) continue
      const corners = [seat(i), seat(i + 1), seat(i + 2)]
      for (let k = 0; k < 3; k++) {
        index.push(place.length / 3)
        place.push(...corners[k])
        share.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0)
        cells.forEach((cell, n) => cell.push(...corners[n]))
      }
    }
    ball.dispose()
    const first = place.length / 3
    for (let i = 0; i <= RIM; i++) {
      const angle = (i / RIM) * Math.PI * 2
      for (const side of [-1, 1]) {
        const x = at.x + Math.sin(angle) * (radius + side * BAND)
        const z = at.z + Math.cos(angle) * (radius + side * BAND)
        place.push(x, floor(x, z) + LIFT, z)
        share.push(RING, side, 0)
        for (const cell of cells) cell.push(x, floor(x, z), z)
      }
      if (i === RIM) continue
      const a = first + i * 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
    geometry.setAttribute('share', new BufferAttribute(new Float32Array(share), 3))
    cells.forEach((cell, n) => geometry.setAttribute(`cell${n}`, new BufferAttribute(new Float32Array(cell), 3)))
    geometry.setIndex(index)
    geometry.boundingSphere = new Sphere(new Vector3(at.x, at.y, at.z), Math.max(radius, height) + 4)
    return geometry
  }

  update(veil: number, guest: number) {
    this.#veil.value = veil
    this.#guest.value = guest
    this.mesh.visible = veil > 0
    this.#shell.touches.forEach(({ x, y, z, age, force, reach }, i) => {
      const live = age < LASTS
      this.#rows[i * 2].set(x, y, z, live ? force * Math.exp(-age * FADE) * Math.min(1, (LASTS - age) * 3) : 0)
      this.#rows[i * 2 + 1].set(reach * (1 - Math.exp(-age * FRONT)), 0, 0, 0)
    })
  }

  #material() {
    const rows = sharedArray(this.#rows) as any
    const { at, height } = this.#shell
    const lit = (spot: any) => {
      let sum = smoothstep(NEAR, 0.8, distance(spot, uCar as any)).mul(this.#guest)
      for (let i = 0; i < TOUCHES; i++) {
        const touch = rows.element(i * 2)
        const front = rows.element(i * 2 + 1).x
        const away = distance(spot, touch.xyz)
        const wave = away.sub(front).div(WAVE)
        sum = sum.add(exp(wave.mul(wave).negate()).add(smoothstep(front.add(1), front.sub(5), away).mul(0.32)).mul(touch.w))
      }
      return sum.min(1.6)
    }
    const levels = varyingProperty('vec3', 'v_dome_levels')
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, fog: false })
    material.name = 'dome'
    material.forceSinglePass = true
    material.positionNode = Fn(() => {
      levels.assign(vec3(...[0, 1, 2].map((n) => lit(attribute(`cell${n}`, 'vec3')))))
      return attribute('position', 'vec3')
    })()
    material.colorNode = Fn(() => {
      const share = varying(attribute('share', 'vec3')).toVar()
      const high = max(share.x, share.y, share.z).toVar()
      const low = min(share.x, share.y, share.z)
      const edge = high.sub(high.add(low).oneMinus()).toVar()
      const soft = fwidth(edge).clamp(0.004, 0.5).toVar()
      const level = select(share.x.greaterThanEqual(high), levels.x, select(share.y.greaterThanEqual(high), levels.y, levels.z)).toVar()
      const spot = positionWorld.sub(vec3(at.x, at.y, at.z)).toVar()
      const facing = dot(normalize(vec3(spot.x, spot.y.max(0), spot.z)), normalize(cameraPosition.sub(positionWorld))).abs()
      const rim = facing.oneMinus().clamp(0, 1).pow(3).toVar()
      const tall = spot.y.div(height).clamp(0, 1).toVar()
      const film = mix(DAWN, DUSK, smoothstep(0.1, 0.8, tall))
      const tone = mix(PEACH, GOLD, smoothstep(0, 0.6, tall)).toVar()
      const line = smoothstep(soft.add(0.05), 0.03, edge)
      const grown = level.clamp(0, 1).mul(0.84)
      const panel = smoothstep(grown, grown.sub(soft).sub(0.05), edge.oneMinus()).mul(step(0.02, level))
      const shell = film.mul(rim.mul(0.26).add(line.mul(rim).mul(0.3))).add(tone.mul(line.mul(1.25).add(panel.mul(0.42)).mul(level)))
      const across = share.y.abs()
      const band = tone.mul(smoothstep(1, 0.1, across)).mul(levels.x.mul(1.4).add(0.34))
      const glow = select(share.x.greaterThan(RING - 0.5), band, shell)
      return vec4(glow.mul(this.#veil).div(THIN), float(THIN))
    })()
    return material
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as { dispose(): void }).dispose()
  }
}
