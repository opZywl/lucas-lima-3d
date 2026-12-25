import { readStore, writeStore } from '../ui/storage'

export interface Progress {
  sparks: string[]
  best: number
  goals: number
  leap: number
}

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0)

export function loadProgress(): Progress {
  const saved = readStore<Partial<Record<keyof Progress, unknown>>>('progress') ?? {}
  return {
    sparks: Array.isArray(saved.sparks) ? saved.sparks.filter((id): id is string => typeof id === 'string') : [],
    best: number(saved.best),
    goals: number(saved.goals),
    leap: number(saved.leap)
  }
}

export const saveProgress = (progress: Progress) => writeStore('progress', progress)
