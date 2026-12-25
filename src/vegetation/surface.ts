import type { Texture } from 'three/webgpu'
import { float, mix, smoothstep, texture, uv, vec3 } from 'three/tsl'

export const SNOW: any = vec3(0.82, 0.87, 0.95)

export interface LeafInput {
  map: Texture
  side: any
  bent: any
  paint: any
  tint: any
  snow: any | null
  turned: any | null
  hold: any
}

export function leafSurface({ map, side, bent, paint, tint, snow, turned, hold }: LeafInput) {
  const atlas = (texture as any)(map)
  const texel = atlas.sample(uv()).toVar()
  const ao = paint.x
  const warm = tint.sub(1).toVar()
  const branch = paint.z.sub(0.5)
  const tone = texel.rgb.mul(vec3(warm.mul(0.62).add(1), warm.mul(0.34).add(1), warm.mul(-0.3).add(1))).mul(branch.mul(0.46).add(1)).toVar()
  tone.mulAssign(mix(float(0.6), float(1.1), smoothstep(0.05, 0.95, paint.w)))
  tone.mulAssign(mix(float(1), float(0.72), smoothstep(0.55, -0.65, side.y)))
  tone.mulAssign(mix(float(0.42), float(1), smoothstep(0.02, 0.72, ao)))
  const alpha = texel.a.toVar()
  const cover = float(0).toVar()
  if (snow) {
    const above = side.y.mul(0.98).add(bent.y.mul(0.24))
    const rough = texel.g.mul(2.1).add(branch.mul(0.3))
    const full = atlas.sample(uv()).bias(2.2).a.toVar()
    const depth = above.mul(0.8).add(ao.mul(0.2)).add(full.sub(0.8).mul(0.7)).sub(rough.mul(0.42)).add(snow.sub(0.5).mul(0.62))
    cover.assign(smoothstep(0.34, 0.68, depth).mul(smoothstep(0, 0.12, snow)))
    alpha.assign(alpha.max(smoothstep(0.5, 0.78, full).mul(cover).mul(hold)))
    tone.assign(mix(tone, SNOW.mul(mix(float(0.62), float(1), ao)), cover.mul(0.93)))
  }
  if (turned) alpha.mulAssign(smoothstep(0.05, 0.4, turned))
  return { tone, alpha, cover }
}

export interface BarkInput {
  map: Texture
  layer: any
  bump: any
  paint: any
  tint: any
  snow: any | null
  lee: any
}

export function barkSurface({ map, layer, bump, paint, tint, snow, lee }: BarkInput) {
  const texel = (texture as any)(map).sample(uv()).depth(layer)
  const tone = texel.rgb.mul(tint.sub(1).mul(0.5).add(1)).mul(mix(float(0.5), float(1), paint.x)).toVar()
  const cover = float(0).toVar()
  if (snow) {
    cover.assign(smoothstep(0.42, 0.74, bump.y.mul(0.8).add(lee.mul(0.34)).add(snow.mul(0.42)).sub(texel.g.mul(0.5))).mul(smoothstep(0, 0.12, snow)))
    tone.assign(mix(tone, SNOW, cover.mul(0.92)))
  }
  return { tone, cover }
}
