import { Break, Fn, If, Loop, cameraFar, cameraNear, cameraProjectionMatrix, float, fract, getScreenPosition, interleavedGradientNoise, min, perspectiveDepthToViewZ, pow, screenCoordinate, smoothstep, vec4, viewportDepthTexture, viewportTexture } from 'three/tsl'
import { uTime } from './uniforms'

const picture = (viewportTexture as any)()
const depths = (viewportDepthTexture as any)()

export const backdropColor = (at: any) => picture.sample(at).level(0).rgb
export const backdropDepth = (at: any) => (perspectiveDepthToViewZ as any)(depths.sample(at).level(0).r, cameraNear, cameraFar)
export const flicker = () => (interleavedGradientNoise as any)(screenCoordinate.xy.add(fract(uTime.mul(7.13)).mul(61)))

export const traceScene = (Fn as any)(([origin, heading, seed]: [any, any, any]) => {
  const found = vec4(0).toVar()
  const reach = float(1).toVar()
  const before = float(0).toVar()
  ;(Loop as any)(20, ({ i }: any) => {
    reach.assign(pow(float(1.38), float(i).add(seed)).mul(0.9))
    const point = origin.add(heading.mul(reach)).toVar()
    const at = (getScreenPosition as any)(point, cameraProjectionMatrix).toVar()
    If(at.x.lessThan(0).or(at.x.greaterThan(1)).or(at.y.lessThan(0)).or(at.y.greaterThan(1)).or(point.z.greaterThan(-0.2)), () => {
      ;(Break as any)()
    })
    const over = backdropDepth(at).sub(point.z)
    If(over.greaterThan(0).and(over.lessThan(reach.mul(0.42).add(1.5))), () => {
      const near = before.toVar()
      const far = reach.toVar()
      ;(Loop as any)(4, () => {
        const middle = near.add(far).mul(0.5).toVar()
        const guess = origin.add(heading.mul(middle)).toVar()
        If(backdropDepth((getScreenPosition as any)(guess, cameraProjectionMatrix)).greaterThan(guess.z), () => {
          far.assign(middle)
        }).Else(() => {
          near.assign(middle)
        })
      })
      const hit = (getScreenPosition as any)(origin.add(heading.mul(far)), cameraProjectionMatrix).toVar()
      const rim = min(min(hit.x, hit.x.oneMinus()), min(hit.y, hit.y.oneMinus()))
      found.assign(vec4(backdropColor(hit), smoothstep(0, 0.08, rim).mul(smoothstep(420, 160, far))))
      ;(Break as any)()
    })
    before.assign(reach)
  })
  return found
})
