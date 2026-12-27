export class Springs {
  readonly at: Float32Array
  readonly pace: Float32Array

  constructor(count: number) {
    this.at = new Float32Array(count)
    this.pace = new Float32Array(count)
  }

  pull(i: number, goal: number, quick: number, calm: number, dt: number) {
    const { at, pace } = this
    const steps = dt > 0.02 ? 2 : 1
    const h = dt / steps
    for (let k = 0; k < steps; k++) {
      pace[i] += ((goal - at[i]) * quick * quick - pace[i] * 2 * calm * quick) * h
      at[i] += pace[i] * h
    }
    return at[i]
  }

  set(i: number, value: number) {
    this.at[i] = value
    this.pace[i] = 0
  }

  kick(i: number, by: number) {
    this.pace[i] += by
  }
}
