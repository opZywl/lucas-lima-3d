import type { Vec3 } from '../biomes/data'
import { carousel } from '../portfolio/carousel'
import { localized } from '../portfolio/language'
import type { PanelRequest, Portfolio, Prompt, Text } from '../types'
import type { MapPoint } from '../ui/ui'
import type { IconName } from '../ui/icons'
import { same } from '../ui/i18n'
import { sections } from '../ui/labels'

export interface PanelPoint {
  at: Vec3
  yaw: number
  radius?: number
  panel?: PanelRequest
  region: string
}

export interface Place {
  x: number
  y: number
  z: number
  radius: number
  request: PanelRequest
  prompt: Prompt
}

const RADIUS = 5.5
const ABOVE = 3.5

const verbs = {
  project: { en: 'see the project', pt: 'ver o projeto' },
  projects: { en: 'see them all', pt: 'ver todos' },
  social: { en: 'open the link', pt: 'abrir o link' },
  socials: { en: 'where to find me', pt: 'onde me achar' },
  jobs: { en: 'read this stop', pt: 'ler esta parada' },
  stack: { en: 'what I work with', pt: 'com o que eu trabalho' },
  certificates: { en: 'see the papers', pt: 'ver os certificados' },
  downloads: { en: 'open the gift', pt: 'abrir o presente' },
  about: { en: 'who is driving', pt: 'quem está dirigindo' },
  now: { en: 'what I am up to', pt: 'o que ando fazendo' }
} satisfies Record<PanelRequest['kind'], Text>

const groups: Record<PanelRequest['kind'], { request: PanelRequest; icon: IconName }> = {
  project: { request: { kind: 'projects' }, icon: 'projects' },
  projects: { request: { kind: 'projects' }, icon: 'projects' },
  social: { request: { kind: 'socials' }, icon: 'link' },
  socials: { request: { kind: 'socials' }, icon: 'link' },
  jobs: { request: { kind: 'jobs' }, icon: 'job' },
  stack: { request: { kind: 'stack' }, icon: 'stack' },
  certificates: { request: { kind: 'certificates' }, icon: 'certificate' },
  downloads: { request: { kind: 'downloads' }, icon: 'gift' },
  about: { request: { kind: 'about' }, icon: 'about' },
  now: { request: { kind: 'now' }, icon: 'now' }
}

const said = (portfolio: Portfolio, read: (local: Portfolio) => string): Text => ({ en: read(localized(portfolio, 'en')), pt: read(localized(portfolio, 'pt')) })

function named(request: PanelRequest, portfolio: Portfolio): Text | null {
  switch (request.kind) {
    case 'project':
      return portfolio.projects[request.index] ? same(portfolio.projects[request.index].title) : null
    case 'social': {
      const at = portfolio.socials.findIndex((item) => item.id === request.id)
      return at < 0 ? null : said(portfolio, (local) => local.socials[at].label)
    }
    case 'jobs': {
      if (request.index === undefined) return sections.jobs
      const { index } = request
      return portfolio.jobs[index] ? said(portfolio, (local) => local.jobs[index].company) : null
    }
    case 'downloads': {
      if (request.id === undefined) return sections.downloads
      const file = portfolio.downloads.find((item) => item.id === request.id)
      return file ? same(file.name) : null
    }
    default:
      return sections[request.kind]
  }
}

export class Guide {
  places: Place[] = []
  #points: PanelPoint[]

  constructor(points: PanelPoint[], portfolio: Portfolio) {
    this.#points = points
    this.setPortfolio(portfolio)
  }

  setPortfolio(portfolio: Portfolio) {
    this.places = this.#points.flatMap(({ at, panel: asked, radius }, i) => {
      const panel = asked?.kind === 'project' ? { ...asked, index: carousel.at(asked.index) } : asked
      const label = panel && named(panel, portfolio)
      if (!panel || !label) return []
      return [{ x: at[0], y: at[1], z: at[2], radius: radius ?? RADIUS, request: panel, prompt: { id: `${i}`, label, hint: verbs[panel.kind] } }]
    })
  }

  nearest(x: number, y: number, z: number): number {
    let best = -1
    let gap = 1
    this.places.forEach((place, i) => {
      if (Math.abs(place.y - y) > ABOVE) return
      const ratio = Math.hypot(place.x - x, place.z - z) / place.radius
      if (ratio < gap) {
        gap = ratio
        best = i
      }
    })
    return best
  }

  get landmarks(): MapPoint[] {
    const found = new Map<string, { x: number; z: number; count: number; kind: PanelRequest['kind'] }>()
    for (const { x, z, request } of this.places) {
      const { request: whole } = groups[request.kind]
      const entry = found.get(whole.kind) ?? { x: 0, z: 0, count: 0, kind: whole.kind }
      entry.x += x
      entry.z += z
      entry.count++
      found.set(whole.kind, entry)
    }
    return [...found].map(([id, { x, z, count, kind }]) => {
      const middle = { x: x / count, z: z / count }
      const closest = this.places.filter(({ request }) => groups[request.kind].request.kind === kind).sort((a, b) => Math.hypot(a.x - middle.x, a.z - middle.z) - Math.hypot(b.x - middle.x, b.z - middle.z))[0]
      return { id, x: closest.x, z: closest.z, icon: groups[kind].icon, label: sections[kind as keyof typeof sections], request: groups[kind].request }
    })
  }
}
