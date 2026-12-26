export interface ClipSpec {
  name: string
  frames: number
  seconds: number
  loop: boolean
  speed: number
}

export class Clip implements ClipSpec {
  readonly name: string
  readonly frames: number
  readonly seconds: number
  readonly loop: boolean
  readonly speed: number
  readonly stride: number
  readonly data: Float32Array

  constructor(spec: ClipSpec, bones: number) {
    this.name = spec.name
    this.frames = spec.frames
    this.seconds = spec.seconds
    this.loop = spec.loop
    this.speed = spec.speed
    this.stride = bones * 4 + 4
    this.data = new Float32Array(this.stride * spec.frames)
  }

  settle() {
    const { data, stride, frames } = this
    for (let f = 1; f < frames; f++) {
      for (let k = 4; k < stride; k += 4) {
        const a = (f - 1) * stride + k
        const b = f * stride + k
        if (data[a] * data[b] + data[a + 1] * data[b + 1] + data[a + 2] * data[b + 2] + data[a + 3] * data[b + 3] < 0) for (let i = 0; i < 4; i++) data[b + i] *= -1
      }
    }
    return this
  }
}
