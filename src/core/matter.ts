import * as THREE from 'three/webgpu'
import { Fn, If, attribute, clamp, float, floor, hash, int, ivec2, length, max, mix, modelWorldMatrix, normalLocal, normalWorld, normalWorldGeometry, normalize, positionWorld, smoothstep, step, texture, textureLoad, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import type { WorldMaps } from '../terrain/maps'
import { growing } from './grow'
import { uEye, uLamp, uNight, uWet, uZoom } from './uniforms'

export const LIGHT_RANGE = 8
export const BULB = -1
const LIGHT_KNEE = 2.4
const BULB_SIZE = 0.06
const BULB_SPAN = 0.0015
const BULB_LEAST = 0.12
const COLUMNS = 8
const ROWS = 512

const wanted = (place: any): any => length(place.sub(uEye)).mul(uZoom).mul(BULB_SPAN).max(0.001)

export interface Look {
  name: string
  tint: THREE.Color
  ink: THREE.Color
  chalk: THREE.Color
  layer: number
  power: number
  rough: number
  soak: number
  snow: number
  glow: THREE.Color
  dusk: number
  vary: number
}

export class Matter {
  readonly names: string[] = []
  readonly #cells = new Float32Array(COLUMNS * ROWS * 4)
  readonly #table: THREE.DataTexture
  readonly #maps: WorldMaps
  readonly #noise: THREE.Texture
  readonly #strokes: THREE.Texture
  readonly #made = new Map<boolean, THREE.MeshStandardNodeMaterial>()

  constructor(maps: WorldMaps, noise: THREE.Texture, strokes: THREE.Texture) {
    this.#maps = maps
    this.#noise = noise
    this.#strokes = strokes
    this.#table = new THREE.DataTexture(this.#cells, COLUMNS, ROWS, THREE.RGBAFormat, THREE.FloatType)
    this.#table.needsUpdate = true
  }

  add({ name, tint, ink, chalk, layer, power, rough, soak, snow, glow, dusk, vary }: Look) {
    const row = this.names.length
    if (row >= ROWS) throw new Error('tabela de materiais cheia')
    this.names.push(name)
    const lines = [
      [tint.r, tint.g, tint.b, power],
      [ink.r, ink.g, ink.b, layer],
      [chalk.r, chalk.g, chalk.b, rough],
      [glow.r, glow.g, glow.b, dusk],
      [soak, snow, vary, glow.r + glow.g + glow.b > 0 ? 1 : 0]
    ]
    lines.forEach((line, i) => this.#cells.set(line, (row * COLUMNS + i) * 4))
    this.#table.needsUpdate = true
    return row
  }

  material(snowy: boolean) {
    let material = this.#made.get(snowy)
    if (!material) this.#made.set(snowy, (material = this.#draw(snowy)))
    return material
  }

  #draw(snowy: boolean) {
    const maps = this.#maps
    const code = (attribute as any)('matter', 'vec4')
    const row = int(code.x.mul(255).add(code.y.mul(65280)).add(0.5))
    const cell = (column: number, name: string) => (varying as any)((textureLoad as any)(this.#table, ivec2(int(column), row)), name).setInterpolation(THREE.InterpolationSamplingType.FLAT, THREE.InterpolationSamplingMode.EITHER)
    const tint = cell(0, 'vTint')
    const ink = cell(1, 'vInk')
    const chalk = cell(2, 'vChalk')
    const shine = cell(3, 'vShine')
    const habit = cell(4, 'vHabit')
    const baked = (varying as any)(code.z, 'vBaked')
    const light = (attribute as any)('color', 'vec4')
    const drift = (texture as any)(this.#noise, positionWorld.xz.add(positionWorld.y.mul(vec2(0.71, 0.43))).div(9)).r
    const mark = (texture as any)(this.#strokes, uv()).depth(int(ink.a.add(0.5))).r.mul(2).sub(1).mul(tint.a).toVar()
    let tone: any = mix(mix(tint.rgb, ink.rgb, mark.negate().max(0)), chalk.rgb, mark.max(0))
    tone = tone.mul(mix(vec3(0.9, 0.88, 0.95), vec3(1.05, 1.04, 1), max(smoothstep(0.44, 0.56, drift), habit.a)))
    let rough: any = chalk.a
    if (snowy) {
      const cover = smoothstep(0.66, 0.8, normalWorldGeometry.y.add(drift.sub(0.5).mul(0.7))).mul(maps.snow(positionWorld.xz)).mul(habit.y).toVar()
      tone = mix(tone, vec3(0.86, 0.93, 1), cover)
      rough = mix(rough, float(0.9), cover)
    }
    tone = tone.toVar()
    const soaked = uWet.mul(smoothstep(0.35, 0.9, normalWorld.y)).mul(habit.x)
    const lamp = (Fn as any)(() => {
      const near = vec3(0).toVar()
      If(baked.greaterThan(0.5), () => {
        const own = light.rgb.mul(light.rgb).mul(LIGHT_RANGE).toVar()
        near.assign(own.div(max(own.r, own.g, own.b).div(LIGHT_KNEE).add(1)).mul(uLamp))
      }).Else(() => {
        const pool = maps.lamps(positionWorld).mul(smoothstep(-1, 1, normalWorld.y).mul(0.5).add(0.5)).toVar()
        near.assign(pool.mul(mix(vec3(1.9, 1.35, 0.72), vec3(1), clamp(pool.r.sub(pool.b).mul(4), 0, 1))).mul(light.a).div(Math.PI))
      })
      return near
    })()
    const pane = floor(positionWorld.xz.mul(0.62)).add(floor(positionWorld.y.mul(0.4)).mul(17))
    const variety = mix(float(0.28), float(1.25), (hash as any)(pane.x.mul(13.1).add(pane.y.mul(71.7))))
    const shy: any = float(BULB_SIZE).div(wanted(positionWorld)).min(1)
    const dim: any = mix(float(1), shy.mul(shy).max(BULB_LEAST), step(habit.z, -0.5))
    const glow = shine.rgb.mul(mix(float(1), smoothstep(0.12, 0.6, uNight), shine.a)).mul(mix(float(1), variety, habit.z.max(0))).mul(dim)
    const material = new THREE.MeshStandardNodeMaterial()
    material.name = snowy ? 'matter snowy' : 'matter'
    material.positionNode = growing((place) => {
      If((textureLoad as any)(this.#table, ivec2(int(4), row)).z.lessThan(-0.5), () => {
        const swell = wanted((modelWorldMatrix as any).mul(vec4(place, 1)).xyz).sub(BULB_SIZE).clamp(0, 0.4)
        place.addAssign(normalize(normalLocal).mul(swell))
      })
    })
    material.colorNode = tone
    material.roughnessNode = clamp(mix(rough, rough.mul(0.45), soaked), 0.03, 1)
    material.metalnessNode = float(0)
    material.aoNode = light.a
    material.emissiveNode = tone.mul(lamp).add(glow)
    material.userData.baked = true
    return material
  }

  dispose() {
    for (const material of this.#made.values()) material.dispose()
    this.#table.dispose()
    this.#strokes.dispose()
  }
}
