const WINDOWS = 9

export const appetite = (live, frames, enough, patience = 5000) => {
  const spent = () => {
    const before = process.memoryUsage().heapUsed
    for (let i = 0; i < frames; i++) live(i)
    return (process.memoryUsage().heapUsed - before) / frames
  }
  const until = performance.now() + patience
  let least = Infinity
  do {
    const whole = Array.from({ length: WINDOWS }, spent).filter((one) => one >= 0).sort((a, b) => a - b)
    if (whole.length) least = Math.min(least, whole[whole.length >> 1])
  } while (least >= enough && performance.now() < until)
  return least
}