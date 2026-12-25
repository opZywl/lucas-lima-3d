import type { Texture } from 'three/webgpu'
import { dot, float, mix, smoothstep, texture, uv, vec3 } from 'three/tsl'

export const SNOW: any = vec3(0.86, 0.93, 1)
const LUMA = vec3(0.2126, 0.7152, 0.0722)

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
  const branch = paint.z.sub(0.5)
  const middle = dot(atlas.sample(uv()).bias(6).rgb, LUMA).max(0.01)
  const veins = dot(texel.rgb, LUMA).div(middle).clamp(0.4, 1.8)
  const tone = tint.mul(mix(float(1), veins, 0.3)).mul(branch.mul(0.26).add(1)).toVar()
  tone.mulAssign(mix(vec3(0.66, 0.58, 0.86), vec3(1.12, 1.1, 0.98), smoothstep(0.1, 0.9, paint.w)))
  tone.mulAssign(mix(vec3(0.62, 0.54, 0.82), vec3(1), smoothstep(0.05, 0.7, ao)))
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
  snow: any | null
  lee: any
}

export function barkSurface({ map, layer, bump, paint, snow, lee }: BarkInput) {
  const texel = (texture as any)(map).sample(uv()).depth(layer).bias(1.6)
  const tone = texel.rgb.mul(vec3(1.5, 1.16, 1.12)).mul(mix(vec3(0.62, 0.54, 0.82), vec3(1), paint.x)).toVar()
  const cover = float(0).toVar()
  if (snow) {
    cover.assign(smoothstep(0.42, 0.74, bump.y.mul(0.8).add(lee.mul(0.34)).add(snow.mul(0.42)).sub(texel.g.mul(0.5))).mul(smoothstep(0, 0.12, snow)))
    tone.assign(mix(tone, SNOW, cover.mul(0.92)))
  }
  return { tone, cover }
}
