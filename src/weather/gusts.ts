import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, clamp, cos, cross, float, length, max, normalize, positionLocal, sin, smoothstep, vec3 } from './tsl'
import type { Ctx } from '../core/context'
import type { CarState } from '../types'
import { moving, now, past, seeded, staged, uBreeze } from './air'

const ROOM = 10
const ROWS = 100
const NEAR = 14
const TAIL = 0.46
const LOOP = [0.52, 0.79]
const BENDS = [0.3, 0.85]
const WHITE = new THREE.Color('#fff8ee')

const spread = (t: number) =>
  t < BENDS[0] ? (t / BENDS[0]) * LOOP[0] : t < BENDS[1] ? LOOP[0] + ((t - BENDS[0]) / (BENDS[1] - BENDS[0])) * (LOOP[1] - LOOP[0]) : LOOP[1] + ((t - BENDS[1]) / (1 - BENDS[1])) * (1 - LOOP[1])

export class Gusts {
  readonly mesh: THREE.Mesh
  #starts = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #paths = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #looks = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #ends = new Float32Array(ROOM)
  #random = seeded(9091)
  #next = 0
  #wait = 1
  #rush = 0

  constructor() {
    const positions: number[] = []
    const index: number[] = []
    for (let i = 0; i <= ROWS; i++) {
      const s = spread(i / ROWS)
      positions.push(-1, s, 0, 1, s, 0)
      if (i < ROWS) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2)
    }
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('gustStart', this.#starts)
    geometry.setAttribute('gustPath', this.#paths)
    geometry.setAttribute('gustLook', this.#looks)
    geometry.setIndex(index)
    geometry.instanceCount = ROOM
    for (const data of [this.#starts, this.#paths, this.#looks]) data.setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < ROOM; i++) {
      this.#starts.setXYZW(i, 0, -900, 0, -1000)
      this.#paths.setXYZW(i, 1, 0, 1, 1)
    }
    this.mesh = staged(geometry, this.#material(), 'gusts', 0)
  }

  #material() {
    const start = (attribute as any)('gustStart', 'vec4')
    const path = (attribute as any)('gustPath', 'vec4')
    const look = (attribute as any)('gustLook', 'vec4')
    const material: any = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
    material.name = 'gust'
    const ahead = vec3(path.x, 0, path.y)
    const curve = (s: any, time: any) => {
      const loop = clamp(s.sub(LOOP[0]).div(LOOP[1] - LOOP[0]), 0, 1).mul(Math.PI * 2).toVar()
      const along = s.mul(path.z).add(sin(loop).mul(look.x))
      const high = look.x.mul(cos(loop).oneMinus()).add(sin(s.mul(9).add(look.w.mul(20)).add(time.mul(0.8))).mul(look.y))
      const aside = sin(s.mul(6).add(look.w.mul(50))).mul(look.y).mul(1.4).add(loop.div(Math.PI * 2).mul(look.x).mul(0.5))
      return start.xyz.add(ahead.mul(along)).add(vec3(path.y.negate(), 0, path.x).mul(aside)).add(vec3(0, high, 0))
    }
    const stand = (time: any) => {
      const s = positionLocal.y
      const age = clamp(time.sub(start.w).div(path.w), 0, 1).toVar()
      const head = age.mul(float(2).sub(age)).mul(1 + TAIL)
      const k = head.sub(s).div(TAIL).toVar()
      const shown = clamp(k, 0, 1)
      const fat = sin(shown.mul(Math.PI)).max(0).pow(0.7).mul(smoothstep(1, 0.8, age))
      const at = curve(s, time).toVar()
      const heading = normalize(curve(s.add(0.012), time).sub(curve(s.sub(0.012), time)))
      const side = normalize(cross(heading, cameraPosition.sub(at)))
      const far = length(cameraPosition.sub(at)).toVar()
      const wide = max(far.div(26), clamp(far.div(NEAR), 0, 1)).mul(smoothstep(2.5, 7, far))
      return at.add(side.mul(positionLocal.x).mul(fat).mul(look.z).mul(wide))
    }
    material.positionNode = moving(() => stand(now), () => stand(past))
    material.colorNode = vec3(WHITE.r, WHITE.g, WHITE.b)
    return material
  }

  #blow(time: number, x: number, y: number, z: number, turn: number, long: number, life: number, loop: number, wave: number, thick: number) {
    const i = this.#next
    this.#next = (i + 1) % ROOM
    this.#starts.setXYZW(i, x, y, z, time)
    this.#paths.setXYZW(i, Math.cos(turn), Math.sin(turn), long, life)
    this.#looks.setXYZW(i, loop, wave, thick, this.#random())
    this.#ends[i] = time + life
    this.#starts.needsUpdate = this.#paths.needsUpdate = this.#looks.needsUpdate = true
  }

  update(dt: number, time: number, ctx: Ctx, car: CarState, calm: number) {
    const { ground, camera } = ctx
    const random = this.#random
    const { x, z } = uBreeze.value
    const wind = Math.hypot(x, z)
    this.#wait -= dt * (0.5 + wind * 0.9) * calm
    const { position, forward } = car
    const open = position.y > ground.height(position.x, position.z) - 2.5
    if (this.#wait <= 0 && open) {
      this.#wait = 1.4 + random() * 2.6
      const view = Math.atan2(position.z - camera.position.z, position.x - camera.position.x) + (random() - 0.5) * 1.5
      const away = 9 + random() * 24
      const turn = Math.atan2(z, x) + (random() - 0.5) * 0.35
      const long = 11 + random() * 8
      const px = position.x + Math.cos(view) * away - Math.cos(turn) * long * 0.5
      const pz = position.z + Math.sin(view) * away - Math.sin(turn) * long * 0.5
      const floor = Math.max(ground.height(px, pz), ground.height(px + Math.cos(turn) * long, pz + Math.sin(turn) * long), 0)
      this.#blow(time, px, floor + 1.8 + random() * 4.4, pz, turn, long, 1.5 + random() * 0.8, random() < 0.6 ? 0.75 + random() * 0.55 : 0, 0.28 + random() * 0.25, 0.075 + random() * 0.03)
    }
    const speed = Math.abs(car.speed)
    this.#rush -= dt * calm * Math.min(1, Math.max(0, (speed - 21) / 12) + (car.boost ? 0.8 : 0))
    if (this.#rush > 0 || !open) return
    this.#rush = 0.16
    const side = (random() < 0.5 ? -1 : 1) * (1.55 + random() * 1.3)
    const turn = Math.atan2(-forward.z, -forward.x)
    this.#blow(time, position.x + forward.x * 9 - forward.z * side, position.y + 0.5 + random() * 1.9, position.z + forward.z * 9 + forward.x * side, turn, 9 + random() * 4, 0.42, 0, 0.05, 0.03 + random() * 0.02)
  }
}
