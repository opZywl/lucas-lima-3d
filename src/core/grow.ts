import { Fn, If, batchIndirectIndex, int, ivec2, length, positionLocal, smoothstep, textureLoad, textureSize, vec3 } from 'three/tsl'
import { uEye } from './uniforms'

const FULL = 0.84

export const growing = (finish: (place: any) => void = () => {}): any =>
  (Fn as any)(({ object }: any) => {
    const place = (positionLocal as any).toVar()
    if (object.isBatchedMesh) {
      const board = (textureLoad as any)(object._matricesTexture).onObjectUpdate((frame: any) => frame.object._matricesTexture)
      const side = int((textureSize as any)(board, 0).x).toVar()
      const first = int(batchIndirectIndex as any).mul(4).toVar()
      const at = ivec2(first.mod(side) as any, first.div(side) as any).toVar()
      const traits = vec3((textureLoad as any)(board, at).w, (textureLoad as any)(board, at.add(ivec2(1, 0))).w, 0).toVar()
      If(traits.x.greaterThan(0), () => {
        const foot = (textureLoad as any)(board, at.add(ivec2(3, 0))).xyz.sub(vec3(0, traits.y, 0)).toVar()
        const size = smoothstep(traits.x, traits.x.mul(FULL), length(foot.sub(uEye)))
        place.assign(foot.add(place.sub(foot).mul(size)))
      })
    }
    finish(place)
    return place
  })()
