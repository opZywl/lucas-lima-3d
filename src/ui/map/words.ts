import type { Text } from '../../types'

export const M = {
  legend: { en: 'Show on the map', pt: 'Mostrar no mapa' },
  route: { en: 'Draw the route', pt: 'Traçar rota' },
  stop: { en: 'Stop route', pt: 'Parar a rota' },
  drive: { en: 'Drive', pt: 'Dirigir' },
  go: { en: 'Go there', pt: 'Ir até lá' },
  open: { en: 'Open', pt: 'Abrir' },
  see: { en: 'See on the map', pt: 'Ver no mapa' },
  crests: { en: 'LANDMARKS.', pt: 'MARCOS.' }
} satisfies Record<string, Text>

export const way = (meters: number): Text => ({ en: `${meters} m of road`, pt: `${meters} m de caminho` })
