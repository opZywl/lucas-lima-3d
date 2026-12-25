import * as THREE from 'three/webgpu'
import { Discard, Fn, attribute, cameraPosition, clamp, cross, dot, exp, float, floor, fract, length, max, mix, mod, normalize, positionLocal, positionWorld, pow, reflect, screenUV, sin, smoothstep, step, texture, uniform, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { backdropColor } from '../core/backdrop'
import { uDelta, uSunColor, uSunDirection, uTime, uWeights } from '../core/uniforms'
import { cards, moving, now, past, seeded, seedOf, smeared, spaced, staged, turned, uBreeze, veil, type Air } from './air'
import { columns, findFalls, seeps, weaveBasin, weaveSheet, weaveTrickle, type Column, type RiverPoint, type Sheet as Weave, type Site } from './falls-shape'
import { flatPose, frameCell, sixWay, type Sheet } from './sixway'

const DETAIL = { low: { across: 18, down: 18, layers: 2, spray: 70, drops: 40, basin: 18 }, medium: { across: 28, down: 26, layers: 3, spray: 150, drops: 90, basin: 26 }, high: { across: 40, down: 34, layers: 3, spray: 260, drops: 170, basin: 36 }, ultra: { across: 52, down: 44, layers: 4, spray: 360, drops: 240, basin: 46 } }
const LAYERS = [
  { haste: 0.72, shift: 0.1 },
  { haste: 1, shift: 0.45 },
  { haste: 1.17, shift: 0.8 },
  { haste: 0.88, shift: 0.27 }
]

const LEAD = 7

export interface FallTextures {
  strands: THREE.Texture
  foam: THREE.Texture
  bits: THREE.Texture
}

export class Falls {
  readonly group = new THREE.Group()
  readonly sites: Site[]
  #middle = new THREE.Vector3()
  #near: THREE.Mesh[] = []

  constructor(air: Air, river: RiverPoint[], textures: FallTextures, puff: Sheet) {
    this.group.name = 'falls'
    this.sites = findFalls(river)
    const site = this.sites[0]
    if (!site) return
    const { ground, quality } = air.ctx
    const detail = DETAIL[quality.tier]
    const weave: Weave = { positions: [], water: [], traits: [], index: [] }
    seeps(ground, site).forEach((trickle, i) => weaveTrickle(weave, ground, site, trickle, 26, i))
    let main: Column[] = []
    LAYERS.slice(0, detail.layers).forEach(({ haste, shift }, layer) => {
      const list = columns(ground, site, detail.across, detail.down, haste, shift)
      if (layer === 1 || detail.layers === 1) main = list
      weaveSheet(weave, list, site, detail.down, layer, LEAD)
    })
    const wet = main.filter((column) => column.flow > 0.25)
    const landings = wet.map((column) => column.landing)
    this.#middle.set((site.top[0] + site.foot[0]) / 2, (site.top[1] + site.foot[1]) / 2, (site.top[2] + site.foot[2]) / 2)
    const sheet = this.#sheet(air, weave, textures)
    const basin = this.#basin(air, site, landings, textures, detail.basin)
    const spray = this.#spray(air, site, wet, puff, detail.spray)
    const drops = this.#drops(air, wet, textures, detail.drops)
    this.#near = [drops]
    this.group.add(basin, sheet, spray, drops)
  }

  #light(air: Air) {
    const sun = (air.maps.sunlight as any)()
    return { key: (uSunColor as any).mul(sun).toVar(), sky: air.dome().mul(0.62).add(air.skyline(vec3(0.6, 0, 0.8)).mul(0.38)).toVar() }
  }

  #sheet(air: Air, weave: Weave, { strands }: FallTextures) {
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
    const lean = varyingProperty('vec3', 'fallNormal') as any
    const noise = air.maps.noise
    const time = uTime as any
    const material = veil(air.ctx)
    material.positionNode = (Fn as any)(() => {
      const free = traits.x.oneMinus().toVar()
      const tau = water.y.toVar()
      const loose = smoothstep(0.08, 1.05, tau).mul(free).toVar()
      const lump = (texture as any)(noise, vec2(water.x.mul(0.085).add(water.w.mul(0.31)), tau.sub(time).mul(0.33).add(water.w.mul(0.47)))).level(1).rg.sub(0.5).toVar()
      const outward = normalize((attribute as any)('normal', 'vec3')).toVar()
      stream.assign(vec4(water.x, tau, water.z, water.w))
      form.assign(vec4(traits.x, traits.y, traits.w, lump.x))
      lean.assign(outward)
      return positionLocal.add(outward.mul(lump.x.mul(loose).mul(1.35))).add(vec3(lump.y.mul(loose).mul(0.9), 0, 0))
    })()
    material.colorNode = (Fn as any)(() => {
      const across = stream.x
      const tau = stream.y.toVar()
      const flow = stream.z
      const layer = stream.w
      const film = step(3.5, layer).toVar()
      const hug = form.x.toVar()
      const speed = mix(float(1), float(0.62), film)
      const slide = tau.sub(time.mul(speed)).toVar()
      const flutter = (texture as any)(noise, vec2(across.mul(0.06), slide.mul(0.21).add(layer.mul(0.3)))).r.sub(0.5).mul(0.5).toVar()
      const wide = vec2(across.div(4.7).add(layer.mul(0.37)).add(flutter.mul(0.18)), slide.div(1.35).add(layer.mul(0.23)))
      const thin = vec2(across.div(1.9).add(layer.mul(0.71)).add(flutter.mul(0.3)), slide.div(0.82).add(layer.mul(0.61)))
      const big = (texture as any)(strands, wide).toVar()
      const small = (texture as any)(strands, thin).toVar()
      const beside = (texture as any)(strands, wide.add(vec2(0.012, 0))).r
      const besideSmall = (texture as any)(strands, thin.add(vec2(0.016, 0))).r
      const bulk = big.r.mul(0.62).add(small.r.mul(0.38)).toVar()
      const threads = max(big.g, small.g.mul(0.85)).toVar()
      const ragged = big.b.mul(0.6).add(small.b.mul(0.4)).toVar()
      const broken = smoothstep(0.05, 1.05, tau).toVar()
      const body = bulk.mul(0.75).add(threads.mul(0.42)).add(ragged.mul(0.28)).toVar()
      const need = mix(float(-0.55), mix(float(0.36), float(0.62), smoothstep(-0.5, 2.6, layer)), broken).add(flow.oneMinus().mul(0.95)).toVar()
      const cover = smoothstep(need, need.add(mix(float(0.5), float(0.34), broken)), body).mul(smoothstep(0, 0.16, flow)).toVar()
      const trickle = smoothstep(0.42, 0.86, threads.mul(0.72).add(bulk.mul(0.46))).mul(smoothstep(0.1, 0.6, flow))
      const gather = smoothstep(0, 0.85, form.y.add(threads.sub(0.45).mul(0.7)).add(bulk.sub(0.5).mul(0.5)).mul(form.y))
      const settle = smoothstep(1, 0.9, form.z).mul(0.75).add(0.25)
      const alpha = mix(cover.mul(settle), trickle.mul(0.5), film).mul(mix(gather, form.y.clamp(0, 1), film)).mul(mix(spaced(0.55), float(1), max(hug, film))).toVar()
      Discard(alpha.lessThan(0.012))

      const view = normalize((cameraPosition as any).sub(positionWorld)).toVar()
      const face = normalize(lean).toVar()
      const upright = face.mul(step(0, dot(face, view)).mul(2).sub(1)).toVar()
      const sideways = normalize(cross(vec3(0, 1, 0), upright.add(vec3(0.001, 0, 0)))).toVar()
      const ridge = beside.sub(big.r).mul(3.4).add(besideSmall.sub(small.r).mul(2.1)).toVar()
      const normal = normalize(upright.sub(sideways.mul(ridge)).add(vec3(0, 0.22, 0))).toVar()
      const { key, sky } = this.#light(air)
      const facing = dot(normal, uSunDirection).toVar()
      const lit = max(facing.mul(0.72).add(0.28), 0)
      const through = pow(max(dot(view.negate(), uSunDirection), 0), 3).mul(1.5).add(0.18)
      const hollow = mix(float(0.42), float(1.08), smoothstep(0.12, 0.72, bulk.mul(0.8).add(threads.mul(0.45))))
      const open = air.skyline(normal).mul(0.35).add(sky.mul(normal.y.mul(0.3).add(0.75)))
      const white = key.mul(lit.div(Math.PI).add(through.mul(0.32))).add(open).mul(vec3(0.86, 0.94, 0.97)).mul(hollow).toVar()
      white.addAssign(key.mul(pow(max(dot(normal, normalize(view.add(uSunDirection))), 0), 24)).mul(threads).mul(0.5))

      const aerated = clamp(smoothstep(0.02, 0.5, tau.add(bulk.sub(0.5).mul(0.55)).add(form.w.mul(0.3))).add(threads.mul(0.35).mul(smoothstep(-0.4, 0.2, tau))), 0, 1).toVar()
      const bend = vec2(ridge.mul(0.012), bulk.sub(0.5).mul(0.03))
      const behind = air.rich ? backdropColor(clamp(screenUV.add(bend), 0.001, 0.999)) : vec3(0.05, 0.12, 0.12).mul(sky)
      const deep = vec3(0.05, 0.36, 0.36).mul(key.mul(0.12).add(sky)).mul(0.5)
      const mirrored = air.sky.radiance(normalize(reflect(view.negate(), normal).add(vec3(0, 0.15, 0))), 4)
      const fresnel = pow(max(dot(normal, view), 0).oneMinus(), 4).mul(0.6).add(0.04)
      const glass = mix(behind.mul(vec3(0.62, 0.9, 0.88)).add(deep), mirrored, fresnel).add(white.mul(threads).mul(0.28))
      const colour = mix(glass, white, mix(aerated, threads.mul(0.5).add(0.08), film))
      return vec4(colour.mul(alpha), alpha)
    })()
    const mesh = staged(geometry, material, 'falls-sheet', -8)
    geometry.computeBoundingSphere()
    mesh.frustumCulled = true
    return mesh
  }

  #basin(air: Air, site: Site, landings: [number, number, number][], { foam }: FallTextures, cells: number) {
    const shape = weaveBasin(air.ctx.ground, site, landings, cells)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape.positions, 3))
    geometry.setAttribute('churn', new THREE.Float32BufferAttribute(shape.churn, 4))
    geometry.setAttribute('room', new THREE.Float32BufferAttribute(shape.room, 1))
    geometry.setIndex(shape.index)
    const churn = (attribute as any)('churn', 'vec4')
    const room = (attribute as any)('room', 'float')
    const pool = varyingProperty('vec4', 'poolChurn') as any
    const swell = varyingProperty('vec3', 'poolSwell') as any
    const noise = air.maps.noise
    const time = uTime as any
    const boil = (at: any, near: any) => {
      const a = (texture as any)(noise, at.div(7.3).add(vec2(time.mul(0.11), time.mul(-0.09)))).level(1).r
      const b = (texture as any)(noise, at.div(3.1).sub(vec2(time.mul(0.17), time.mul(0.13)))).level(1).g
      return a.sub(0.5).mul(1.25).add(b.sub(0.5).mul(0.62)).mul(near).add(near.mul(near).mul(0.2))
    }
    const material = veil(air.ctx)
    material.positionNode = (Fn as any)(() => {
      const near = exp(churn.x.mul(-0.34)).mul(room).toVar()
      const xz = positionLocal.xz
      const rise = boil(xz, near).toVar()
      const step1 = float(0.35)
      const dx = boil(xz.add(vec2(step1, 0)), near).sub(rise).div(step1)
      const dz = boil(xz.add(vec2(0, step1)), near).sub(rise).div(step1)
      pool.assign(churn)
      swell.assign(vec3(dx, dz, rise))
      return positionLocal.add(vec3(0, rise.max(-0.06).add(0.035), 0))
    })()
    material.colorNode = (Fn as any)(() => {
      const xz = positionWorld.xz
      const gap = pool.x
      const heading = normalize(pool.yz)
      const fast = mix(float(0.7), float(2.6), exp(gap.mul(-0.3)))
      const lag = (texture as any)(noise, xz.div(19)).g.mul(0.6)
      const first = fract(time.mul(0.62).add(lag)).toVar()
      const second = fract(first.add(0.5)).toVar()
      const slide = (part: any) => xz.sub(heading.mul(fast).mul(part.sub(0.5)).mul(1.6))
      const share = first.sub(0.5).abs().mul(2).toVar()
      const web = (at: any) => (texture as any)(foam, at.div(5.2)).rg.add((texture as any)(foam, at.div(2.1).add(0.37)).rg.mul(0.75))
      const lace = mix(web(slide(first)), web(slide(second)), share).toVar()
      const torn = mix((texture as any)(noise, slide(first).div(4.4)).r, (texture as any)(noise, slide(second).div(4.4)).r, share).toVar()
      const press = exp(gap.mul(gap).mul(-0.34)).toVar()
      const reach = smoothstep(15.5, 5, pool.w.add(torn.sub(0.5).mul(7))).toVar()
      const cover = clamp(press.mul(0.5).add(exp(gap.mul(-0.17)).mul(0.6)).add(torn.sub(0.5).mul(0.85).mul(exp(gap.mul(-0.09)))).add(swell.z.mul(0.55)), 0, 1.1).mul(reach).toVar()
      const weave = max(lace.r.mul(0.75), lace.g.mul(0.62)).add(torn.sub(0.5).mul(0.3)).toVar()
      const froth = smoothstep(cover.oneMinus().sub(0.1), cover.oneMinus().add(0.36), weave).mul(smoothstep(0.02, 0.3, cover)).toVar()
      const missing = smoothstep(1.5, 0.35, pool.w).toVar()
      const { key, sky } = this.#light(air)
      const normal = normalize(vec3(swell.x.negate(), 1, swell.y.negate())).toVar()
      const view = normalize((cameraPosition as any).sub(positionWorld)).toVar()
      const curds = (texture as any)(foam, slide(first).div(1.35)).r.mul(share.oneMinus()).add((texture as any)(foam, slide(second).div(1.35)).r.mul(share)).toVar()
      const crest = clamp(weave.sub(cover.oneMinus()).mul(1.15).add(swell.z.mul(0.8)).add(curds.sub(0.45).mul(0.9)).add(0.12), 0, 1).toVar()
      const white = key.mul(max(dot(normal, uSunDirection), 0).mul(0.8).add(0.24).div(Math.PI)).add(sky.mul(normal.y.mul(0.3).add(0.85))).mul(mix(float(0.36), float(1.22), crest)).mul(mix(vec3(0.72, 0.94, 0.96), vec3(0.97, 1, 1), crest))
      const milky = vec3(0.075, 0.36, 0.35).mul(key.mul(0.14).add(sky)).mul(mix(float(0.7), float(1.35), press))
      const mirrored = air.sky.radiance(normalize(reflect(view.negate(), normal).max(vec3(-1, 0.02, -1))), 3)
      const fresnel = pow(max(dot(normal, view), 0).oneMinus(), 5).mul(0.9).add(0.03)
      const surface = mix(milky, mirrored, fresnel)
      const milk = smoothstep(11, 0.5, gap.add(torn.sub(0.5).mul(5))).mul(0.62).mul(reach)
      const solid = max(missing, milk).toVar()
      const alpha = max(froth.mul(0.96), solid).mul(spaced(0.16)).toVar()
      Discard(alpha.lessThan(0.01))
      const colour = mix(surface, white, clamp(froth.div(max(alpha, 0.05)), 0, 1).mul(froth.add(0.15).min(1)))
      return vec4(colour.mul(alpha), alpha)
    })()
    const mesh = staged(geometry, material, 'falls-basin', -12)
    geometry.computeBoundingSphere()
    mesh.frustumCulled = true
    return mesh
  }

  #spray(air: Air, site: Site, wet: Column[], puff: Sheet, count: number) {
    const random = seeded(5501)
    const starts = new Float32Array(count * 4)
    const heads = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const column = wet[Math.floor(random() * wet.length)]
      const pick = i / count
      const role = pick < 0.3 ? 0 : pick < 0.8 ? 1 : 2
      if (role === 0) {
        starts.set([column.start[0], column.start[1], column.start[2], role], i * 4)
        const drift = (random() - 0.5) * 0.5
        const speed = column.speed * (0.94 + random() * 0.4)
        heads.set([site.ahead[0] * speed + site.aside[0] * drift, 0, site.ahead[1] * speed + site.aside[1] * drift, column.time], i * 4)
      } else {
        const { landing } = column
        const turn = (random() - 0.5) * 2.6
        const out = role === 1 ? 0.5 + random() * 1.9 : 0.35 + random() * 0.8
        const hx = site.ahead[0] * Math.cos(turn) - site.ahead[1] * Math.sin(turn)
        const hz = site.ahead[1] * Math.cos(turn) + site.ahead[0] * Math.sin(turn)
        starts.set([landing[0] + hx * 0.3, site.foot[1] + 0.15, landing[2] + hz * 0.3, role], i * 4)
        heads.set([hx * out, role === 1 ? 1.5 + random() * random() * 3.6 : 0.75 + random() * 0.6, hz * out, role === 1 ? 0.95 + random() * 0.75 : 8 + random() * 5], i * 4)
      }
    }
    const begin = (attribute as any)('begin', 'vec4')
    const head = (attribute as any)('head', 'vec4')
    const seed = seedOf()
    const right = varyingProperty('vec3', 'sprayRight') as any
    const up = varyingProperty('vec3', 'sprayUp') as any
    const towards = varyingProperty('vec3', 'sprayTowards') as any
    const traits = varyingProperty('vec4', 'sprayTraits') as any
    const time = uTime as any
    const bow = uniform(new THREE.Vector4(site.foot[0] + site.ahead[0] * 2.4, site.foot[1] - 4.4, site.foot[2] + site.ahead[1] * 2.4, 12.2))
    const material = veil(air.ctx)
    material.positionNode = (Fn as any)(() => {
      const splash = step(0.5, begin.w).mul(step(begin.w, 1.5)).toVar()
      const cloud = step(1.5, begin.w).toVar()
      const fall = splash.add(cloud).oneMinus().toVar()
      const turn = time.div(head.w).add(seed.x).toVar()
      const age = fract(turn).toVar()
      const lap = floor(turn)
      const luck = (k: number) => (fract as any)(sin(lap.mul(12.99).add(seed.y.mul(78.2)).add(k)).mul(43758.55))
      const t = age.mul(head.w).toVar()
      const calm = head.xyz.mul(vec3(1, 0, 1))
      const dropped = begin.xyz.add(calm.mul(t)).sub(vec3(0, t.mul(t).mul(4.905), 0))
      const hopped = begin.xyz.add(head.xyz.mul(t)).sub(vec3(0, t.mul(t).mul(3.1), 0))
      const risen = begin.xyz.add(head.xyz.mul(t.pow(0.86))).add((uBreeze as any).mul(t.mul(age).mul(0.55)))
      const at = dropped.mul(fall).add(hopped.mul(splash)).add(risen.mul(cloud)).add(vec3(luck(1).sub(0.5), luck(2).sub(0.5).mul(0.5), luck(3).sub(0.5)).mul(mix(age.mul(0.8).add(0.1), float(2.2), cloud))).toVar()
      const size = mix(float(0.3), float(1.35), age.pow(1.2)).mul(fall).add(mix(float(0.42), float(1.35), age.pow(0.6)).mul(splash)).add(mix(float(1.7), float(6.4), age.pow(0.7)).mul(cloud)).mul(luck(4).mul(0.6).add(0.7)).toVar()
      const pose = flatPose(at, cameraPosition)
      const angle = luck(5).sub(0.5).mul(mix(float(3), float(0.7), fall)).toVar()
      const flip = step(0.5, luck(6)).mul(2).sub(1)
      const c = angle.cos()
      const s = angle.sin()
      right.assign(pose.right.mul(c).add(pose.up.mul(s)).mul(flip))
      up.assign(pose.up.mul(c).sub(pose.right.mul(s)))
      towards.assign(pose.towards)
      const away = length(at.sub(cameraPosition))
      const near = smoothstep(size.mul(0.6), size.mul(1.8), away)
      const strength = smoothstep(0.1, 0.6, age).mul(smoothstep(1, 0.92, age)).mul(0.26).mul(fall).add(smoothstep(0, 0.1, age).mul(smoothstep(1, 0.25, age)).mul(0.62).mul(splash)).add(smoothstep(0, 0.2, age).mul(smoothstep(1, 0.35, age)).mul(0.15).mul(cloud))
      traits.assign(vec4(mix(mix(float(22), float(56), age), mix(float(30), float(58), age), cloud), strength.mul(near).mul(smoothstep(520, 300, away)), air.sun(at), cloud))
      const offset = turned(vec2(positionLocal.x.mul(flip), positionLocal.y), angle).mul(size).mul(vec2(mix(float(1), float(0.72), fall), mix(float(1), float(1.5), fall)))
      return at.add(pose.right.mul(offset.x)).add(pose.up.mul(offset.y))
    })()
    material.colorNode = (Fn as any)(() => {
      const frame = traits.x
      const cloud = sixWay(air, puff, frameCell(puff, frame), uv(), { right, up, towards }, traits.z, { cell: frameCell(puff, frame.add(1)), share: fract(frame) })
      const alpha = cloud.alpha.mul(traits.y).mul(spaced(mix(float(0.5), float(2.4), traits.w))).toVar()
      const ray = normalize(positionWorld.sub(cameraPosition)).toVar()
      const ring = length(cross((bow as any).xyz.sub(cameraPosition), ray)).sub((bow as any).w).div(1.35).toVar()
      const band = (at: number, width: number) => exp(ring.sub(at).div(width).pow(2).negate())
      const spectrum = vec3(band(0.52, 0.3).add(band(-0.75, 0.2).mul(0.25)), band(0.02, 0.3), band(-0.48, 0.32))
      const shown = smoothstep(0.5, 6, positionWorld.y.sub(site.foot[1])).mul(smoothstep(9, 24, length((bow as any).xyz.sub(cameraPosition)))).mul((uWeights as any).w)
      const arc = spectrum.mul(shown).mul(air.skyline(uSunDirection).add(air.dome()).mul(0.24))
      return vec4(cloud.light.mul(1.06).min(vec3(1.5)).add(arc).mul(alpha), alpha)
    })()
    const geometry = cards(count, { begin: new THREE.InstancedBufferAttribute(starts, 4), head: new THREE.InstancedBufferAttribute(heads, 4) }, 83)
    const mesh = staged(geometry, material, 'falls-spray', 0)
    geometry.boundingSphere = new THREE.Sphere(this.#middle.clone(), 22)
    mesh.frustumCulled = true
    return mesh
  }

  #drops(air: Air, wet: Column[], { bits }: FallTextures, count: number) {
    const random = seeded(7117)
    const starts = new Float32Array(count * 4)
    const heads = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const column = wet[Math.floor(random() * wet.length)]
      const turn = random() * Math.PI * 2
      const out = 0.4 + random() * 2.6
      const lift = 2.4 + random() * 3.6
      starts.set([column.landing[0], column.landing[1] + 0.1, column.landing[2], random() * 10], i * 4)
      heads.set([Math.cos(turn) * out, lift, Math.sin(turn) * out, (lift / 9.81) * 2.05], i * 4)
    }
    const begin = (attribute as any)('begin', 'vec4')
    const head = (attribute as any)('head', 'vec4')
    const seed = seedOf()
    const shade = varyingProperty('vec4', 'dropShade') as any
    const cell = varyingProperty('float', 'dropCell') as any
    const path = (time: any) => {
      const t = fract(time.div(head.w).add(begin.w)).mul(head.w).toVar()
      return begin.xyz.add(head.xyz.mul(t)).sub(vec3(0, t.mul(t).mul(4.905), 0))
    }
    const spread = (at: any, velocity: any) => smeared(at, positionLocal, seed.x.mul(seed.x).mul(0.09).add(0.03), seed.y.mul(6.28), velocity)
    const material = veil(air.ctx, false)
    material.positionNode = moving(
      () => {
        const at = path(now).toVar()
        const velocity = at.sub(path(past)).div(max(uDelta, 0.001)).toVar()
        velocity.mulAssign(step(length(velocity), 14))
        const age = fract(now.div(head.w).add(begin.w))
        shade.assign(vec4(air.key(at).mul(0.34).add(air.ambient().mul(1.1)), smoothstep(0, 0.08, age).mul(smoothstep(1, 0.86, age))))
        cell.assign(floor(seed.z.mul(3.999)))
        return spread(at, velocity)
      },
      () => spread(path(past), vec3(0))
    )
    material.colorNode = (Fn as any)(() => {
      const kind = cell.add(0.5).floor()
      const look = (texture as any)(bits, vec2((mod as any)(kind, 4), 1).add(uv()).div(4)).toVar()
      const alpha = look.r.mul(shade.a).mul(0.9).toVar()
      Discard(alpha.lessThan(0.03))
      return vec4(shade.rgb.mul(look.g.mul(1.2).add(0.35)).mul(alpha), alpha)
    })()
    const geometry = cards(count, { begin: new THREE.InstancedBufferAttribute(starts, 4), head: new THREE.InstancedBufferAttribute(heads, 4) }, 89)
    const mesh = staged(geometry, material, 'falls-drops', 5)
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(...wet[0].landing), 16)
    mesh.frustumCulled = true
    return mesh
  }

  update(eye: THREE.Vector3) {
    if (!this.sites.length) return
    const away = eye.distanceTo(this.#middle)
    this.group.visible = away < 650
    for (const mesh of this.#near) mesh.visible = away < 130
  }
}
