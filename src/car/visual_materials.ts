import * as THREE from 'three/webgpu'
import { abs, attribute, cos, dot, float, fwidth, instanceIndex, int, max, mix, normalGeometry, normalMap, normalView, normalWorld, normalize, positionGeometry, positionLocal, positionViewDirection, positionWorld, pow, reflectVector, sRGBTransferEOTF, sin, smoothstep, step, texture, transformNormalToView, uniform, uniformArray, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uTime, uWind } from '../core/uniforms'
import { groundMotion, haloMaterial, settled, spillMaterial } from './visual_glow'
import { embossed, triplanar, type Grime } from './visual_grime'

export interface CarMaps {
  shade: THREE.Texture
  edge: THREE.Texture
  dirt: THREE.Texture
  grain: THREE.Texture
  wheelNormal: THREE.Texture
  wheelShade: THREE.Texture
  wheelLetters: THREE.Texture
  dash: THREE.Texture
  fir: THREE.Texture
  contact: THREE.Texture
}

export interface Wiped {
  pivot: THREE.Vector3
  along: THREE.Vector3
  up: THREE.Vector3
  reach: number
  until: number
}

const at = texture as any
const point = positionGeometry as any
const normal = normalGeometry as any

export class CarMaterials {
  readonly levels = uniformArray(new Array(12).fill(0) as number[], 'float')
  readonly whirl = uniformArray([0, 0, 0, 0, 0], 'float')
  readonly dash = uniform(0)
  readonly cabinGlow = uniform(0)
  readonly dials = uniform(new THREE.Vector2(0, 0.1))
  readonly travel = uniform(new THREE.Vector4())
  readonly whip = uniform(new THREE.Vector2())
  readonly pop = uniform(1)
  readonly lean = uniform(new THREE.Vector2())
  readonly gust = uniform(0)
  readonly cleared = uniform(0)
  readonly twinkle = uniform(1)
  readonly street = uniform(0)
  readonly fill = uniform(0)
  readonly footprint = uniform(new THREE.Vector4())
  readonly weight = uniform(1)
  readonly ground = uniform(0)
  readonly night = uniform(0)
  readonly spilled = uniform(0)
  readonly all: THREE.Material[] = []
  #maps: CarMaps
  #grime: Grime
  #simple: boolean

  constructor(maps: CarMaps, grime: Grime, simple: boolean) {
    this.#maps = maps
    this.#grime = grime
    this.#simple = simple
    for (const map of [maps.grain, maps.wheelNormal, maps.wheelShade, maps.wheelLetters]) map.wrapS = map.wrapT = THREE.RepeatWrapping
    for (const map of [maps.shade, maps.edge, maps.grain, maps.wheelNormal, maps.wheelShade, maps.wheelLetters, maps.dash]) map.anisotropy = simple ? 2 : 8
  }

