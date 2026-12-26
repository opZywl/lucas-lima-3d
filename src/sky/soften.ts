import { Fn, float, texture, vec2 } from 'three/tsl'

type Tap = [weight: any, offset: any]

const narrow = (part: any): Tap[] => {
  const first = float(3).sub(part.mul(2)).toVar()
  const last = part.mul(2).add(1).toVar()
  return [
    [first, float(2).sub(part).div(first).sub(1).toVar()],
    [last, part.div(last).add(1).toVar()]
  ]
}

const wide = (part: any): Tap[] => {
  const first = float(4).sub(part.mul(3)).toVar()
  const last = part.mul(3).add(1).toVar()
  return [
    [first, float(3).sub(part.mul(2)).div(first).sub(2).toVar()],
    [float(7), part.add(3).div(7).toVar()],
    [last, part.div(last).add(2).toVar()]
  ]
}

export const soften = (side: number, broad: boolean): any =>
  (Fn as any)(({ depthTexture, shadowCoord }: any) => {
    const spot = shadowCoord.xy.mul(side).add(0.5).toVar()
    const base = spot.floor().toVar()
    const part = spot.sub(base).toVar()
    const across = broad ? wide(part.x) : narrow(part.x)
    const down = broad ? wide(part.y) : narrow(part.y)
    const light = float(0).toVar()
    for (const [tall, y] of down) {
      for (const [long, x] of across) {
        const seen = (texture as any)(depthTexture, base.sub(0.5).add(vec2(x, y)).div(side)).compare(shadowCoord.z)
        light.addAssign(seen.mul(tall).mul(long))
      }
    }
    return light.div(broad ? 144 : 16)
  })
