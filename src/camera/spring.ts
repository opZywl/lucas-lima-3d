export class Spring {
  value = 0
  speed = 0
  readonly pull: number
  readonly drag: number

  constructor(pull: number, drag: number) {
    this.pull = pull
    this.drag = drag
  }

  step(dt: number) {
    const parts = Math.min(24, Math.ceil(dt / 0.006))
    const h = parts ? dt / parts : 0
    for (let i = 0; i < parts; i++) {
      this.speed -= (this.value * this.pull + this.speed * this.drag) * h
      this.value += this.speed * h
    }
    return this.value
  }

  reset() {
    this.value = this.speed = 0
  }
}
