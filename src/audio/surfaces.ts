import type { Surface } from '../types.ts'
import { bare, type Feel } from './synth/feel.ts'

const feel = (values: Partial<Feel>): Feel => ({ ...bare(), ...values })

export const SURFACE_FEEL: Record<Surface, Feel> = {
  asphalt: feel({ hiss: 1, tone: 950, rumble: 0.35, hum: 0.8, grain: 0.05, density: 12, pitch: 3200, wash: 0.1 }),
  stone: feel({ hiss: 0.75, tone: 780, rumble: 0.7, hum: 0.45, grain: 0.05, density: 14, pitch: 2600, plank: 0.2, gap: 0.27, body: 128, wash: 0.1 }),
  wood: feel({ hiss: 0.35, tone: 620, rumble: 0.5, hum: 0.1, plank: 1, gap: 0.42, body: 176, wash: 0.1 }),
  metal: feel({ hiss: 0.4, tone: 1300, rumble: 0.3, hum: 0.6, plank: 0.6, gap: 0.3, body: 430, wash: 0.1 }),
  grass: feel({ hiss: 0.55, tone: 1700, rumble: 0.45, grain: 0.2, density: 45, pitch: 3600, wash: 0.6 }),
  dirt: feel({ hiss: 0.5, tone: 700, rumble: 0.8, grain: 0.72, density: 30, pitch: 2500, wash: 0.3 }),
  mud: feel({ hiss: 0.35, tone: 520, rumble: 0.7, grain: 0.3, density: 28, pitch: 900, slosh: 0.5, wash: 0.7 }),
  sand: feel({ hiss: 1, tone: 1500, rumble: 0.4, grain: 0.16, density: 90, pitch: 4200, wash: 0.7 }),
  wetsand: feel({ hiss: 0.75, tone: 1000, spray: 0.35, rumble: 0.45, grain: 0.1, density: 60, pitch: 2600, slosh: 0.3, wash: 0.5 }),
  snow: feel({ hiss: 0.5, tone: 700, rumble: 0.35, grain: 0.7, density: 170, pitch: 1250, squeak: 0.8, wash: 0.5 }),
  ice: feel({ hiss: 0.35, tone: 2300, rumble: 0.2, hum: 0.2, grain: 0.08, density: 20, pitch: 4200, squeak: 0.08, wash: 0.1 }),
  water: feel({ hiss: 0.4, tone: 1100, spray: 0.6, rumble: 0.3, slosh: 1, wash: 0.8 })
}

export const SQUEAL: Record<Surface, number> = { asphalt: 1, stone: 0.85, wood: 0.35, metal: 0.7, grass: 0, dirt: 0, mud: 0, sand: 0, wetsand: 0, snow: 0, ice: 0.05, water: 0 }

export const SCRAPE: Record<Surface, number> = { asphalt: 0.12, stone: 0.15, wood: 0.3, metal: 0.15, grass: 0.6, dirt: 1, mud: 0.7, sand: 0.8, wetsand: 0.7, snow: 0.75, ice: 0.35, water: 0.3 }

export const PAVED: Record<Surface, number> = { asphalt: 1, stone: 1, wood: 0.6, metal: 0.6, grass: 0.1, dirt: 0.15, mud: 0, sand: 0, wetsand: 0, snow: 0, ice: 0.3, water: 0 }
