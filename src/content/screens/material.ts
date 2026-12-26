import * as THREE from 'three/webgpu'
import { abs, attribute, cameraPosition, clamp, dFdx, dFdy, float, floor, fract, hash, length, max, min, mix, normalGeometry, normalize, output, positionWorld, sin, smoothstep, step, texture, uv, vec2, vec3, vec4 } from 'three/tsl'
import { LIGHT_RANGE } from '../../core/materials'
import { shared, uLamp, uNight, uTime } from '../../core/uniforms'
import { emboss } from '../emboss'

export type Finish = 'led' | 'lit' | 'baked'

interface BoardLook {
  near: THREE.DataArrayTexture
  far: any
  noise: THREE.Texture
}

export const uGlow: any = shared(new THREE.Vector2(2.6, 1.25))
export const uCalm = shared(1)

interface Sampled {
  color: any
  base: any
  size: any
  live: any
  seed: any
  crisp: any
}

const PITCH = 1 / 380
const CABINET = 0.64
const BLACK = 0.0052
const KNEE = 0.55
const CEILING = 1.02

function look(near: THREE.DataArrayTexture, far: any, led: boolean): Sampled {
  const tile = (attribute as any)('tile', 'vec4')
  const live = (attribute as any)('live', 'vec4')
  const frame = (attribute as any)('frame', 'vec4')
  const base: any = uv()
  const size = tile.zw
  const turned = fract(tile.y.mul(0.5).add(0.01)).greaterThan(0.25)
  const swap = (p: any) => turned.select(p.yx, p)
  const seed = fract(floor(tile.x.add(0.5)).mul(0.6180339).add(0.137))
  let at: any = base
  let crisp: any = float(0)
  if (led) {
    const lamp = clamp(min(size.x, size.y).mul(PITCH), 0.0045, 0.011)
    const cells = floor(size.div(lamp).add(0.5)).toVar()
    const grid = base.mul(cells).toVar()
    const wide: any = max(length(vec2(dFdx(grid.x), dFdy(grid.x))), length(vec2(dFdx(grid.y), dFdy(grid.y))))
    crisp = float(1).div(max(wide, 0.0001)).toVar()
    at = mix(base, floor(grid).add(0.5).div(cells), smoothstep(1.5, 2.6, crisp))
  }
  const grow = float(1).add((sin as any)(uTime.mul(0.21).add(seed.mul(40))).mul(-0.5).add(0.5).mul(0.055).mul(uCalm).mul(live.y))
  const middle = frame.xy.add(frame.zw.mul(0.5))
  const away = abs(at.sub(middle)).mul(size)
  const round = length(size).mul(0.012)
  const half = frame.zw.mul(0.5).mul(size).sub(round)
  const past = max(away.sub(half), 0)
  const inside = step(length(past), round.sub(0.002)).mul(step(0.001, frame.z))
  const zoomed = middle.add(at.sub(middle).div(grow))
  const spot = (mix as any)(at, zoomed, inside)
  const gx = dFdx(swap(base))
  const gy = dFdy(swap(base))
  const place = swap(spot)
  const low = far.sample(place).depth(tile.x.add(0.5).toInt()).grad(gx, gy)
  const high = (texture as any)(near, place).depth(live.x.max(0).add(0.5).toInt()).grad(gx, gy)
  return { color: (mix as any)(low, high, live.y).toVar(), base, size, live, seed, crisp }
}

function wipe(base: any, size: any, phase: any, block: number) {
  const cells = max(floor(size.div(block).add(0.5)), vec2(2, 2))
  const id: any = floor(base.mul(cells))
  const order = (hash as any)(id.x.add(id.y.mul(57.3)).add(size.x.mul(13.1))).mul(0.62).add(base.x.mul(0.3)).add(0.02)
  const closing = step(phase, order)
  const opening = step(order, phase.sub(1))
  const shown = phase.lessThanEqual(1).select(phase.lessThan(0.001).select(float(1), closing), opening)
  const flash = phase.greaterThan(1).select(smoothstep(0.13, 0, phase.sub(1).sub(order)).mul(opening), float(0))
  return { shown, flash }
}

