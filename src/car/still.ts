import * as nodes from 'three/tsl'

const { Fn, cameraPosition, cameraViewMatrix, max, mrt, normalize, positionPrevious, positionWorld, vec4, velocity } = nodes as any

export const settled = (place: () => any): any =>
  Fn((_: any, builder: any) => {
    const spot = place().toVar()
    if (builder.needsPreviousData?.()) positionPrevious.assign(spot)
    return spot
  })()

const still = (spot: any): any => {
  const place = vec4(spot, 1)
  const now = velocity.currentProjectionMatrix.mul(cameraViewMatrix).mul(place)
  const before = velocity.previousProjectionMatrix.mul(velocity.previousCameraViewMatrix).mul(place)
  return mrt({ velocity: now.xy.div(now.w).sub(before.xy.div(before.w)).add(velocity.mul(0)) })
}

export const groundMotion = () => still(positionWorld)

export const motionBehind = (ground: any) => {
  const ray = normalize(positionWorld.sub(cameraPosition)).toVar()
  const reach = cameraPosition.y.sub(ground).max(0.05).div(max(ray.y.negate(), 0.002)).min(600)
  return still(cameraPosition.add(ray.mul(reach)))
}
