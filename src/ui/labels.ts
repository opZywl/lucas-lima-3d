import type { BiomeId, Lang, Text, Tier } from '../types'
import type { CameraDistance, Motion } from './settings'
import { same } from './i18n'

export type Title = Record<Lang, [string, string?]>

const both = (...lines: [string, string?]): Title => ({ en: lines, pt: lines })

export const titles = {
  menu: both('LUCAS', 'LIMA 3D.'),
  projects: { en: ['PROJECTS.'], pt: ['PROJETOS.'] },
  socials: both('LINKS.'),
  jobs: { en: ['EXPERIENCE.'], pt: ['EXPERIÊNCIA.'] },
  stack: both('TECH', 'STACK.'),
  certificates: { en: ['CERTIFICATES.'], pt: ['CERTIFICADOS.'] },
  downloads: both('DOWNLOADS.'),
  about: both('LUCAS', 'LIMA.'),
  now: { en: ['RIGHT', 'NOW.'], pt: ['AGORA.'] },
  map: { en: ['WORLD', 'MAP.'], pt: ['MAPA', 'GERAL.'] },
  settings: { en: ['SETTINGS.'], pt: ['AJUSTES.'] },
  controls: { en: ['CONTROLS.'], pt: ['CONTROLES.'] },
  achievements: { en: ['ACHIEVEMENTS.'], pt: ['CONQUISTAS.'] },
  wardrobe: { en: ['WARDROBE.'], pt: ['GUARDA-ROUPA.'] }
} satisfies Record<string, Title>

export type Section = keyof typeof titles

export const sections: Record<Section, Text> = {
  menu: same('Menu'),
  projects: { en: 'Projects', pt: 'Projetos' },
  socials: same('Links'),
  jobs: { en: 'Experience', pt: 'Experiência' },
  stack: same('Tech stack'),
  certificates: { en: 'Certificates', pt: 'Certificados' },
  downloads: same('Downloads'),
  about: { en: 'About me', pt: 'Sobre mim' },
  now: { en: 'Right now', pt: 'Agora' },
  map: { en: 'World map', pt: 'Mapa geral' },
  settings: { en: 'Settings', pt: 'Ajustes' },
  controls: { en: 'Controls', pt: 'Controles' },
  achievements: { en: 'Achievements', pt: 'Conquistas' },
  wardrobe: { en: 'Wardrobe', pt: 'Guarda-roupa' }
}

export const biomes: Record<BiomeId, { name: Text; place?: Text; line: Text }> = {
  lucas: { name: same('LUCAS LIMA'), place: { en: 'PLAZA', pt: 'PRAÇA' }, line: { en: 'my name, my projects and my links', pt: 'meu nome, meus projetos e meus links' } },
  natal: { name: { en: 'CHRISTMAS', pt: 'NATAL' }, line: { en: 'a village under the snow', pt: 'uma vila debaixo de neve' } },
  praia: { name: { en: 'BEACH', pt: 'PRAIA' }, line: { en: 'sun, sea and real physics', pt: 'sol, mar e física de verdade' } },
  serra: { name: { en: 'HIGHLANDS', pt: 'SERRA' }, line: { en: 'forest, river and a trail to the top', pt: 'mata, rio e uma trilha até o topo' } },
  mistico: { name: { en: 'MYSTIC', pt: 'MÍSTICO' }, line: { en: 'a castle on the lake, a night train and loose spells', pt: 'um castelo no lago, um trem noturno e feitiços soltos' } }
}

export const placeName = (id: BiomeId): Text => biomes[id].place ?? biomes[id].name

export const count = {
  projects: (n: number): Text => ({ en: `${n} projects`, pt: `${n} projetos` }),
  certificates: (n: number): Text => ({ en: `${n} certificates`, pt: `${n} certificados` }),
  downloads: (n: number): Text => ({ en: `${n} files`, pt: `${n} arquivos` }),
  links: (n: number): Text => ({ en: `${n} ways to find me`, pt: `${n} jeitos de me achar` }),
  jobs: (n: number): Text => ({ en: `${n} stops so far`, pt: `${n} paradas até aqui` }),
  tools: (n: number): Text => ({ en: `${n} tools`, pt: `${n} ferramentas` }),
  done: (n: number, total: number): Text => ({ en: `${n} of ${total}`, pt: `${n} de ${total}` }),
  goals: (n: number): Text => ({ en: `${n} so far`, pt: `${n} até agora` }),
  gates: (n: number, total: number): Text => ({ en: `gate ${n} of ${total}`, pt: `portal ${n} de ${total}` }),
  leap: (meters: number): Text => ({ en: `${meters} M JUMP.`, pt: `SALTO DE ${meters} M.` }),
  air: (seconds: number): Text => ({ en: `${seconds.toFixed(1)} s in the air`, pt: `${seconds.toFixed(1).replace('.', ',')} s no ar` }),
  pins: (n: number): Text => ({ en: n === 1 ? '1 PIN.' : `${n} PINS.`, pt: n === 1 ? '1 PINO.' : `${n} PINOS.` }),
  standing: (n: number): Text => ({ en: `${n} still standing`, pt: `${n} ainda em pé` })
}

