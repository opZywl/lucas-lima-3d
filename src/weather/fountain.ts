import * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cameraPosition, cross, dot, float, fract, fwidth, length, max, mix, normalize, positionLocal, sin, smoothstep, step, transformNormalToView, varyingProperty, vec3, vec4 } from './tsl'
import { cards, moving, now, past, seeded, seedOf, staged, type Air } from './air'
import { AQUA, DEEP, luck, PALE, WHITE } from './pour'
import { alive, pop, puffy } from './puffy'

const INNER = 5
const OUTER = 9
const JETS = INNER + OUTER
const ROOM = 4
const BALLS = { low: 14, medium: 27, high: 36, ultra: 45 }
const GRAVITY = 9.81
const ROWS = 16
const SIDES = 8

export interface FountainSpec {
  at: THREE.Vector3
  height: number
  radius: number
  basin: number
}

export class Fountains {
  readonly jets: THREE.Mesh
  readonly drops: THREE.Mesh
  readonly pools: THREE.Mesh
  #roots = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * JETS * 4), 4)
  #thrusts = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * JETS * 4), 4)
  #basins = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #begins: THREE.InstancedBufferAttribute
  #heads: THREE.InstancedBufferAttribute
  #each: number
  #count = 0
  #middle: THREE.Vector3[] = []
  #random = seeded(311)

  constructor(air: Air) {
    this.#each = BALLS[air.ctx.quality.tier]
    this.#begins = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * this.#each * 4), 4)
    this.#heads = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * this.#each * 4), 4)
    this.jets = this.#makeJets()
    this.drops = this.#makeBalls()
    this.pools = this.#makePools()
  }

