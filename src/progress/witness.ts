import { Sphere, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { Sight } from '../content/sight.ts'
import type { Vec3Like } from '../types'

const MET = 110
const SEEN = 360
const BULK = 4

interface Walls {
  clearance(from: Vector3, to: Vector3, filter: 'camera'): number
}

export class Witness {
  #car: Vec3Like
  #camera: PerspectiveCamera
  #walls: Walls
  #sight = new Sight()
  #beast = new Sphere(new Vector3(), BULK)

  constructor(car: Vec3Like, camera: PerspectiveCamera, walls: Walls) {
    this.#car = car
    this.#camera = camera
    this.#walls = walls
  }

  near = ({ x, z }: Vec3Like) => Math.hypot(x - this.#car.x, z - this.#car.z) < MET

  sees = ({ x, y, z }: Vec3Like) => {
    const sight = this.#sight
    const beast = this.#beast
    const { center } = beast
    center.set(x, y + BULK, z)
    if (center.y < 0) return false
    sight.aim(this.#camera)
    const { eye } = sight
    const away = eye.distanceTo(center)
    if (away > SEEN || !sight.sees(beast, 0)) return false
    return this.#walls.clearance(eye, center, 'camera') * away >= away - BULK
  }
}
