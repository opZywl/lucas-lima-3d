import { Fn, If, abs, dot, float, length, max, min, mix, smoothstep, sqrt, vec2, vec3 } from 'three/tsl'

const segment = (p: any, a: any, b: any) => {
  const line = b.sub(a)
  const t = dot(p.sub(a), line).div(dot(line, line).max(1e-6)).clamp(0, 1)
  return length(p.sub(a).sub(line.mul(t)))
}

export const paintFace = (Fn as any)(([rest, skin, brow, eyes, brows, mouth, edge]: any[]) => {
  const out = vec3(skin).toVar()
  const ink = vec3(0.026, 0.018, 0.052)
  const white = vec3(1, 1, 1)
  const cover = (d: any) => smoothstep(edge, edge.negate(), d)
  const lay = (color: any, amount: any) => out.assign(mix(out, color, amount))
  const { x, y } = rest
  const side = x.lessThan(0).select(float(-1), float(1))
  const ax: any = abs(x)
  lay(vec3(1, 0.3, 0.3), smoothstep(1, 0.35, length(vec2(ax.sub(0.134).div(0.042), y.sub(1.345).div(0.029)))).mul(0.4))

  const open = eyes.x
  const at = vec2(x.sub(side.mul(0.081)), y.sub(1.416)).toVar()
  const look = at.sub(vec2(eyes.y.mul(0.017), eyes.z.mul(0.015))).toVar()
  const kind = eyes.w
  If(kind.lessThan(0.5), () => {
    const tall = open.max(0.09)
    const shell = vec2(0.0425, tall.mul(0.058).max(0.0085))
    const iris = vec2(tall.min(1.25).mul(0.006).add(0.0275), min(tall, 1.05).mul(0.047).max(0.0085))
    const outside = length(at.div(shell)).sub(1).mul(min(shell.x, shell.y))
    lay(white, cover(outside).mul(smoothstep(0.3, 0.55, open)))
    const dark = max(length(look.div(iris)).sub(1).mul(min(iris.x, iris.y)), outside)
    lay(ink, cover(dark))
    lay(white, cover(length(look.sub(vec2(0.0095, tall.mul(0.018)))).sub(0.0098)).mul(smoothstep(0.35, 0.6, open)))
  }).ElseIf(kind.lessThan(1.5), () => {
    const low = vec2(at.x, at.y.add(0.024))
    lay(ink, cover(max(abs(length(low).sub(0.038)).sub(0.0098), low.y.negate().add(0.004))))
  }).Else(() => {
    const cross = min(segment(at, vec2(-0.028, -0.028), vec2(0.028, 0.028)), segment(at, vec2(-0.028, 0.028), vec2(0.028, -0.028)))
    lay(ink, cover(cross.sub(0.0098)))
  })

  const arch = vec2(ax.sub(0.084), y.sub(1.497).sub(brows.x.mul(0.026)))
  lay(brow, cover(segment(arch, vec2(-0.034, brows.y.mul(-0.024)), vec2(0.036, brows.y.mul(0.016).sub(0.006))).sub(0.0112)))

  const wide = mouth.z.mul(0.052)
  const low = y.sub(1.299)
  const u = x.div(wide)
  const gape = mouth.y
  If(gape.lessThan(0.05), () => {
    const line = abs(low.sub(mouth.x.mul(0.030).mul(u.mul(u).sub(0.5)))).sub(0.0088)
    lay(vec3(0.24, 0.025, 0.05), cover(max(line, abs(x).sub(wide))))
  }).Else(() => {
    const top = mouth.x.mul(0.018).mul(u.mul(u).sub(0.4)).add(gape.mul(0.008))
    const bottom = top.sub(gape.mul(0.076).mul(sqrt(u.mul(u).oneMinus().max(0)))).sub(0.004)
    const hole = max(max(low.sub(top), bottom.sub(low)), abs(x).sub(wide).mul(0.8))
    lay(vec3(0.16, 0.012, 0.04), cover(hole))
    const inner = cover(hole.add(0.007))
    lay(white, inner.mul(cover(top.sub(0.017).sub(low))))
    lay(vec3(0.92, 0.2, 0.24), inner.mul(cover(length(vec2(x.div(0.034), low.sub(bottom).sub(0.004).div(0.021))).sub(1).mul(0.021))))
  })
  return out
})
