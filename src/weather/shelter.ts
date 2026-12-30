import * as THREE from 'three/webgpu'
import { max, smoothstep, step, texture } from './tsl'
import { shared } from '../core/uniforms'

const SIDE = 144
const OPEN = -1000
const ABOVE = 80
const ROOF = 2.1

const heights = new Uint16Array(SIDE * SIDE).fill(THREE.DataUtils.toHalfFloat(OPEN))
const map = new THREE.DataTexture(heights, SIDE, SIDE, THREE.RedFormat, THREE.HalfFloatType)
map.minFilter = map.magFilter = THREE.NearestFilter
map.needsUpdate = true

const uFrame = shared(new THREE.Vector3(0, 0, 1))
const uDen = shared(new THREE.Vector4(0, 0, 1, 0))
const uDepth = shared(new THREE.Vector4(1, 1, 0, OPEN))

export const roofOver = (x: number, z: number, turn: number, wide: number, open: number, shut: number, top: number) => {
  uDen.value.set(x, z, Math.cos(turn), Math.sin(turn))
  uDepth.value.set(wide, open, shut, top)
}

export const roofed = (point: any) => {
  const spot = point.xz.sub((uFrame as any).xy).div((uFrame as any).z).add(0.5).toVar()
  const inside = step(0, spot.x).mul(step(spot.x, 1)).mul(step(0, spot.y)).mul(step(spot.y, 1))
  const roof = (texture as any)(map, spot).level(0).r
  const away = point.xz.sub((uDen as any).xy).toVar()
  const { z: c, w: s } = uDen as any
  const { x: wide, y: open, z: shut, w: top } = uDepth as any
  const ahead = away.x.mul(s).add(away.y.mul(c)).toVar()
  const across = away.x.mul(c).sub(away.y.mul(s)).abs()
  const den = smoothstep(open, shut, ahead).mul(step(wide.negate().mul(2), ahead)).mul(step(across, wide)).mul(step(point.y, top))
  return max(smoothstep(0.1, 0.7, roof.sub(point.y)).mul(inside), den)
}

type Probe = (x: number, y: number, z: number, reach: number) => number | null

export class Shelter {
  #probe: Probe
  #ground: (x: number, z: number) => number
  #next = -1
  #x = 0
  #z = 0
  #wide = 1

  constructor(probe: Probe, ground: (x: number, z: number) => number) {
    this.#probe = probe
    this.#ground = ground
  }

  get busy() {
    return this.#next >= 0
  }

  cover(x: number, z: number, wide: number) {
    this.#x = x
    this.#z = z
    this.#wide = wide
    this.#next = 0
  }

  work(budget: number) {
    if (this.#next < 0) return
    const until = performance.now() + budget
    const cell = this.#wide / SIDE
    let i = this.#next
    for (; i < SIDE * SIDE && performance.now() < until; i++) {
      const x = this.#x - this.#wide / 2 + ((i % SIDE) + 0.5) * cell
      const z = this.#z - this.#wide / 2 + (Math.floor(i / SIDE) + 0.5) * cell
      const floor = this.#ground(x, z)
      const hit = this.#probe(x, floor + ABOVE, z, ABOVE)
      heights[i] = THREE.DataUtils.toHalfFloat(hit !== null && hit > floor + ROOF ? hit : OPEN)
    }
    this.#next = i
    if (i < SIDE * SIDE) return
    this.#next = -1
    ;(uFrame as any).value.set(this.#x, this.#z, this.#wide)
    map.needsUpdate = true
  }
}
