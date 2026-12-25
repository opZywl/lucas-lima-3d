export const FEEL = ['hiss', 'tone', 'spray', 'rumble', 'hum', 'grain', 'density', 'pitch', 'plank', 'gap', 'body', 'squeak', 'slosh', 'wash'] as const

export type Feel = Record<(typeof FEEL)[number], number>

export const bare = (): Feel => ({ hiss: 0, tone: 900, spray: 0, rumble: 0, hum: 0, grain: 0, density: 40, pitch: 2400, plank: 0, gap: 0.4, body: 210, squeak: 0, slosh: 0, wash: 0 })
