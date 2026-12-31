export interface Room {
  left: number
  top: number
  width: number
  height: number
}

export interface Stage {
  room: Room
  width: number
  height: number
}

const LONG = 4.4
const TALL = 4.2
const USUAL = { aside: 0.15, from: 0.4, to: 0.85 }

export const scaleOf = ({ width, height }: Pick<Room, 'width' | 'height'>) => Math.min(width / LONG, height / TALL)

export const stageBeside = (panel: Room, width: number, height: number): Stage | null => {
  const right = panel.left + panel.width
  const bottom = panel.top + panel.height
  const half = height * USUAL.aside
  if (panel.left > width / 2 + half || right < width / 2 - half || panel.top > height * USUAL.to || bottom < height * USUAL.from) return null
  const sides = [
    { left: 0, top: 0, width: panel.left, height },
    { left: right, top: 0, width: width - right, height },
    { left: 0, top: 0, width, height: panel.top },
    { left: 0, top: bottom, width, height: height - bottom }
  ]
  return { room: sides.reduce((best, side) => (scaleOf(side) > scaleOf(best) ? side : best)), width, height }
}
