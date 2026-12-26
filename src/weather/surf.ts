import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, float, floor, fract, hash, length, max, mix, sin, smoothstep, step, texture, vec3 } from './tsl'
import { cards, seeded, seedOf, staged, uBreeze, type Air } from './air'
import { alive, pop, puffy } from './puffy'
import { shoreline } from './shoreline'
import { SURF_LENGTH, SURF_PERIOD } from '../water/waves'

const SPACING = { low: 12, medium: 8, high: 6, ultra: 5 }
const BEACH = 7
const ROCK = 5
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

  constructor(air: Air, shore: THREE.Texture) {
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
    const noise = air.maps.noise
    const material = puffy('surf', (time) => {
      const beach = step(0.3, coast.y).toVar()
      const home = anchor.xy
      const out = anchor.zw
      const away = length(vec3(home.x, 0, home.y).sub(cameraPosition)).toVar()

      const span = seed.x.mul(0.6).add(0.9).toVar()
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
      const sandy = home.add(out.mul(distance.sub(coast.x))).sub(out.mul(tBeach.mul(luck(3).mul(1.8).add(2.2))))
      const highBeach = power.mul(0.42).add(luck(2).mul(1.6).add(0.7).mul(power).mul(tBeach)).sub(tBeach.mul(tBeach).mul(1.8))

      const sway = (texture as any)(noise, home.div(83)).level(1).r.mul(19)
      const crest = floor(time.mul(SLOSH).add(sway).sub(Math.PI / 2).div(Math.PI * 2)).toVar()
      const chance = (k: number) => (fract as any)(sin(crest.mul(17.13).add(seed.w.mul(91.7)).add(k)).mul(24634.63))
      const bornRock = crest.mul(Math.PI * 2).add(Math.PI / 2).sub(sway).div(SLOSH).add(chance(1).mul(0.3))
      const life = chance(2).mul(0.5).add(1.1).toVar()
      const tRock = time.sub(bornRock).toVar()
      const throwing = coast.z.mul(chance(3).mul(4.4).add(3.2))
      const rocky = home.sub(out.mul(coast.x.sub(chance(4).mul(1.6)))).add(out.mul(tRock.mul(chance(5).mul(1.5))))
      const highRock = throwing.mul(tRock).sub(tRock.mul(tRock).mul(4.2)).add(0.1)

      const t = mix(tRock, tBeach, beach)
      const age = mix(tRock.div(life), tBeach.div(span), beach).toVar()
      const flat = mix(rocky, sandy, beach)
      const at = vec3(flat.x, mix(highRock, highBeach, beach).max(-0.3), flat.y).add((uBreeze as any).mul(t.mul(age).mul(0.3))).toVar()
      const rock = smoothstep(0.1, 0.5, coast.z)
      const girth = mix(chance(6).mul(0.42).add(0.3), luck(4).mul(0.26).add(0.2), beach).mul(mix(rock, smoothstep(0.2, 0.62, breaking), beach))
      const seen = length(at.sub(cameraPosition)).toVar()
      const size = girth.mul(pop(age)).mul(alive(age)).mul(step(away, FAR)).mul(max(seen.div(90), 1)).mul(smoothstep(girth, girth.mul(2.4).add(0.4), seen))
      return { at, size, tone: mix(vec3(0.72, 0.93, 1), vec3(1, 1, 1), step(0.35, seed.z)), glow: float(0.3), turn: seed.x.mul(6.28).add(age.mul(seed.y.sub(0.5)).mul(2)) }
    })
    this.mesh = staged(geometry, material, 'sea-spray', 0)
  }

  update(eye: THREE.Vector3) {
    if (!this.mesh) return
    const list = this.#coast
    let near = false
    for (let i = 0; i < list.length && !near; i += 16) near = Math.hypot(list[i] - eye.x, list[i + 1] - eye.z) < FAR
    this.mesh.visible = near
  }
}
