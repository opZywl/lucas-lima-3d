import { Fn, cross, dFdx, dFdy, dot, normalViewGeometry, normalize, positionView, sign } from 'three/tsl'

export const emboss = (Fn as any)(([height]: any[]) => {
  const px = dFdx(positionView)
  const py = dFdy(positionView)
  const n = normalize(normalViewGeometry)
  const a = cross(py, n)
  const b = cross(n, px)
  const area = dot(px, a)
  const slope = sign(area).mul(dFdx(height).mul(a).add(dFdy(height).mul(b)))
  return normalize(area.abs().mul(n).sub(slope))
})
