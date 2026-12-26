import { Color, Vector3, Vector4 } from 'three/webgpu'
import { renderGroup, uniform, uniformArray } from 'three/tsl'

const common: any[] = []
let sealed = false
let count = 0

export const shared = ((value: any, type?: any) => {
  const node = (uniform as any)(value, type).setGroup(renderGroup).setName(`common${count++}`)
  if (!sealed) common.push(node)
  return node
}) as typeof uniform

export const sharedArray = ((values: any, type?: any) => (uniformArray as any)(values, type).setGroup(renderGroup)) as typeof uniformArray

export const seal = (first: any[]) => {
  common.unshift(...first)
  sealed = true
  return common
}

export const uTime = shared(0)
export const uDelta = shared(1 / 60)
export const uWind = shared(new Vector3(0.8, 0, 0.35))
export const uCar = shared(new Vector3())
export const uCarVelocity = shared(new Vector3())
export const uFocus = shared(new Vector3())
export const uEye = shared(new Vector3())
export const uZoom = shared(1)
export const uWeights = shared(new Vector4(1, 0, 0, 0))
export const uNight = shared(1)
export const uWet = shared(0)
export const uLamp = shared(1)
export const uSunDirection = shared(new Vector3(0.4, 0.8, 0.3))
export const uOrbDirection = shared(new Vector3(0.4, 0.8, 0.3))
export const uSunColor = shared(new Color(1, 1, 1))
