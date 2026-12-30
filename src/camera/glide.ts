export class Glide {
  value: number
  speed = 0
  readonly ease: number

  constructor(value = 0, ease = 7) {
    this.value = value
    this.ease = ease
  }

  step(goal: number, dt: number, top: number, push: number, stop = push) {
    const parts = Math.min(24, Math.ceil(dt / 0.006))
    const h = parts ? dt / parts : 0
    for (let i = 0; i < parts; i++) {
      const gap = goal - this.value
      const far = Math.abs(gap)
      const want = Math.sign(gap) * Math.min(top, Math.sqrt(push * far), far * this.ease)
      const change = want - this.speed
      const most = (change * this.speed < 0 ? stop : push) * h
      this.speed += Math.max(-most, Math.min(most, change))
      this.value += this.speed * h
    }
    return this.value
  }

  reset(value: number) {
    this.value = value
    this.speed = 0
  }
}