export const L = {
  tag: { en: 'open world portfolio', pt: 'portfólio em mundo aberto' },
  loading: { en: 'loading', pt: 'carregando' },
  ready: { en: 'ready', pt: 'pronto' },
  drive: { en: 'Drive', pt: 'Dirigir' },
  push: { en: 'drive to begin', pt: 'dirija para começar' },
  tap: { en: 'tap to begin', pt: 'toque para começar' },
  soon: { en: 'opening as soon as it is ready', pt: 'abre assim que ficar pronto' },
  site: { en: 'Standard site', pt: 'Site padrão' },
  source: { en: 'Follow on GitHub', pt: 'Acompanhar no GitHub' },
  failed: { en: 'This browser could not open the 3D world.', pt: 'Este navegador não conseguiu abrir o mundo 3D.' },
  failedLine: { en: 'The whole portfolio is at lucas-lima.xyz.', pt: 'O portfólio inteiro está em lucas-lima.xyz.' },
  retry: { en: 'Try again', pt: 'Tentar de novo' },
  language: { en: 'Language', pt: 'Idioma' },

  close: { en: 'Close', pt: 'Fechar' },
  back: { en: 'Back', pt: 'Voltar' },
  previous: { en: 'Previous', pt: 'Anterior' },
  next: { en: 'Next', pt: 'Próximo' },
  newTab: { en: 'opens in a new tab', pt: 'abre em outra aba' },
  viewProject: { en: 'View project', pt: 'Ver projeto' },
  code: { en: 'Code', pt: 'Código' },
  empty: { en: 'Nothing here yet.', pt: 'Nada aqui por enquanto.' },
  noPicture: { en: 'No picture', pt: 'Sem imagem' },

  music: { en: 'Music', pt: 'Música' },
  effects: { en: 'Effects', pt: 'Efeitos' },
  audio: { en: 'Sound', pt: 'Som' },
  on: { en: 'On', pt: 'Ligado' },
  off: { en: 'Off', pt: 'Desligado' },
  mute: { en: 'Turn sound off', pt: 'Desligar o som' },
  unmute: { en: 'Turn sound on', pt: 'Ligar o som' },
  quality: { en: 'Picture quality', pt: 'Qualidade da imagem' },
  distance: { en: 'Camera distance', pt: 'Distância da câmera' },
  motion: { en: 'Motion', pt: 'Movimento' },
  screen: { en: 'Full screen', pt: 'Tela cheia' },
  enter: { en: 'Enter', pt: 'Entrar' },
  leave: { en: 'Leave', pt: 'Sair' },
  progress: { en: 'Achievements', pt: 'Conquistas' },
  erase: { en: 'Erase progress', pt: 'Apagar progresso' },
  erased: { en: 'Progress erased.', pt: 'Progresso apagado.' },

  shortcuts: { en: 'Shortcuts', pt: 'Atalhos' },
  map: { en: 'Map', pt: 'Mapa' },
  photo: { en: 'Photo mode', pt: 'Modo foto' },
  savePhoto: { en: 'Save picture', pt: 'Salvar foto' },
  saved: { en: 'Picture saved.', pt: 'Foto salva.' },
  notSaved: { en: 'Could not save it. Please try again.', pt: 'Não deu para salvar. Tente de novo.' },
  exit: { en: 'Exit', pt: 'Sair' },
  zoomIn: { en: 'Zoom in', pt: 'Aproximar' },
  zoomOut: { en: 'Zoom out', pt: 'Afastar' },
  locate: { en: 'Find my car', pt: 'Achar meu carro' },
  travel: { en: 'Travel here', pt: 'Ir para lá' },
  here: { en: 'You are here', pt: 'Você está aqui' },
  collectibles: { en: 'Collectibles', pt: 'Colecionáveis' },
  lap: { en: 'Lap', pt: 'Volta' },
  best: { en: 'best', pt: 'melhor' },
  record: { en: 'New best lap.', pt: 'Novo recorde.' },
  goal: { en: 'GOAL.', pt: 'GOL.' },
  farthest: { en: 'your longest so far', pt: 'o seu maior até agora' },
  strike: same('STRIKE.'),
  allDown: { en: 'all ten down', pt: 'os dez no chão' },
  unlocked: { en: 'achievement', pt: 'conquista' },
  blocked: { en: 'The browser blocked the new tab. Press Enter to open it.', pt: 'O navegador bloqueou a aba. Aperte Enter para abrir.' },

  available: { en: 'Available for work', pt: 'Disponível para trabalho' },
  location: { en: 'based in', pt: 'onde fico' },
  status: { en: 'status', pt: 'status' },
  building: { en: 'building', pt: 'construindo' },
  learning: { en: 'learning', pt: 'aprendendo' },
  reading: { en: 'reading', pt: 'lendo' },

  throttle: { en: 'Accelerate', pt: 'Acelerar' },
  brake: { en: 'Brake and reverse', pt: 'Frear e dar ré' },
  steer: { en: 'Steer', pt: 'Virar' },
  hop: { en: 'Hop', pt: 'Pular' },
  handbrake: { en: 'Brake and drift', pt: 'Frear e derrapar' },
  boost: { en: 'Boost', pt: 'Turbo' },
  lowrider: { en: 'Raise the suspension', pt: 'Levantar a suspensão' },
  flips: { en: 'Flip in the air', pt: 'Girar no ar' },
  horn: { en: 'Horn', pt: 'Buzina' },
  respawn: { en: 'Back to the road', pt: 'Voltar para a estrada' },
  interact: { en: 'Interact', pt: 'Interagir' },
  switchCamera: { en: 'Change camera', pt: 'Trocar de câmera' },
  orbit: { en: 'Look around', pt: 'Olhar em volta' },
  keyboard: { en: 'Keyboard', pt: 'Teclado' },
  gamepad: { en: 'Gamepad', pt: 'Controle' },
  touch: { en: 'Touch', pt: 'Toque' },
  driving: { en: 'Driving controls', pt: 'Controles de direção' },
  hintDrive: { en: 'drive', pt: 'dirigir' },
  hintHop: { en: 'hop', pt: 'pular' },
  hintHandbrake: { en: 'drift', pt: 'derrapar' },
  hintRespawn: { en: 'stuck? back to the road', pt: 'preso? voltar para a estrada' },
  stuck: { en: 'stuck?', pt: 'ficou preso?' },
  hintBoost: { en: 'boost', pt: 'turbo' },
  hintMenu: { en: 'menu', pt: 'menu' },
  hintMap: { en: 'map', pt: 'mapa' },
  hintLowrider: { en: 'raise a wheel', pt: 'levantar uma roda' },
  hintFlips: { en: 'flip in the air', pt: 'girar no ar' },
  hintHorn: { en: 'horn', pt: 'buzina' },
  hintCamera: { en: 'camera', pt: 'câmera' },
  hintSail: { en: 'sail', pt: 'navegar' },
  hintSwing: { en: 'swing the stern', pt: 'jogar a popa' },
  hintShore: { en: 'flags mark the ramps back to land', pt: 'as bandeiras marcam as rampas para a terra' }
} satisfies Record<string, Text>

