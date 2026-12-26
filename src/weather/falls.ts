import * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cameraPosition, clamp, float, fract, fwidth, length, max, mix, positionLocal, sin, smoothstep, step, varyingProperty, vec3, vec4 } from './tsl'
import { cards, moving, now, past, seeded, seedOf, staged, type Air } from './air'
import { columns, findFalls, seeps, weaveBasin, weaveSheet, weaveTrickle, type Column, type RiverPoint, type Sheet as Weave, type Site } from './falls-shape'
import { AQUA, DEEP, luck, PALE, streaks, WHITE } from './pour'
import { alive, pop, puffy } from './puffy'

const DETAIL = { low: { across: 18, down: 18, balls: 34, basin: 18 }, medium: { across: 28, down: 26, balls: 64, basin: 26 }, high: { across: 34, down: 30, balls: 96, basin: 34 }, ultra: { across: 40, down: 34, balls: 120, basin: 40 } }
const LEAD = 7
const FAR = 460

export class Falls {
  readonly group = new THREE.Group()
  readonly sites: Site[]
  #middle = new THREE.Vector3()
  #near: THREE.Mesh[] = []

  constructor(air: Air, river: RiverPoint[]) {
    this.group.name = 'falls'
    this.sites = findFalls(river)
    const site = this.sites[0]
    if (!site) return
    const { ground, quality } = air.ctx
    const detail = DETAIL[quality.tier]
    const weave: Weave = { positions: [], water: [], traits: [], index: [] }
    seeps(ground, site).forEach((trickle, i) => weaveTrickle(weave, ground, site, trickle, 26, i))
    const main = columns(ground, site, detail.across, detail.down, 1, 0.45)
    weaveSheet(weave, main, site, detail.down, 0, LEAD)
    const wet = main.filter((column) => column.flow > 0.25)
    this.#middle.set((site.top[0] + site.foot[0]) / 2, (site.top[1] + site.foot[1]) / 2, (site.top[2] + site.foot[2]) / 2)
    const sheet = this.#sheet(weave)
    const rings = this.#rings(air, site, wet.map((column) => column.landing), detail.basin)
    const balls = this.#balls(site, wet, detail.balls)
    this.#near = [balls]
    this.group.add(rings, sheet, balls)
  }

