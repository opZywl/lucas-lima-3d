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
  duel: { en: 'the two giants are fighting right now', pt: 'os dois gigantes estão brigando agora' },
  portfolio: { en: 'PROJECTS.', pt: 'PROJETOS.' },
  about: { en: 'ABOUT ME.', pt: 'SOBRE MIM.' },
  crests: { en: 'LANDMARKS.', pt: 'MARCOS.' }
} satisfies Record<string, Text>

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
      return count.tools(portfolio.stack.reduce((sum, group) => sum + group.items.length, 0))
    default:
      return null
  }
}

export const way = (meters: number): Text => ({ en: `${meters} m to drive`, pt: `${meters} m de caminho` })