export const tiers: Record<'auto' | Tier, Text> = {
  auto: same('Auto'),
  low: { en: 'Low', pt: 'Baixa' },
  medium: { en: 'Medium', pt: 'Média' },
  high: { en: 'High', pt: 'Alta' },
  ultra: same('Ultra')
}

export const distances: Record<CameraDistance, Text> = {
  near: { en: 'Near', pt: 'Perto' },
  normal: same('Normal'),
  far: { en: 'Far', pt: 'Longe' }
}

export const motions: Record<Motion, Text> = {
  auto: { en: 'System', pt: 'Sistema' },
  full: { en: 'Full', pt: 'Completo' },
  reduced: { en: 'Reduced', pt: 'Reduzido' }
}

export const socialLines: Record<string, Text> = {
  github: { en: 'code and experiments', pt: 'código e experimentos' },
  linkedin: { en: 'work and career', pt: 'trabalho e carreira' },
  resume: { en: 'my resume', pt: 'meu currículo' },
  mail: { en: 'write to me', pt: 'me escreva' },
  discord: { en: 'come talk', pt: 'vem conversar' },
  instagram: { en: 'pictures', pt: 'fotos' },
  telegram: { en: 'messages', pt: 'mensagens' },
  x: { en: 'short thoughts', pt: 'pensamentos curtos' },
  link: { en: 'link', pt: 'link' }
}
