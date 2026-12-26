export class Spring {
  value: number
  speed = 0
  readonly #pull: number
  readonly #ease: number
  readonly #beat: number

  constructor(value = 0, pull = 190, drag = 13) {
    this.value = value
    this.#pull = pull
    this.#ease = drag / 2
    this.#beat = Math.sqrt(Math.max(1e-4, pull - this.#ease ** 2))
  }

  step(target: number, dt: number) {
    const off = this.value - target
    const fade = Math.exp(-this.#ease * dt)
    const c = Math.cos(this.#beat * dt)
    const s = Math.sin(this.#beat * dt) / this.#beat
    const { speed } = this
    this.value = target + fade * (off * c + (speed + this.#ease * off) * s)
    this.speed = fade * (speed * c - (this.#ease * speed + this.#pull * off) * s)
    return this.value
  }

  kick(speed: number) {
    this.speed += speed
  }

  rest(value: number) {
    this.value = value
    this.speed = 0
  }
}

export const nearTurn = (angle: number, from: number) => {
  const gap = (angle - from) % (Math.PI * 2)
  return from + (gap > Math.PI ? gap - Math.PI * 2 : gap < -Math.PI ? gap + Math.PI * 2 : gap)
}
