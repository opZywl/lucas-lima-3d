export const weld = (channels: Float32Array[], rate: number, lead: number, seconds: number, blend = 0.08) => {
  const start = Math.round(lead * 0.5 * rate)
  const end = start + Math.round(seconds * rate)
  const span = Math.round(blend * rate)
  for (const data of channels) {
    for (let i = 0; i < span; i++) {
      const amount = i / span
      data[end - span + i] += (data[start - span + i] - data[end - span + i]) * amount
    }
  }
  return { start: start / rate, end: end / rate }
}

export const lateness = (data: Float32Array, rate: number, mark: number) => {
  const reach = Math.min(data.length, Math.round(0.34 * rate))
  let loudest = 0.02
  let at = Math.round(mark * rate)
  for (let i = 0; i < reach; i++) {
    const size = Math.abs(data[i])
    if (size <= loudest) continue
    loudest = size
    at = i
  }
  return at / rate - mark
}
