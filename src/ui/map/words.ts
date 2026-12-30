import type { Device } from '../../input/mapping'
import { toolsOf } from '../../portfolio/tools'
import type { PanelRequest, Portfolio, Text } from '../../types'
import { count } from '../labels'

export const M = {
  legend: { en: 'Show on the map', pt: 'Mostrar no mapa' },
  route: { en: 'Draw the route', pt: 'Traçar rota' },
  stop: { en: 'Stop route', pt: 'Parar a rota' },
  drive: { en: 'Drive', pt: 'Dirigir' },
  go: { en: 'Go there', pt: 'Ir até lá' },
  open: { en: 'Open', pt: 'Abrir' },
  see: { en: 'See on the map', pt: 'Ver no mapa' },
  cross: { en: 'Choose what is under the cross', pt: 'Escolher o que está na mira' },
  duel: { en: 'the two giants are fighting right now', pt: 'os dois gigantes estão brigando agora' },
  portfolio: { en: 'PROJECTS.', pt: 'PROJETOS.' },
  about: { en: 'ABOUT ME.', pt: 'SOBRE MIM.' },
  crests: { en: 'LANDMARKS.', pt: 'MARCOS.' }
} satisfies Record<string, Text>

export const HINTS: Record<Device, Text> = {
  keyboard: { en: 'drag or use the arrows, scroll to zoom', pt: 'arraste ou use as setas, role para aproximar' },
  gamepad: { en: 'stick moves, triggers zoom, A picks', pt: 'analógico move, gatilhos aproximam, A escolhe' },
  touch: { en: 'drag to move, pinch to zoom', pt: 'arraste para mover, dois dedos aproximam' }
}

export const tally = (request: PanelRequest | undefined, portfolio: Portfolio): Text | null => {
  switch (request?.kind) {
    case 'projects':
      return count.projects(portfolio.projects.length)
    case 'socials':
      return count.links(portfolio.socials.length)
    case 'jobs':
      return count.jobs(portfolio.jobs.length)
    case 'certificates':
      return count.certificates(portfolio.certificates.length)
    case 'downloads':
      return count.downloads(portfolio.downloads.length)
    case 'stack':
      return count.tools(toolsOf(portfolio).length)
    default:
      return null
  }
}

export const whole = (total: number): Text => ({ en: `See all ${total} projects`, pt: `Ver os ${total} projetos` })

export const tidy = (meters: number, vague = false) => {
  const step = vague ? 50 : 5
  return Math.max(step, Math.round(meters / step) * step)
}

export const way = (meters: number): Text => ({ en: `${meters} m to drive`, pt: `${meters} m de caminho` })
