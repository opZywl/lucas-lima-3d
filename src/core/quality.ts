import type { Quality, Tier } from '../types'

export const TIERS: Tier[] = ['low', 'medium', 'high', 'ultra']

const PRESETS: Record<Tier, Omit<Quality, 'tier' | 'webgpu' | 'mobile'>> = {
  low: { pixelRatio: 1, samples: 0, shadowSize: 1024, cascades: 1, viewDistance: 700, density: 0.35, people: 18, reflections: false, ao: false, taa: false, bloom: true },
  medium: { pixelRatio: 1, samples: 4, shadowSize: 1536, cascades: 2, viewDistance: 1100, density: 0.65, people: 34, reflections: false, ao: false, taa: false, bloom: true },
  high: { pixelRatio: 1.25, samples: 4, shadowSize: 2048, cascades: 2, viewDistance: 1800, density: 1, people: 60, reflections: false, ao: false, taa: false, bloom: true },
  ultra: { pixelRatio: 2, samples: 4, shadowSize: 3072, cascades: 3, viewDistance: 2600, density: 1.35, people: 84, reflections: false, ao: false, taa: false, bloom: true }
}

const STORE = 'll3d.quality'

export const isMobile = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900

export function savedTier(): Tier | null {
  const asked = new URLSearchParams(location.search).get('tier') as Tier | null
  if (asked && TIERS.includes(asked)) return asked
  try {
    const stored = localStorage.getItem(STORE) as Tier | null
    return stored && TIERS.includes(stored) ? stored : null
  } catch {
    return null
  }
}

export function saveTier(tier: Tier | null) {
  try {
    if (tier) localStorage.setItem(STORE, tier)
    else localStorage.removeItem(STORE)
  } catch {
    return
  }
}

export function makeQuality(tier: Tier, webgpu: boolean): Quality {
  const mobile = isMobile()
  const preset = PRESETS[tier]
  const pixelRatio = Math.min(devicePixelRatio, mobile ? Math.min(preset.pixelRatio, 1.25) : preset.pixelRatio)
  return { tier, webgpu, mobile, ...preset, pixelRatio, people: mobile ? Math.round(preset.people * 0.6) : preset.people }
}

export function guessTier(webgpu: boolean): Tier {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8
  if (isMobile()) return webgpu && memory >= 6 ? 'medium' : 'low'
  if (!webgpu) return memory >= 8 ? 'medium' : 'low'
  return memory >= 8 ? 'high' : 'medium'
}
