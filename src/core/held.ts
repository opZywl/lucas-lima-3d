import { float, max, min } from 'three/tsl'

const SPAN = 0.8
const TOP = 0.92

const peakOf = (colour: any): any => max(colour.r, max(colour.g, colour.b))

export const hold = (colour: any): any => {
  const peak = peakOf(colour).toVar()
  const over = peak.sub(1).max(0).toVar()
  return colour.mul(min(peak, 1).add(over.div(over.div(SPAN).add(1))).div(max(peak, 0.0001)))
}

export const release = (colour: any): any => {
  const peak = peakOf(colour).toVar()
  const over = peak.sub(1).clamp(0, SPAN * TOP).toVar()
  return colour.mul(min(peak, 1).add(over.div(float(1).sub(over.div(SPAN)))).div(max(peak, 0.0001)))
}