  #sheet(weave: Weave) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(weave.positions, 3))
    geometry.setAttribute('water', new THREE.Float32BufferAttribute(weave.water, 4))
    geometry.setAttribute('traits', new THREE.Float32BufferAttribute(weave.traits, 4))
    geometry.setIndex(weave.index)
    geometry.computeVertexNormals()
    const water = (attribute as any)('water', 'vec4')
    const traits = (attribute as any)('traits', 'vec4')
    const stream = varyingProperty('vec4', 'fallStream') as any
    const form = varyingProperty('vec4', 'fallForm') as any
    const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0, side: THREE.DoubleSide })
    const swell = (time: any) => {
      const tau = water.y
      const free = smoothstep(0.05, 0.7, tau).mul(traits.x.oneMinus().mul(0.8).add(0.2))
      const lump = sin(water.x.mul(1.15).add(sin(tau.mul(2.1).sub(time.mul(1.9))))).mul(0.5).add(sin(water.x.mul(0.62).sub(tau.sub(time).mul(5.2))).mul(0.5))
      return positionLocal.add((attribute as any)('normal', 'vec3').mul(lump.mul(free).mul(0.34).mul(smoothstep(0.1, 0.5, water.z))))
    }
    material.positionNode = moving(
      () => {
        stream.assign(water)
        form.assign(traits)
        return swell(now)
      },
      () => swell(past)
    )
    const tone = (Fn as any)(() => {
      const across = stream.x
      const tau = stream.y.toVar()
      const film = step(3.5, stream.w).toVar()
      const slide = tau.sub(now).toVar()
      const hem = sin(tau.mul(7.5).sub(now.mul(7.5)).add(across)).mul(0.07).add(sin(tau.mul(3.1).sub(now.mul(3.1)).sub(across.mul(2))).mul(0.07)).toVar()
      const rim = stream.z.add(mix(hem, hem.mul(0.6), film)).toVar()
      const lip = form.y.add(sin(across.mul(2.4).add(sin(now.mul(1.7)).mul(0.9))).mul(0.045)).add(sin(across.mul(1.1).sub(now.mul(1.3))).mul(0.035)).toVar()
      Discard(rim.lessThan(0.24))
      Discard(mix(lip, float(1), film).lessThan(0.8))
      const tall = clamp(tau, 0, 2).mul(4.2).add(2.4)
      const broad = streaks(across.mul(0.62), slide.mul(1.25), tall, float(0.31))
      const slim = streaks(across.mul(1.05).add(0.4), slide.mul(1.72), tall, float(0.77))
      const fine = streaks(across.mul(5.2), slide.mul(2.4), float(2.2), float(0.13))
      const body = mix(mix(mix(DEEP, AQUA, smoothstep(0, 0.5, tau)), PALE, broad), WHITE, slim)
      const thin = mix(AQUA, WHITE, fine)
      const soft = max(fwidth(rim), 0.01)
      const edge = smoothstep(float(0.4).add(soft), 0.4, rim).mul(film.oneMinus())
      const crest = smoothstep(0.17, 0.12, tau.add(sin(across.mul(1.7).add(now.mul(2.1))).mul(0.045))).mul(film.oneMinus())
      const foot = smoothstep(0.82, 0.87, form.w.add(sin(across.mul(1.9).sub(now.mul(3.7))).mul(0.045)).add(sin(across.mul(0.8).add(now.mul(2.3))).mul(0.04)))
      return mix(mix(body, thin, film), WHITE, max(max(edge, crest), foot))
    })().toVar()
    material.colorNode = tone
    material.emissiveNode = tone.mul(0.16)
    const mesh = staged(geometry, material, 'falls', 0)
    mesh.castShadow = false
    mesh.receiveShadow = true
    return mesh
  }

  #rings(air: Air, site: Site, landings: [number, number, number][], cells: number) {
    const weave = weaveBasin(air.ctx.ground, site, landings, cells)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(weave.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(weave.positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    geometry.setAttribute('churn', new THREE.Float32BufferAttribute(weave.churn, 4))
    geometry.setAttribute('room', new THREE.Float32BufferAttribute(weave.room, 1))
    geometry.setIndex(weave.index)
    const churn = varyingProperty('vec4', 'poolChurn') as any
    const spot = varyingProperty('vec3', 'poolSpot') as any
    const material: any = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    const lifted = (time: any) => positionLocal.add(vec3(0, sin(positionLocal.x.mul(0.9).add(time.mul(1.8))).mul(0.03).add(sin(positionLocal.z.mul(1.1).sub(time.mul(1.5))).mul(0.03)).add(0.1), 0))
    material.positionNode = moving(
      () => {
        churn.assign((attribute as any)('churn', 'vec4'))
        spot.assign(vec3(positionLocal.x, positionLocal.z, (attribute as any)('room', 'float')))
        return lifted(now)
      },
      () => lifted(past)
    )
    material.colorNode = (Fn as any)(() => {
      const wave = sin(spot.x.mul(1.9).add(now.mul(1.2))).mul(0.2).add(sin(spot.y.mul(2.3).sub(now.mul(0.9))).mul(0.18)).toVar()
      const reach = churn.x.add(wave).toVar()
      const thick = mix(float(0.66), float(0.06), smoothstep(0.4, 9.5, reach))
      const band = fract(reach.mul(0.42).sub(now.mul(0.62)))
      const near = smoothstep(1.15, 1.05, reach)
      const ink = max(step(band, thick), near)
      Discard(ink.lessThan(0.5))
      Discard(spot.z.lessThan(0.35))
      Discard(reach.greaterThan(10))
      return vec4(mix(WHITE, PALE, smoothstep(5, 9, reach)), 1)
    })()
    material.emissiveNode = vec3(0.1)
    const mesh = staged(geometry, material, 'falls-pool', 0)
    mesh.receiveShadow = true
    return mesh
  }

  #balls(site: Site, wet: Column[], count: number) {
    const random = seeded(1301)
    const roots = new Float32Array(count * 4)
    const throws = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const column = wet[Math.floor(((i + random() * 0.8) / count) * wet.length)] ?? wet[0]
      const drop = i % 3 === 2
      const out = random() * 0.9
      const [x, y, z] = column.landing
      roots.set([x + site.footAhead[0] * out, y + 0.1, z + site.footAhead[1] * out, drop ? 0.13 + random() * 0.14 : 0.55 + random() * 0.6], i * 4)
      const push = drop ? 1 + random() * 3.4 : 0.5 + random() * 1.6
      const side = (random() - 0.5) * (drop ? 3 : 1.2)
      const lift = drop ? 5 + random() * 3.4 : 0.9 + random() * 1.1
      throws.set([site.footAhead[0] * push + site.aside[0] * side, lift, site.footAhead[1] * push + site.aside[1] * side, drop ? lift / 5.4 : 0.75 + random() * 0.5], i * 4)
    }
    const geometry = cards(count, { root: new THREE.InstancedBufferAttribute(roots, 4), throwing: new THREE.InstancedBufferAttribute(throws, 4) }, 61)
    const root = (attribute as any)('root', 'vec4')
    const throwing = (attribute as any)('throwing', 'vec4')
    const seed = seedOf()
    const material = puffy('fall', (time) => {
      const turn = time.div(throwing.w).add(seed.x.mul(10)).toVar()
      const age = fract(turn).toVar()
      const lap = turn.sub(age).toVar()
      const drop = step(root.w, 0.3).toVar()
      const t = age.mul(throwing.w).toVar()
      const nudge = vec3(luck(lap.mul(3.7).add(seed.y.mul(9))).sub(0.5), 0, luck(lap.mul(5.1).add(seed.z.mul(7))).sub(0.5)).mul(1.4)
      const at = root.xyz.add(nudge).add(throwing.xyz.mul(vec3(t, mix(t, t.mul(age.mul(-0.4).add(1)), drop.oneMinus()), t))).sub(vec3(0, t.mul(t).mul(5.4).mul(drop), 0)).toVar()
      const shape = mix(pop(age), smoothstep(0, 0.1, age).mul(smoothstep(1, 0.86, age)), drop)
      const away = length(at.sub(cameraPosition))
      const size = root.w.mul(shape).mul(alive(age)).mul(smoothstep(root.w.mul(1.2), root.w.mul(2.6).add(0.5), away))
      return { at, size, tone: mix(PALE, WHITE, step(0.36, seed.w)), glow: float(0.18), turn: seed.x.mul(6.28).add(age.mul(seed.y.sub(0.5)).mul(2)) }
    })
    return staged(geometry, material, 'falls-foam', 0)
  }

  update(eye: THREE.Vector3) {
    if (!this.sites.length) return
    const away = eye.distanceTo(this.#middle)
    this.group.visible = away < FAR
    for (const mesh of this.#near) mesh.visible = away < 240
  }
}
