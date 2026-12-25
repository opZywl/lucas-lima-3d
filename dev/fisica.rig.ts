import { Quaternion, Vector3 } from 'three'
import { Events } from '../src/core/events.ts'
import { Vehicle, type DriveInput } from '../src/physics/vehicle.ts'
import { Physics } from '../src/physics/world.ts'
import type { CarState } from '../src/types.ts'
import { createGround, sampleHeights, type GroundOptions } from './fisica.track.ts'

export interface RigOptions extends GroundOptions {
  size?: number
  cell?: number
  car?: boolean
}

export const createCarState = (): CarState => ({
  position: new Vector3() as never,
  quaternion: new Quaternion() as never,
  velocity: new Vector3() as never,
  forward: new Vector3(0, 0, -1) as never,
  speed: 0,
  steer: 0,
  throttle: 0,
  brake: 0,
  reverse: false,
  rpm: 0,
  gear: 1,
  load: 0,
  airborne: false,
  boost: false,
  submerged: 0,
  lights: false,
  wheels: Array.from({ length: 4 }, () => ({ center: new Vector3() as never, contactPoint: new Vector3() as never, steer: 0, spin: 0, compression: 0, contact: false, surface: 'asphalt' as const, slip: 0 }))
})

export const upright = ({ quaternion: q }: CarState) => 1 - 2 * (q.x * q.x + q.z * q.z)

export type Driver = (car: Vehicle, time: number) => Partial<DriveInput> | void

export const createRig = async (options: RigOptions = {}) => {
  const { size = 400, cell = 2, car = true } = options
  const ground = createGround(options, () => new Vector3() as never)
  const events = new Events()
  const physics = await Physics.create({ ground, events })
  physics.setTerrain(sampleHeights(ground, size, cell))
  const state = createCarState()
  const vehicle = (car ? new Vehicle(physics, state) : null) as Vehicle
  const run = (seconds: number, driver?: Driver, each?: (time: number) => boolean | void, dt = 1 / 60) => {
    const frames = Math.round(seconds / dt)
    for (let i = 0; i < frames; i++) {
      const input = driver?.(vehicle, i * dt)
      if (input) vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...input })
      physics.update(dt)
      if (each?.((i + 1) * dt)) return (i + 1) * dt
    }
    return seconds
  }
  return { physics, vehicle, state, events, ground, run }
}

export type Rig = Awaited<ReturnType<typeof createRig>>
