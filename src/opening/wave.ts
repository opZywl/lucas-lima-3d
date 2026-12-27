import * as THREE from 'three/webgpu'
import { If, abs, atan, dot, exp, float, fract, getViewPosition, ivec2, length, max, min, mix, normalize, screenUV, sin, smoothstep, step, textureSize, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { uCar, uTime } from '../core/uniforms'

const tone = (hex: string) => {
  const value = parseInt(hex.slice(1), 16)
  return vec3((value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255)
}

const VOID = tone('#110f10')
const INK = tone('#a78bfa')
const SEAM = tone('#e9e0ff')
const CLIMB = 1.5
const LAND = 120
const SQUEEZE = 0.24
const SKY = 170
const DOME = 130
export const DONE = 330
export const ALONE = 1 << 5
export const ALONE_SHADE = 1 << 6

export class Wave {
  readonly live = uniform(0)
  readonly front = uniform(0)
  readonly draft = uniform(0)
  readonly pool = uniform(0)
  readonly fill = uniform(0)
  readonly soft = uniform(0)
  readonly centre = uniform(new THREE.Vector3())
  readonly #ahead = uniform(new THREE.Vector2(0, -1))
  alone = false
  readonly #lens = uniform(new THREE.Matrix4())
  readonly #place = uniform(new THREE.Matrix4())
  readonly #eye = uniform(new THREE.Vector3())

  over(shown: any, beauty: any, depth: any) {
    const out = shown.toVar()
    If(this.live.greaterThan(0.5), () => {
      out.assign(this.#paint(out, beauty, depth))
    })
    return out
  }

  #paint(shown: any, beauty: any, depth: any) {
    const size = vec2((textureSize as any)(beauty, 0))
    const pixel = screenUV.mul(size)
    const spot = ivec2(pixel as any).toVar()
    const rim = min(min(pixel.x, pixel.y), min(size.x.sub(pixel.x), size.y.sub(pixel.y)))
    const read = (x: number, y: number) => depth.load(spot.add(ivec2(x, y))).r
    const here: any = read(0, 0).toVar()
    const near = here.oneMinus().max(1e-7).toVar()
    const across = abs(read(-1, 0).add(read(1, 0)).sub(here.mul(2)))
    const along = abs(read(0, -1).add(read(0, 1)).sub(here.mul(2)))
    const bend = max(across, along).div(near).toVar()
    const world: any = (this.#place as any).mul(vec4((getViewPosition as any)(screenUV, here, this.#lens), 1)).xyz.toVar()
    const centre = this.centre as any
    const flat = world.xz.sub(centre.xz).toVar()
    const wide = length(flat).toVar()
    const rise = max(world.y.sub(centre.y), 0).toVar()
    const open = step(0.999999, here).toVar()
    const ray = normalize(world.sub(this.#eye as any)).toVar()
    const wave = this.#ripple(flat, world).toVar()
    const ground = min(wide, LAND).add(max(wide.sub(LAND), 0).mul(SQUEEZE)).add(rise.mul(min(this.front.mul(0.09).add(0.2), CLIMB)))
    const heaven = float(SKY).add(max(ray.y, 0).mul(DOME))
    const { front, draft, pool, fill } = this
    const away = mix(min(ground, SKY + 60), heaven, open).add(wave.mul(this.#loose())).toVar()

    const crisp = front.mul(0.012).add(0.03)
    const painted = smoothstep(crisp, crisp.negate(), away.sub(front)).toVar()
    const climb = rise.add(wide.mul(0.16)).add(wave.mul(0.07)).toVar()
    const beside = world.xz.sub((uCar as any).xz).toVar()
    const ahead = this.#ahead as any
    const along2 = abs(dot(beside, ahead))
    const across2 = abs(beside.x.mul(ahead.y).sub(beside.y.mul(ahead.x)))
    const pale = smoothstep(pool, pool.mul(0.42), wide).mul(step(rise, 0.08))
    const mine = max(pale, step(across2, 1.45).mul(step(along2, 2.7)).mul(step(0.08, rise)))
    const stood = smoothstep(0.03, -0.03, climb.sub(fill)).mul(open.oneMinus()).mul(mine).toVar()

    const drawn = smoothstep(0, -3, away.sub(draft)).mul(painted.oneMinus()).toVar()
    const edges = smoothstep(0.004, 0.02, bend).mul(open.oneMinus()).mul(step(1.5, rim))
    const cell = world.div(2)
    const thin = near.mul(0).add(length(world.sub(this.#eye as any)).mul(0.0014)).add(0.006)
    const line = (value: any) => smoothstep(thin.mul(1.6), thin.mul(0.4), abs(fract(value.add(0.5)).sub(0.5)))
    const grid = max(line(cell.x), max(line(cell.y), line(cell.z))).mul(smoothstep(90, 20, wide)).mul(open.oneMinus())
    const halo = exp(away.sub(front).max(0).div(front.mul(0.05).add(0.35)).negate()).mul(step(0.02, front)).mul(painted.oneMinus())
    const sheet = mix(VOID, INK, max(edges, grid.mul(0.24)).mul(drawn)).add(INK.mul(halo).mul(0.55))

    const reach = front.mul(0.012).add(0.1)
    const seam = exp(abs(away.sub(front)).div(reach).negate()).mul(step(0.02, front)).toVar()
    const brim = exp(abs(climb.sub(fill)).div(0.05).negate()).mul(smoothstep(pool, pool.mul(0.6), wide)).mul(open.oneMinus()).mul(step(climb, fill.add(0.2)))
    const wet = smoothstep(0, 1, away.sub(front).negate().div(front.mul(0.22).add(1.5))).oneMinus().mul(painted)
    const luma = dot(shown, vec3(0.2126, 0.7152, 0.0722))
    const fresh = mix(shown, mix(vec3(luma), shown, 1.35).mul(1.12), wet)
    const grain = fract(sin(dot(screenUV, vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5).div(255)
    const seen = mix(sheet, fresh, max(painted, stood))
    return mix(seen.add(SEAM.mul(seam.mul(0.85).add(brim.mul(0.7)))).add(grain), shown, this.soft).clamp(0, 1)
  }

  #loose() {
    return min(this.front.mul(0.05).add(0.1), 2.4)
  }

  #ripple(flat: any, world: any) {
    const angle = atan(flat.y, flat.x).toVar()
    const time = uTime as any
    return sin(angle.mul(7).add(time.mul(2.1))).mul(0.5).add(sin(angle.mul(17).sub(time.mul(3.4))).mul(0.3)).add(sin(world.x.mul(0.61).add(world.z.mul(0.83))).mul(0.35))
  }

  stray = (world: any) => {
    const flat = world.xz.sub((this.centre as any).xz).toVar()
    return length(flat).add(this.#ripple(flat, world).mul(this.#loose()))
  }

  aim({ x, z }: THREE.Vector3) {
    const flat = Math.hypot(x, z) || 1
    this.#ahead.value.set(x / flat, z / flat)
  }

  sync(camera: THREE.PerspectiveCamera) {
    this.#lens.value.copy(camera.projectionMatrixInverse)
    this.#place.value.copy(camera.matrixWorld)
    this.#eye.value.setFromMatrixPosition(camera.matrixWorld)
  }
}
