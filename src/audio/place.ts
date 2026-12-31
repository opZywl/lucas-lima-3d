export interface Place {
  name?: string
  region?: string
  at: readonly [number, number, number]
  kind?: unknown
  radius?: number
  yaw?: number
  width?: number
  height?: number
}

export const WALL = { level: 0.65, tone: 0.85 }

export const createPlace = (context: BaseAudioContext, near: number, out: AudioNode) => {
  const panner = context.createPanner()
  panner.panningModel = 'equalpower'
  panner.distanceModel = 'inverse'
  panner.refDistance = near
  panner.rolloffFactor = 1
  panner.maxDistance = 900
  panner.connect(out)
  return panner
}

const STILL = 0.001

const put = (param: AudioParam, value: number) => {
  if (Math.abs(param.value - value) > STILL) param.value = value
}

export const move = (panner: PannerNode, x: number, y: number, z: number) => {
  if (!panner.positionX) return panner.setPosition(x, y, z)
  put(panner.positionX, x)
  put(panner.positionY, y)
  put(panner.positionZ, z)
}

export const face = (listener: AudioListener, m: ArrayLike<number>) => {
  if (!listener.positionX) {
    listener.setPosition(m[12], m[13], m[14])
    listener.setOrientation(-m[8], -m[9], -m[10], m[4], m[5], m[6])
    return
  }
  put(listener.positionX, m[12])
  put(listener.positionY, m[13])
  put(listener.positionZ, m[14])
  put(listener.forwardX, -m[8])
  put(listener.forwardY, -m[9])
  put(listener.forwardZ, -m[10])
  put(listener.upX, m[4])
  put(listener.upY, m[5])
  put(listener.upZ, m[6])
}
