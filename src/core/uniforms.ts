import { Color, Vector3, Vector4 } from 'three/webgpu'
import { uniform } from 'three/tsl'

export const uTime = uniform(0)
export const uDelta = uniform(1 / 60)
export const uWind = uniform(new Vector3(0.8, 0, 0.35))
export const uCar = uniform(new Vector3())
export const uCarVelocity = uniform(new Vector3())
export const uFocus = uniform(new Vector3())
export const uWeights = uniform(new Vector4(1, 0, 0, 0))
export const uNight = uniform(1)
export const uWet = uniform(0)
export const uSunDirection = uniform(new Vector3(0.4, 0.8, 0.3))
export const uSunColor = uniform(new Color(1, 1, 1))
