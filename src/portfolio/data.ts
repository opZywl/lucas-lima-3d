import type { Portfolio } from '../types'
import { ENDPOINT, MIRROR, mirrored, normalize } from './normalize'

export const dataUrl = (path: string) => (/^(https:|data:|blob:)/.test(path) ? path : `${import.meta.env.BASE_URL}assets/${path}`)

const blank: Portfolio = {
  name: 'Lucas Lima',
  handle: 'Zywl',
  bio: '',
  location: '',
  status: '',
  building: [],
  learning: [],
  reading: '',
  projects: [],
  socials: [],
  jobs: [],
  stack: [],
  certificates: [],
  downloads: [],
  live: false
}

export async function loadSnapshot(): Promise<Portfolio> {
  try {
    const response = await fetch(dataUrl('data/portfolio.json'))
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return { ...blank, ...(await response.json()), live: false }
  } catch (error) {
    console.warn('portfolio snapshot unavailable', error)
    return { ...blank }
  }
}

async function loadLive(timeout: number): Promise<Portfolio | null> {
  if (location.origin !== MIRROR || navigator.onLine === false) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const response = await fetch(ENDPOINT, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'origin' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return { ...normalize(await response.json()), live: true }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function loadPortfolio(options: { timeout?: number } = {}): Promise<Portfolio> {
  const [snapshot, live] = await Promise.all([loadSnapshot(), loadLive(options.timeout ?? 4000)])
  if (!live) return snapshot
  const bundled = new Map(snapshot.projects.map((project) => [project.id, project.image]))
  const projects = live.projects.map((project) => ({ ...project, image: bundled.get(project.id) || mirrored(project.image) }))
  return { ...live, projects }
}