function ledMaterial({ near, far }: BoardLook) {
  const material = new THREE.MeshStandardNodeMaterial()
  material.name = 'led wall'
  material.polygonOffset = true
  material.polygonOffsetFactor = -1
  material.polygonOffsetUnits = -4
  const { color, base, size, live, seed, crisp } = look(near, far, true)
  const lamp = clamp(min(size.x, size.y).mul(PITCH), 0.0045, 0.011)
  const cells = floor(size.div(lamp).add(0.5))
  const grid = base.mul(cells)
  const lampId: any = floor(grid)
  const dot = smoothstep(0.5, 0.27, length(fract(grid).sub(0.5)))
  const mask = (mix as any)(float(1), dot.mul(1.42).add(0.04), smoothstep(2.2, 5, crisp))
  const racks = max(floor(size.div(CABINET).add(0.5)), vec2(1, 1))
  const rack = base.mul(racks)
  const cell: any = floor(rack)
  const uneven = (hash as any)(cell.x.add(cell.y.mul(31)).add(seed.mul(97))).sub(0.5).mul(0.07).add(1)
  const border = min(fract(rack), fract(rack).oneMinus()).mul(size.div(racks))
  const seam = min(border.x, border.y)
  const fine = max(length(vec2(dFdx(base.x), dFdy(base.x))).mul(size.x), 0.0002)
  const joint = float(1).sub(smoothstep(0.0012, 0.0036, seam).oneMinus().mul(clamp(float(0.0032).div(fine), 0, 1)).mul(0.5))
  const { shown, flash } = wipe(base, size, live.z, CABINET / 2)
  const roll = fract(base.y.mul(0.8).sub(uTime.mul(0.07)).add(seed))
  const scan = smoothstep(0.86, 0.98, roll).mul(smoothstep(1, 0.985, roll)).mul(0.05).mul(uCalm)
  const breath = (sin as any)(uTime.mul(0.9).add(seed.mul(30))).mul(0.012).mul(uCalm)
  const flicker = (hash as any)(lampId.x.mul(0.731).add(lampId.y.mul(3.17)).add(floor(uTime.mul(9)).mul(11.3))).sub(0.5).mul(0.05).mul(smoothstep(2.2, 5, crisp)).mul(uCalm)
  const view = normalize(cameraPosition.sub(positionWorld))
  const facing = clamp(normalize(normalGeometry).dot(view), 0, 1)
  const wideAngle = (mix as any)(float(0.5), float(1), smoothstep(0.02, 0.6, facing))
  const edge = min(min(base.x, base.x.oneMinus()).mul(size.x), min(base.y, base.y.oneMinus()).mul(size.y))
  const soft = (mix as any)(float(0.86), float(1), smoothstep(0, 0.35, edge.div(length(size)).mul(2.2)))
  const power = (mix as any)(uGlow.x, uGlow.y, smoothstep(0.1, 0.75, uNight))
  const lit: any = max(color.rgb.sub(BLACK), 0).mul(1 / (1 - BLACK))
  const luma = lit.dot(vec3(0.2126, 0.7152, 0.0722))
  const vivid = max((mix as any)(vec3(luma, luma, luma), lit, 1.16), 0)
  const light = vivid.mul(mask).mul(uneven).mul(joint).mul(scan.add(breath).add(flicker).add(1)).mul(soft).mul(wideAngle).mul(power).mul(live.w)
  material.colorNode = vec3(0.012, 0.012, 0.014)
  material.roughnessNode = float(0.9)
  material.metalnessNode = float(0)
  material.aoNode = float(0.07)
  material.emissiveNode = light.mul(shown).add(vec3(0.42, 0.44, 0.5).mul(flash).mul(mask).mul(power))
  return material
}

