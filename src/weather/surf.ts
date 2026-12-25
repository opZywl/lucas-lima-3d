import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, float, floor, fract, hash, length, max, mix, positionLocal, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uTime } from '../core/uniforms'
import { cards, seeded, seedOf, spaced, staged, turned, uBreeze, veil, type Air } from './air'
import { flatPose, frameCell, sixWay, type Sheet } from './sixway'
import { shoreline } from './shoreline'
import { SURF_LENGTH, SURF_PERIOD } from '../water/waves'

const SPACING = { low: 11, medium: 7, high: 4.6, ultra: 3.6 }
const BEACH = 13
const ROCK = 4
const FAR = 340
const SLOSH = 0.82

function readShore(map: THREE.Texture) {
  const image = map.image as (CanvasImageSource & { width: number; height: number }) | null
  if (!image || !image.width || image.width < 64) return null
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(image, 0, 0)
  return { pixels: context.getImageData(0, 0, canvas.width, canvas.height).data, cells: canvas.width }
}

export class SeaSpray {
  readonly mesh: THREE.Mesh | null = null
  #coast: Float32Array = new Float32Array(0)

  constructor(air: Air, sheet: Sheet, shore: THREE.Texture) {
    const read = readShore(shore)
    if (!read) return
    const { places, traits, count } = shoreline(read.pixels, read.cells, air.maps.size, SPACING[air.ctx.quality.tier])
    if (!count) return
    this.#coast = places
    const random = seeded(4242)
    const anchors: number[] = []
    const looks: number[] = []
    for (let i = 0; i < count; i++) {
      const beach = traits[i * 3 + 1]
      const wild = traits[i * 3 + 2]
      const many = beach > 0.3 ? BEACH : wild > 0.2 ? ROCK : 1
      for (let k = 0; k < many; k++) {
        const slip = (random() - 0.5) * SPACING[air.ctx.quality.tier]
        anchors.push(places[i * 4] - places[i * 4 + 3] * slip, places[i * 4 + 1] + places[i * 4 + 2] * slip, places[i * 4 + 2], places[i * 4 + 3])
        looks.push(traits[i * 3], beach, wild, random())
      }
    }
    const total = anchors.length / 4
    const geometry = cards(total, { anchor: new THREE.InstancedBufferAttribute(new Float32Array(anchors), 4), coast: new THREE.InstancedBufferAttribute(new Float32Array(looks), 4) }, 101)
    const anchor = (attribute as any)('anchor', 'vec4')
    const coast = (attribute as any)('coast', 'vec4')
    const seed = seedOf()
    const right = varyingProperty('vec3', 'surfRight') as any
    const up = varyingProperty('vec3', 'surfUp') as any
    const towards = varyingProperty('vec3', 'surfTowards') as any
    const traitsOut = varyingProperty('vec4', 'surfTraits') as any
    const noise = air.maps.noise
    const time = uTime as any
    const material = veil(air.ctx)
    material.positionNode = (Fn as any)(() => {
      const beach = step(0.3, coast.y).toVar()
      const home = anchor.xy
      const out = anchor.zw
      const away = length(vec3(home.x, 0, home.y).sub(cameraPosition)).toVar()

      const span = seed.x.mul(0.9).add(1.35).toVar()
      const lap = floor(time.div(span).add(seed.y)).toVar()
      const luck = (k: number) => (fract as any)(sin(lap.mul(12.99).add(seed.z.mul(78.2)).add(k)).mul(43758.55))
      const bornBeach = lap.sub(seed.y).mul(span).toVar()
      const wobble = (texture as any)(noise, home.div(310)).level(1).r.mul(2.4).add((texture as any)(noise, home.div(96)).level(1).r.mul(0.55)).toVar()
      const beat = bornBeach.div(SURF_PERIOD).add(wobble).toVar()
      const wanted = luck(1).mul(25).add(6)
      const wave = floor(wanted.div(SURF_LENGTH).add(beat)).toVar()
      const distance = wave.add(0.52).sub(beat).mul(SURF_LENGTH).toVar()
      const power = (hash as any)(wave.add(4096)).mul(0.5).add(0.6)
      const breaking = smoothstep(4, 10, distance).mul(smoothstep(34, 24, distance)).mul(power).toVar()
      const tBeach = time.sub(bornBeach).toVar()
      const ageBeach = tBeach.div(span)
      const liftBeach = luck(2).mul(1.3).add(0.5).mul(power)
      const sandy = home.add(out.mul(distance.sub(coast.x))).sub(out.mul(tBeach.mul(luck(3).mul(1.8).add(1.6))))
      const highBeach = power.mul(0.45).add(liftBeach.mul(tBeach)).sub(tBeach.mul(tBeach).mul(0.95))

      const sway = (texture as any)(noise, home.div(83)).level(1).r.mul(19)
      const crest = floor(time.mul(SLOSH).add(sway).sub(Math.PI / 2).div(Math.PI * 2)).toVar()
      const chance = (k: number) => (fract as any)(sin(crest.mul(17.13).add(seed.w.mul(91.7)).add(k)).mul(24634.63))
      const bornRock = crest.mul(Math.PI * 2).add(Math.PI / 2).sub(sway).div(SLOSH).add(chance(1).mul(0.55))
      const life = chance(2).mul(0.9).add(1.5).toVar()
      const tRock = time.sub(bornRock).toVar()
      const ageRock = tRock.div(life)
      const throwing = coast.z.mul(chance(3).mul(chance(3)).mul(6.2).add(1.6))
      const rocky = home.sub(out.mul(coast.x.sub(chance(4).mul(1.6)))).add(out.mul(tRock.mul(chance(5).mul(1.5))))
      const highRock = throwing.mul(tRock).sub(tRock.mul(tRock).mul(2.6)).add(0.3)

      const t = mix(tRock, tBeach, beach)
      const age = mix(ageRock, ageBeach, beach).toVar()
      const flat = mix(rocky, sandy, beach)
      const alive = step(0, age).mul(step(age, 1))
      const blown = (uBreeze as any).mul(t.mul(age).mul(0.6))
      const at = vec3(flat.x, mix(highRock, highBeach, beach).max(-0.2), flat.y).add(blown).toVar()
      const grown = max(age, 0).pow(0.6)
      const size = mix(mix(float(0.5), chance(6).mul(1.6).add(1.2), grown), mix(float(0.4), luck(4).mul(1.1).add(0.75), grown), beach).mul(alive).mul(step(away, FAR)).toVar()
      const rock = coast.z.mul(step(0.12, coast.z)).mul(0.62)
      const strength = smoothstep(0, 0.12, age).mul(smoothstep(1, 0.25, age)).mul(mix(rock, breaking.mul(0.27), beach)).mul(smoothstep(FAR, FAR * 0.7, away)).toVar()

      const pose = flatPose(at, cameraPosition)
      const angle = seed.x.sub(0.5).mul(4).add(age.mul(seed.y.sub(0.5))).toVar()
      const flip = step(0.5, seed.z).mul(2).sub(1)
      const c = angle.cos()
      const s = angle.sin()
      right.assign(pose.right.mul(c).add(pose.up.mul(s)).mul(flip))
      up.assign(pose.up.mul(c).sub(pose.right.mul(s)))
      towards.assign(pose.towards)
      const seen = length(at.sub(cameraPosition))
      traitsOut.assign(vec4(mix(mix(float(26), float(44), beach), float(62), age.clamp(0, 1)), strength.mul(smoothstep(size.mul(0.7), size.mul(2), seen)), air.sun(at), 0))
      const offset = turned(vec2(positionLocal.x.mul(flip), positionLocal.y), angle.mul(mix(float(1), float(0.35), beach))).mul(size.mul(step(0.004, strength))).mul(mix(vec2(1, 1), vec2(1.45, 0.62), beach))
      return at.add(pose.right.mul(offset.x)).add(pose.up.mul(offset.y))
    })()
    material.colorNode = (Fn as any)(() => {
      const frame = traitsOut.x
      const puff = sixWay(air, sheet, frameCell(sheet, frame), uv(), { right, up, towards }, traitsOut.z, { cell: frameCell(sheet, frame.add(1)), share: fract(frame) })
      const alpha = puff.alpha.mul(traitsOut.y).mul(spaced(0.7)).toVar()
      return vec4(puff.light.mul(1.12).mul(alpha), alpha)
    })()
    this.mesh = staged(geometry, material, 'sea-spray', 2)
  }

  update(eye: THREE.Vector3) {
    if (!this.mesh) return
    const list = this.#coast
    let near = false
    for (let i = 0; i < list.length && !near; i += 16) near = Math.hypot(list[i] - eye.x, list[i + 1] - eye.z) < FAR
    this.mesh.visible = near
  }
}
