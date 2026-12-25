const DAY = 86400

export const localSeconds = (now: number, zone: number) => {
  const seconds = (now / 1000 - zone * 60) % DAY
  return seconds < 0 ? seconds + DAY : seconds
}

export function handAngle(period: number, seconds: number) {
  const share = (value: number) => ((value % period) / period) * Math.PI * 2
  if (period > 60) return share(seconds)
  const whole = Math.floor(seconds)
  const late = seconds - whole
  const settle = 1 - Math.exp(-late * 22) * Math.cos(late * 48)
  return share(whole - 1 + DAY) + (settle * Math.PI * 2) / period
}
