import type { Text } from '../types'

const text = (en: string, pt: string): Text => ({ en, pt })

export const LABELS = {
  up: text('Grab the balloon', 'Pegar o balão'),
  upHint: text('it lifts you to the road', 'ele te leva até a estrada'),
  down: text('Grab the balloon', 'Pegar o balão'),
  downHint: text('it lowers you to the sea', 'ele te leva até o mar'),
  climbHint: text('going up, at your own risk', 'subida, por sua conta e risco'),
  sinkHint: text('it takes you back to the village', 'ele te leva de volta à vila'),
  back: text('Go back', 'Voltar'),
  backHint: text('the balloon turns around', 'o balão dá meia-volta'),
  drop: text('Let go', 'Soltar'),
  dropHint: text('jump into the water', 'pular na água'),
  current: text('The current takes you back', 'A corrente te leva de volta'),
  currentHint: text('there is only sea out here', 'aqui só tem mar'),
  slalom: text('Buoy slalom', 'Slalom de boias'),
  slalomStart: text('Go between the buoys', 'Passe entre as boias'),
  slalomBest: text('New best time', 'Novo recorde'),
  slalomDone: text('Slalom done', 'Slalom completo'),
  slalomMissed: text('You missed a gate', 'Você perdeu um portal'),
  balloon: text('Balloon to the road', 'Balão até a estrada'),
  lair: text('Balloon to the skull', 'Balão até a caveira'),
  ramp: text('Ramp out of the water', 'Rampa para sair da água'),
  beach: text('Beach, drive out of the water', 'Praia, dá para sair da água por aqui')
} satisfies Record<string, Text>