  #keep<T extends THREE.Material>(material: T, name: string) {
    material.name = `car_${name}`
    this.all.push(material)
    return material
  }

  #look() {
    const paint = (attribute as any)('color', 'vec4')
    const finish = (attribute as any)('finish', 'vec4')
    const packed = (varying as any)((vec4 as any)(finish.xyz, paint.a))
    return { tint: (varying as any)((sRGBTransferEOTF as any)(paint.rgb)), shade: packed.w, rough: packed.x, metal: packed.y, grain: packed.z }
  }

  #mask(own: { shade: any }) {
    const shade = this.#simple ? own.shade : at(this.#maps.shade, uv()).r.toVar()
    const edge = this.#simple ? float(0) : at(this.#maps.edge, uv()).r.toVar()
    return { shade, edge, open: smoothstep(0.3, 0.85, shade) }
  }

  #grained(strength: any, scale: number) {
    const raw = pow(abs(normal), vec3(4)).toVar()
    const share = raw.div(raw.x.add(raw.y).add(raw.z)).toVar()
    const spot = point.mul(scale)
    const read = (where: any) => at(this.#maps.grain, where).xy.mul(2).sub(1)
    const x = read(spot.zy)
    const y = read(spot.xz)
    const z = read(spot.xy)
    const tilt = vec3(0, x.y, x.x).mul(share.x).add(vec3(y.x, 0, y.y).mul(share.y)).add(vec3(z.x, z.y, 0).mul(share.z))
    return normalize((transformNormalToView as any)(normalize(normal.add(tilt.mul(strength)))))
  }

  #streetlights(shade: any, rough: any) {
    const ray = reflectVector as any
    const from = positionWorld as any
    const facing = (normalView as any).dot(positionViewDirection as any).clamp(0, 1)
    const mirror = pow(facing.oneMinus(), 5).mul(0.94).add(0.06)
    const far = float(7).sub(from.y.sub(this.ground)).div(max(ray.y, 0.05))
    const ceiling = from.xz.add(ray.xz.mul(far)).toVar()
    const above = ceiling.div(vec2(12, 17)).fract().sub(0.5).mul(vec2(12, 17))
    const calm = (span: any, limit: number) => smoothstep(limit, limit * 0.2, span)
    const steadyAbove = calm((fwidth as any)(ceiling.x).add((fwidth as any)(ceiling.y)), 2.2)
    const soft = far.mul(0.035).add(rough.mul(3)).add(0.3)
    const lines = smoothstep(soft.add(0.16), float(0), abs(above.x)).mul(smoothstep(soft.add(4.2), float(2.6), abs(above.y))).mul(smoothstep(0.06, 0.3, ray.y)).mul(far.mul(-0.03).exp())
    const flat = max(ray.xz.length(), 0.05)
    const wall = from.xz.add(ray.xz.div(flat).mul(24))
    const climb = from.y.sub(this.ground).add(ray.y.div(flat).mul(24))
    const turn = wall.dot(vec2(0.11, 0.083)).toVar()
    const strip = abs(turn.fract().sub(0.5)).mul(7.3)
    const steadyAround = calm((fwidth as any)(turn), 0.16)
    const towers = smoothstep(0.62, 0.06, strip).mul(smoothstep(-0.4, 1.2, climb)).mul(smoothstep(15, 5, climb))
    const haze = smoothstep(-0.03, 0.05, ray.y).mul(max(ray.y, 0).mul(-5).exp()).mul(0.09)
    const reach = from.y.sub(this.ground).add(0.05).div(max(ray.y.negate(), 0.05)).min(70)
    const floor = from.xz.add(ray.xz.mul(reach)).toVar()
    const below = floor.div(vec2(12, 17)).fract().sub(0.5).mul(vec2(12, 17))
    const steadyBelow = calm((fwidth as any)(floor.x).add((fwidth as any)(floor.y)), 3)
    const pools = below.dot(below).mul(-0.075).exp().mul(0.13).mul(steadyBelow).add(0.022).mul(smoothstep(0.01, -0.06, ray.y)).mul(reach.mul(-0.035).exp())
    return lines.mul(1.5).mul(steadyAbove).add(towers.mul(1.15).mul(steadyAround)).add(haze).add(pools).mul(mirror).add(this.#rim(0.02)).mul(shade.mul(shade)).mul(this.street)
  }

  #rim(power: number) {
    const facing = (normalView as any).dot(positionViewDirection as any).clamp(0, 1)
    return pow(facing.oneMinus(), 3).mul((normalWorld as any).y.mul(0.5).add(0.62).clamp(0, 1)).mul(power)
  }

  #glint(tone: any, shade: any, power: number) {
    return this.#bounce(tone, shade).add(vec3(0.93, 0.96, 1).mul(this.#rim(power).add(power * 0.09)).mul(shade.mul(shade)).mul(this.street))
  }

  #bounce(tone: any, shade: any) {
    return tone.mul(shade).mul((normalWorld as any).y.mul(0.35).add(0.65)).mul(this.fill)
  }

  paint() {
    const own = this.#look()
    const mask = this.#mask(own)
    const film = this.#grime.body(point, normal, mask.shade, mask.open, this.#simple)
    const clean = film.cover.oneMinus().toVar()
    const polish = float(0.03).add(film.smudge.mul(0.055)).toVar()
    if (this.#simple) {
      const material = new THREE.MeshStandardNodeMaterial()
      const pale = smoothstep(0.1, 0.5, own.tint.g)
      material.colorNode = mix(own.tint, film.tone, film.cover)
      material.roughnessNode = mix(mix(float(0.1), float(0.24), pale), film.rough, film.cover)
      material.metalnessNode = float(0)
      material.aoNode = mask.shade
      material.emissiveNode = vec3(this.#streetlights(mask.shade, polish).mul(clean)).add(this.#bounce(material.colorNode, mask.shade))
      return this.#keep(material, 'paint')
    }
    const material = new THREE.MeshPhysicalNodeMaterial()
    const rubbed = mask.edge.mul(smoothstep(0.45, 0.8, film.smudge)).mul(0.35)
    material.colorNode = mix(own.tint.add(rubbed.mul(0.05)), film.tone, film.cover)
    material.roughnessNode = mix(own.rough, film.rough, film.cover)
    material.metalnessNode = float(0)
    material.specularIntensityNode = mix(float(0.28), float(0.8), film.cover)
    material.clearcoatNode = clean
    material.clearcoatRoughnessNode = mix(polish, float(0.6), film.cover)
    material.normalNode = embossed(film.height, 1)
    material.aoNode = mask.shade
    material.emissiveNode = vec3(this.#streetlights(mask.shade, polish).mul(clean)).add(this.#bounce(material.colorNode, mask.shade))
    return this.#keep(material, 'paint')
  }

  trim() {
    const material = new THREE.MeshStandardNodeMaterial()
    const own = this.#look()
    const mask = this.#mask(own)
    const film = this.#grime.body(point, normal, mask.shade, mask.open, this.#simple)
    const worn = mask.edge.mul(smoothstep(0.3, 0.75, film.smudge)).mul(own.grain.mul(0.7).add(0.3)).toVar()
    const base = own.tint.mul(film.smudge.sub(0.5).mul(0.22).add(1)).add(worn.mul(mix(float(0.055), float(0.14), own.metal)))
    material.colorNode = mix(base, film.tone, film.cover)
    material.roughnessNode = mix(own.rough.add(film.smudge.sub(0.5).mul(0.16)).sub(worn.mul(0.14)).clamp(0.02, 1), film.rough, film.cover)
    material.metalnessNode = own.metal.mul(film.cover.oneMinus())
    material.aoNode = mask.shade
    material.emissiveNode = this.#glint(material.colorNode, mask.shade, 0.024)
    if (!this.#simple) material.normalNode = this.#grained(own.grain.mul(0.55).add(film.cover.mul(0.5)), 6.5)
    return this.#keep(material, 'trim')
  }

  cabin() {
    const material = new THREE.MeshStandardNodeMaterial()
    const own = this.#look()
    const mask = this.#mask(own)
    const near = point.sub(vec3(-0.2, 1.06, -0.36))
    const spill = near.dot(near).mul(-7).exp()
    material.colorNode = own.tint
    material.roughnessNode = own.rough
    material.metalnessNode = own.metal
    material.aoNode = mask.shade
    material.normalNode = this.#grained(own.grain.mul(0.42), 9)
    material.emissiveNode = own.tint.mul(mask.shade.mul(0.7).add(0.3)).mul(vec3(1, 0.93, 0.84).mul(this.cabinGlow).add(vec3(0.75, 0.86, 1).mul(spill).mul(this.dash).mul(0.55)))
    return this.#keep(material, 'cabin')
  }

  moving(kind: 'plain' | 'suspension' | 'antenna' = 'plain') {
    const material = new THREE.MeshStandardNodeMaterial()
    const own = this.#look()
    material.aoNode = own.shade
    if (kind === 'suspension') {
      const film = this.#grime.body(point, normal, own.shade, float(0.2), this.#simple)
      material.colorNode = mix(own.tint, film.tone, film.cover)
      material.roughnessNode = mix(own.rough, film.rough, film.cover)
      material.metalnessNode = own.metal.mul(film.cover.oneMinus())
      const side = point.x.add(0.82).div(1.64)
      const front = mix(this.travel.x, this.travel.y, side)
      const rear = mix(this.travel.z, this.travel.w, side)
      material.positionNode = settled(() => point.add(vec3(0, mix(front, rear, step(0, point.z)).mul(uv().x), 0)))
    } else {
      material.colorNode = own.tint
      material.roughnessNode = own.rough
      material.metalnessNode = own.metal
    }
    if (kind === 'antenna') {
      const reach = point.y.div(0.943).clamp(0, 1)
      const curve = reach.mul(reach).mul(reach.mul(0.35).add(0.65))
      const whip = this.whip as any
      const drop = whip.dot(whip).mul(curve).mul(0.55)
      material.positionNode = settled(() => point.add(vec3(whip.x.mul(curve), drop.negate(), whip.y.mul(curve))))
    }
    return this.#keep(material, kind)
  }

  #sheltered() {
    const spot = (varying as any)(positionLocal)
    const roof = smoothstep(0.46, 0.84, spot.y).mul(smoothstep(1.02, 0.86, abs(spot.x)))
    const inner = smoothstep(0.9, 0.62, abs(spot.x)).mul(0.6)
    const under = max(roof.mul(0.72), inner).mul(step(spot.z, 1.76))
    return under.oneMinus()
  }

  wheel() {
    const material = new THREE.MeshStandardNodeMaterial()
    const own = this.#look()
    const share = (varying as any)((instanceIndex as any).equal(4).select(float(0.5), float(1)))
    const film = this.#grime.wheel(point, normal, own.shade, share)
    const where = uv().mul(vec2(2, 1))
    if (this.#simple) {
      const rubber = step(0.5, own.grain)
      const print = at(this.#maps.wheelLetters, where).r.mul(rubber)
      material.colorNode = mix(mix(own.tint, vec3(0.52, 0.515, 0.495), print), film.tone, film.cover)
      material.roughnessNode = mix(own.rough, film.rough, film.cover)
      material.metalnessNode = own.metal.mul(film.cover.oneMinus())
      material.aoNode = own.shade.mul(mix(float(1), at(this.#maps.wheelShade, where).r, rubber.mul(0.85))).mul(this.#sheltered())
      material.emissiveNode = this.#glint(material.colorNode, own.shade, 0.018)
      return this.#keep(material, 'wheel')
    }
    const cavity = at(this.#maps.wheelShade, where).r.toVar()
    const tyre = step(0.5, own.grain)
    const blurred = (varying as any)((this.whirl as any).element(instanceIndex)).toVar()
    const away = point.yz.length()
    const ring = smoothstep(0.288, 0.306, away).mul(smoothstep(0.356, 0.338, away)).mul(0.2)
    const letters = mix(at(this.#maps.wheelLetters, where).r, ring, blurred.mul(0.94)).mul(tyre).toVar()
    const rubber = mix(own.tint, own.tint.mul(film.smudge.mul(0.9).add(0.62)), tyre)
    material.colorNode = mix(mix(rubber, vec3(0.52, 0.515, 0.495), letters), film.tone, film.cover.mul(mix(float(1), float(0.72), letters)))
    material.roughnessNode = mix(mix(own.rough, film.smudge.mul(0.3).add(0.64), tyre), film.rough, film.cover)
    material.metalnessNode = own.metal.mul(film.cover.oneMinus())
    material.aoNode = own.shade.mul(mix(float(1), cavity, tyre.mul(0.85))).mul(this.#sheltered())
    material.emissiveNode = this.#glint(material.colorNode, material.aoNode, 0.018)
    material.normalNode = (normalMap as any)(at(this.#maps.wheelNormal, where), (vec2 as any)(tyre.mul(float(1.15).sub(film.cover.mul(0.6))).mul(blurred.mul(0.7).oneMinus())))
    return this.#keep(material, 'wheel')
  }

  whirling() {
    const material = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
    const away = point.yz.length()
    const gaps = smoothstep(0.122, 0.14, away).mul(smoothstep(0.182, 0.166, away))
    const film = this.#grime.wheel(point, normal, float(1), float(1))
    const rim = mix(vec3(0.62, 0.61, 0.58), film.tone, film.cover)
    material.colorNode = rim.mul(gaps.mul(0.64).oneMinus())
    material.roughnessNode = mix(float(0.42), film.rough, film.cover)
    material.metalnessNode = float(0)
    material.aoNode = this.#sheltered().mul(gaps.mul(0.3).oneMinus())
    material.opacityNode = (varying as any)((this.whirl as any).element(instanceIndex)).mul(0.92).mul(smoothstep(0.1, 0.116, away)).mul(smoothstep(0.187, 0.176, away))
    return this.#keep(material, 'whirling')
  }

  glass(wipers: Wiped[]) {
    const material = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
    const own = this.#look()
    const film = this.#grime.glass(point, normal, this.#simple)
    let swept: any = float(0)
    for (const { pivot, along, up, reach, until } of wipers) {
      const away = point.sub(vec3(...pivot.toArray()))
      const x = away.dot(vec3(...along.toArray()))
      const y = away.dot(vec3(...up.toArray()))
      const span = vec2(x, y).length()
      const beyond = x.mul(Math.sin(until)).sub(y.mul(Math.cos(until)))
      const inside = smoothstep(reach * 0.05, reach * 0.07, span).mul(smoothstep(reach * 1.055, reach * 1.035, span)).mul(smoothstep(0.004, 0.016, y)).mul(smoothstep(-0.022, -0.008, beyond))
      const streaks = smoothstep(0.62, 1, sin(span.mul(391)).mul(sin(span.mul(147).add(1.3)))).mul(0.3)
      swept = max(swept, inside.mul(streaks.oneMinus()).mul(step(point.z, 0)))
    }
    const facing = (normalView as any).dot(positionViewDirection as any).clamp(0, 1)
    const mirror = pow(facing.oneMinus(), 5).mul(0.96).add(0.04)
    const cover = film.cover.mul(swept.mul(this.cleared).oneMinus()).mul(0.82).toVar()
    const dense = own.grain
    material.colorNode = mix(own.tint.mul(dense), film.tone.mul(0.9), cover)
    material.roughnessNode = mix(float(0.015).add(film.smudge.mul(0.03)), film.rough, cover)
    material.metalnessNode = float(0)
    material.emissiveNode = vec3(this.#streetlights(float(1), float(0.03)).mul(cover.oneMinus()))
    material.opacityNode = mix(mix(dense, float(1), mirror.mul(0.9)), float(1), cover)
    return this.#keep(material, 'glass')
  }

  lamps() {
    const material = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.14, metalness: 0, clearcoat: this.#simple ? 0 : 1, clearcoatRoughness: 0.05 })
    const lens = (attribute as any)('lens', 'vec4')
    const glow = (attribute as any)('glow', 'vec4')
    const level = (varying as any)((this.levels as any).element((int as any)(glow.w.add(0.5))))
    const facing = (normalView as any).dot(positionViewDirection as any).clamp(0, 1)
    const flutes = sin(point.y.mul(1150)).mul(0.5).add(0.5)
    const cells = mix(float(0.5), flutes, smoothstep(0.012, 0.004, (fwidth as any)(point.y)))
    material.colorNode = (varying as any)((sRGBTransferEOTF as any)(lens.rgb)).mul(cells.mul(0.3).add(0.78))
    material.emissiveNode = (varying as any)(glow.rgb).mul(level).mul(facing.mul(0.6).add(0.4)).mul(cells.mul(0.24).add(0.88))
    return this.#keep(material, 'lamps')
  }

  screens() {
    const material = new THREE.MeshStandardNodeMaterial({ color: 0x050506, roughness: 0.16, metalness: 0 })
    const pixel = uv().mul(vec2(1024, 512))
    const needle = (center: number, value: any) => {
      const away = pixel.sub(vec2(center, 150))
      const from = vec2(away.x, away.y.negate())
      const angle = float(THREE.MathUtils.degToRad(222)).sub(value.clamp(0, 1.04).mul(THREE.MathUtils.degToRad(264)))
      const aim = vec2(cos(angle), sin(angle))
      const along = dot(from, aim)
      const across = abs(from.x.mul(aim.y).sub(from.y.mul(aim.x)))
      const blade = smoothstep(4.4, 2.6, across.add(along.max(0).mul(0.012))).mul(step(-24, along)).mul(step(along, 113))
      return { blade, hub: smoothstep(14.5, 13, from.length()) }
    }
    const speed = needle(194.7, this.dials.x)
    const engine = needle(829.3, this.dials.y)
    const face = at(this.#maps.dash, uv()).rgb
    const blades = max(speed.blade, engine.blade).toVar()
    const hubs = max(speed.hub, engine.hub).toVar()
    const lit = mix(mix(face, vec3(1, 0.12, 0.05), blades), vec3(0.02), hubs)
    material.emissiveNode = lit.mul(this.dash)
    return this.#keep(material, 'screens')
  }

  #carried(flutter: any = vec3(0)) {
    const nose = step(point.z, -1.62)
    const pivot = mix(vec3(0, 1.905, 0.5), vec3(0, 0.93, -1.95), nose)
    const away = point.sub(pivot)
    const sway = vec3(this.lean.x, 0, this.lean.y).mul(away.y.max(0)).mul(nose.oneMinus())
    return settled(() => pivot.add(away.add(sway).add(flutter).mul(this.pop)))
  }

  cargo() {
    const material = new THREE.MeshStandardNodeMaterial()
    const own = this.#look()
    const noise = triplanar(this.#maps.dirt, point, normal, 1.9).toVar()
    const film = this.#grime.body(point.add(vec3(0, 0.2, 0)), normal, own.shade, float(0.8), this.#simple)
    material.colorNode = mix(own.tint.mul(noise.r.mul(0.24).add(noise.b.mul(0.16)).add(0.8)), film.tone, film.cover.mul(0.85))
    material.roughnessNode = mix(own.rough.add(noise.r.sub(0.5).mul(0.2)).clamp(0.04, 1), film.rough, film.cover)
    material.metalnessNode = own.metal.mul(film.cover.oneMinus())
    material.aoNode = own.shade
    material.emissiveNode = this.#bounce(material.colorNode, own.shade)
    material.positionNode = this.#carried()
    if (!this.#simple) material.normalNode = this.#grained(own.grain.mul(0.6).add(0.06), 7)
    return this.#keep(material, 'cargo')
  }

  fir() {
    const material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.42 })
    const own = this.#look()
    const map = at(this.#maps.fir, uv())
    const film = this.#grime.body(point.add(vec3(0, 0.3, 0)), abs(normal), float(1), float(1), true)
    const dusted = smoothstep(0.42, 0.75, at(this.#maps.dirt, point.xz.mul(2.3)).r).mul(smoothstep(0.1, 0.75, (normalWorld as any).y.abs())).mul(0.75)
    const frost = max(film.cover.mul(0.9), dusted)
    material.colorNode = mix(map.rgb.mul(1.9), mix(vec3(0.72, 0.8, 0.9), film.tone, film.cover), frost)
    material.opacityNode = map.a
    material.roughnessNode = float(0.72)
    material.metalnessNode = float(0)
    material.aoNode = own.shade.mul(0.55).add(0.45)
    material.emissiveNode = material.colorNode.mul(own.shade.mul(0.6).add(0.4)).mul(0.05)
    const wave = sin(point.z.mul(9).add(point.x.mul(6)).add((uTime as any).mul(this.gust.mul(16).add(3)))).add(sin(point.x.mul(23).add((uTime as any).mul(7.3))).mul(0.4))
    material.positionNode = this.#carried(vec3(wave.mul(0.35), wave, wave.mul(0.6)).mul(this.gust.mul(0.02).add((uWind as any).length().mul(0.0022))))
    return this.#keep(material, 'fir')
  }

  bulbs() {
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.25 })
    const own = this.#look()
    const phase = uv().x.mul(97)
    const beat = sin((uTime as any).mul(1.7).add(phase)).mul(0.5).add(0.5)
    material.colorNode = own.tint
    material.emissiveNode = vec3(1, 0.62, 0.27).mul(pow(beat, 2).mul(0.72).add(0.28)).mul(this.twinkle).mul(9)
    material.positionNode = this.#carried()
    return this.#keep(material, 'bulbs')
  }

  contact() {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    material.colorNode = vec3(0.004)
    material.opacityNode = at(this.#maps.contact, uv()).r.mul(0.9).mul(this.weight)
    material.positionNode = settled(() => vec3(point.x, this.#ground(point).add(0.014), point.z))
    ;(material as any).mrtNode = groundMotion()
    return this.#keep(material, 'contact')
  }

  #ground(spot: any) {
    const x = spot.x.add(0.82).div(1.64).clamp(-0.6, 1.6)
    const z = spot.z.add(1.3).div(2.6).clamp(-0.5, 1.8)
    return mix(mix(this.footprint.x, this.footprint.y, x), mix(this.footprint.z, this.footprint.w, x), z)
  }

  halo() {
    return this.#keep(haloMaterial(this.levels, this.night), 'halo')
  }

  spill() {
    return this.#keep(spillMaterial(this.levels, this.spilled, (spot) => this.#ground(spot)), 'spill')
  }

  dispose() {
    for (const material of this.all) material.dispose()
    this.all.length = 0
  }
}
