export const DRAG = 2.2
export const SINK = 1.5

export const riseAt = (y: number, speed: number, t: number) => y + ((speed + SINK) / DRAG) * (1 - Math.exp(-DRAG * t)) - SINK * t

export const apex = (speed: number) => (speed > 0 ? Math.log((speed + SINK) / SINK) / DRAG : 0)

export function landing(y: number, speed: number, floor: number) {
  let low = apex(speed)
  const fall = Math.max(0, riseAt(y, speed, low) - floor)
  let high = low + fall / SINK + 1 / DRAG
  for (let i = 0; i < 12; i++) {
    const middle = (low + high) / 2
    if (riseAt(y, speed, middle) > floor) low = middle
    else high = middle
  }
  return (low + high) / 2
}

export const reachAt = (speed: number, t: number) => (speed / DRAG) * (1 - Math.exp(-DRAG * t))