  #makeJets() {
    const positions: number[] = []
    const index: number[] = []
    for (let i = 0; i <= ROWS; i++) {
      for (let s = 0; s <= SIDES; s++) {
        const turn = (s / SIDES) * Math.PI * 2
        positions.push(Math.cos(turn), i / ROWS, Math.sin(turn))
        if (i === ROWS || s === SIDES) continue
        const a = i * (SIDES + 1) + s
        const b = a + SIDES + 1
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('root', this.#roots)
    geometry.setAttribute('thrust', this.#thrusts)
    geometry.setIndex(index)
    geometry.instanceCount = 0
    const root = (attribute as any)('root', 'vec4')
    const thrust = (attribute as any)('thrust', 'vec4')
    const flight = varyingProperty('vec4', 'jetFlight') as any
    const outward = varyingProperty('vec3', 'jetOutward') as any
    const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 0.45, metalness: 0, side: THREE.DoubleSide })
    const stand = (time: any, keep: boolean) => {
      const share = positionLocal.y
      const t = share.mul(thrust.w).toVar()
      const seed = luck(root.x.mul(3.1).add(root.z.mul(7.7)).add(thrust.x.mul(5.3))).toVar()
      const surge = sin(time.mul(2.3).add(seed.mul(9))).mul(0.045).add(1).toVar()
      const velocity = thrust.xyz.mul(vec3(surge, surge, surge)).toVar()
      const at = root.xyz.add(velocity.mul(t)).sub(vec3(0, t.mul(t).mul(GRAVITY / 2), 0)).toVar()
      const heading = normalize(velocity.sub(vec3(0, t.mul(GRAVITY), 0))).toVar()
      const side = normalize(cross(heading, vec3(thrust.z, 0.001, thrust.x.negate())).add(vec3(0.0001, 0, 0))).toVar()
      const over = cross(side, heading)
      const beads = sin(t.div(thrust.w).mul(17).sub(time.mul(9)).add(seed.mul(20))).mul(smoothstep(0.1, 0.5, share)).mul(0.3).add(1)
      const wide = root.w.mul(mix(float(0.62), float(1.1), smoothstep(0, 0.75, share))).mul(beads).mul(smoothstep(1, 0.93, share).mul(0.8).add(0.2))
      const round = side.mul(positionLocal.x).add(over.mul(positionLocal.z)).toVar()
      if (keep) {
        flight.assign(vec4(t, seed, share, positionLocal.x))
        outward.assign(round)
      }
      return at.add(round.mul(wide))
    }
    material.positionNode = moving(() => stand(now, true), () => stand(past, false))
    const tone = (Fn as any)(() => {
      const run = flight.x.mul(3.4).sub(now.mul(3.4)).add(flight.y.mul(5)).add(flight.w.mul(0.2)).toVar()
      const band = fract(run).toVar()
      const soft = max(fwidth(run), 0.01)
      const white = smoothstep(soft.negate(), soft, band.sub(0.56)).mul(smoothstep(soft.negate(), soft, float(1).sub(band)))
      return mix(mix(AQUA, PALE, smoothstep(0.1, 0.8, flight.z)), WHITE, max(white, smoothstep(0.86, 0.9, flight.z)))
    })().toVar()
    material.colorNode = tone
    material.normalNode = transformNormalToView(outward).normalize()
    material.emissiveNode = tone.mul(0.2)
    return staged(geometry, material, 'fountain', 0)
  }

  #makePools() {
    const geometry = new THREE.InstancedBufferGeometry()
    const disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2)
    geometry.setAttribute('position', disc.getAttribute('position'))
    geometry.setAttribute('normal', disc.getAttribute('normal'))
    geometry.setAttribute('basin', this.#basins)
    geometry.setIndex(disc.getIndex())
    geometry.instanceCount = 0
    const basin = (attribute as any)('basin', 'vec4')
    const spot = varyingProperty('vec3', 'basinSpot') as any
    const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, metalness: 0 })
    material.positionNode = (Fn as any)(() => {
      spot.assign(vec3(positionLocal.x.mul(basin.w), positionLocal.z.mul(basin.w), basin.w))
      return basin.xyz.add(positionLocal.mul(basin.w))
    })()
    const tone = (Fn as any)(() => {
      const wave = sin(spot.x.mul(2.7).add(now.mul(1.9))).mul(0.09).add(sin(spot.y.mul(3.1).sub(now.mul(1.6))).mul(0.08)).toVar()
      const reach = length(spot.xy).add(wave).toVar()
      const edge = spot.z.toVar()
      const fall = edge.mul(0.8)
      const from = max(reach.sub(fall), fall.sub(reach)).toVar()
      const ring = step(fract(from.mul(1.15).sub(now.mul(0.75))), mix(float(0.42), float(0.05), smoothstep(0, edge.mul(0.7), from)))
      const shore = step(edge.mul(0.93), reach)
      return mix(mix(DEEP, AQUA, step(0.5, sin(spot.x.mul(1.4).add(wave.mul(9))).mul(sin(spot.y.mul(1.7).sub(wave.mul(7)))).mul(0.5).add(0.5))), WHITE, max(ring, shore))
    })().toVar()
    material.colorNode = tone
    material.emissiveNode = tone.mul(0.14)
    const mesh = staged(geometry, material, 'fountain-pools', 0)
    mesh.receiveShadow = true
    return mesh
  }

  #makeBalls() {
    const begin = (attribute as any)('begin', 'vec4')
    const head = (attribute as any)('head', 'vec4')
    const seed = seedOf()
    const material = puffy('fountain', (time) => {
      const turn = time.div(head.w).add(seed.x.mul(7)).toVar()
      const age = fract(turn).toVar()
      const lap = turn.sub(age)
      const t = age.mul(head.w).toVar()
      const drop = step(seed.w, 0.4).toVar()
      const nudge = vec3(luck(lap.mul(3.7).add(seed.y.mul(9))).sub(0.5), 0, luck(lap.mul(5.1).add(seed.z.mul(7))).sub(0.5)).mul(begin.w)
      const at = begin.xyz.add(nudge).add(head.xyz.mul(t).mul(vec3(1, mix(float(0.3), float(1), drop), 1))).sub(vec3(0, t.mul(t).mul(GRAVITY / 2).mul(drop), 0)).toVar()
      const girth = begin.w.mul(mix(float(1), float(0.4), drop)).mul(seed.y.mul(0.5).add(0.75))
      const shape = mix(pop(age), smoothstep(0, 0.12, age).mul(smoothstep(1, 0.8, age)), drop)
      const away = length(at.sub(cameraPosition))
      return { at, size: girth.mul(shape).mul(alive(age)).mul(smoothstep(girth, girth.mul(2.4).add(0.4), away)), tone: mix(PALE, WHITE, step(0.3, seed.z)), glow: float(0.22), turn: seed.x.mul(6.28).add(age) }
    })
    const mesh = staged(cards(ROOM * this.#each, { begin: this.#begins, head: this.#heads }, 97), material, 'fountain-drops', 0)
    ;(mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 0
    return mesh
  }

  add({ at, height, radius, basin }: FountainSpec) {
    if (this.#count >= ROOM) return
    const random = this.#random
    const first = this.#count * JETS
    const up = Math.sqrt(2 * GRAVITY * height)
    const fat = Math.min(0.17, radius * 0.048 + height * 0.012)
    const landings: [number, number, number][] = []
    for (let i = 0; i < JETS; i++) {
      const inner = i < INNER
      const turn = ((inner ? i / INNER : (i - INNER) / OUTER) + (inner ? 0.1 : 0)) * Math.PI * 2
      const lift = inner ? up : up * 0.74
      const flight = (lift + Math.sqrt(lift * lift + 2 * GRAVITY * basin)) / GRAVITY
      const reach = radius * (inner ? 0.3 : 0.8)
      const start = inner ? 0.02 : radius * 0.04
      this.#roots.setXYZW(first + i, at.x + Math.cos(turn) * start, at.y, at.z + Math.sin(turn) * start, fat * (inner ? 1.15 : 1))
      this.#thrusts.setXYZW(first + i, (Math.cos(turn) * reach) / flight, lift, (Math.sin(turn) * reach) / flight, flight)
      landings.push([at.x + Math.cos(turn) * (reach + start), at.y - basin, at.z + Math.sin(turn) * (reach + start)])
    }
    const base = this.#count * this.#each
    for (let i = 0; i < this.#each; i++) {
      const [x, y, z] = landings[i % JETS]
      const turn = random() * Math.PI * 2
      const out = radius * 0.3 * random()
      this.#begins.setXYZW(base + i, x, y + fat, z, fat * (1.5 + random() * 0.8))
      this.#heads.setXYZW(base + i, Math.cos(turn) * out, up * (0.24 + random() * 0.16), Math.sin(turn) * out, 0.55 + random() * 0.3)
    }
    this.#basins.setXYZW(this.#count, at.x, at.y - basin, at.z, radius > 1 ? radius : 0)
    this.#count++
    this.#middle.push(at.clone())
    for (const data of [this.#roots, this.#thrusts, this.#begins, this.#heads, this.#basins]) data.needsUpdate = true
    ;(this.jets.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#count * JETS
    ;(this.drops.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#count * this.#each
    ;(this.pools.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#count
  }

  update(eye: THREE.Vector3) {
    let near = Infinity
    for (const middle of this.#middle) near = Math.min(near, eye.distanceTo(middle))
    this.jets.visible = this.pools.visible = near < 420
    this.drops.visible = near < 160
  }
}