function printMaterial({ near, far, noise }: BoardLook, baked: boolean) {
  const material = new THREE.MeshPhysicalNodeMaterial()
  material.name = baked ? 'print baked' : 'print'
  material.transparent = true
  material.premultipliedAlpha = true
  material.depthWrite = false
  material.polygonOffset = true
  material.polygonOffsetFactor = -1
  material.polygonOffsetUnits = -5
  material.userData.baked = baked
  const tile = (attribute as any)('tile', 'vec4')
  const shade = (attribute as any)('shade', 'vec4')
  const { color, base, size, live, seed } = look(near, far, false)
  const style = floor(tile.y.mul(0.5).add(0.01))
  const paper = style.equal(2).select(1, 0)
  const wood = style.greaterThan(2.5).select(1, 0)
  const metres = base.mul(size)
  const offset = vec2(seed.mul(23), seed.mul(41))
  const cloudy = (texture as any)(noise, metres.div(2.1).add(offset)).r
  const fine = (texture as any)(noise, metres.div(0.4).add(offset)).r
  const streak = (texture as any)(noise, vec2(metres.x.div(2.7), metres.y.div(0.3)).add(offset)).g
  const veins = (texture as any)(noise, metres.div(1.35).add(offset.yx)).a
  const grain = streak.mul(0.6).add(fine.mul(0.28)).add(cloudy.mul(0.12))
  const worn = smoothstep(0.655, 0.74, grain).mul(wood).mul(0.8)
  const { shown } = wipe(base, size, live.z, 0.2)
  const crease = smoothstep(0.74, 0.98, veins)
  const tone = color.rgb
    .mul((mix as any)(float(1), fine.mul(0.1).add(0.95).mul(cloudy.mul(0.16).add(0.92)).mul(crease.mul(0.1).oneMinus()), paper))
    .mul((mix as any)(float(1), cloudy.mul(0.24).add(0.87), wood))
  material.colorNode = tone
  material.opacityNode = color.a.mul(worn.oneMinus()).mul(shown)
  material.roughnessNode = (mix as any)((mix as any)(float(0.4), float(0.92), paper), float(0.62), wood)
  ;(material as any).specularIntensityNode = (mix as any)((mix as any)(float(1), float(0.2), paper), float(0.7), wood)
  material.metalnessNode = float(0)
  material.aoNode = shade.a
  material.emissiveNode = baked ? tone.mul(shade.rgb.mul(shade.rgb)).mul(uLamp.mul(LIGHT_RANGE)) : vec3(0)
  const relief = veins.mul(0.0032).add(cloudy.mul(0.006)).add(fine.mul(0.0006)).mul(paper).add(color.a.mul(worn.mul(0.6).oneMinus()).mul(0.0008).mul(wood))
  material.normalNode = (emboss as any)(relief)
  const lightness = (output as any).rgb.dot(vec3(0.2126, 0.7152, 0.0722)).max(1e-4)
  const above = max(lightness.sub(KNEE), 0)
  const span = CEILING - KNEE
  const held = lightness.min(KNEE).add(float(span).mul(float(1).sub(above.div(-span).exp())))
  const bright = held.div(lightness)
  material.outputNode = vec4((output as any).rgb.mul((mix as any)(float(1), bright, paper)), (output as any).a)
  return material
}

export class BoardInk {
  readonly #look: BoardLook
  readonly #made = new Map<Finish, THREE.Material>()

  constructor(near: THREE.DataArrayTexture, blank: THREE.DataArrayTexture, noise: THREE.Texture) {
    const far = (texture as any)(blank)
    far.mergeable = false
    far.onObjectUpdate(({ object }: { object: THREE.Object3D }) => {
      far.value = object.userData.far ?? blank
    })
    this.#look = { near, far, noise }
  }

  get(finish: Finish) {
    let material = this.#made.get(finish)
    if (!material) this.#made.set(finish, (material = finish === 'led' ? ledMaterial(this.#look) : printMaterial(this.#look, finish === 'baked')))
    return material
  }

  dispose() {
    for (const material of this.#made.values()) material.dispose()
    this.#made.clear()
  }
}
