const solid = 'fill="currentColor" stroke="none"'
const path = (d: string) => `<path d="${d}"/>`
const fill = (d: string) => `<path ${solid} fill-rule="evenodd" d="${d}"/>`
const ring = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}"/>`
const dot = (x: number, y: number, r: number) => `<circle ${solid} cx="${x}" cy="${y}" r="${r}"/>`
const box = (x: number, y: number, width: number, height: number, r: number) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}"/>`

const speaker = path('M3.5 9.4v5.2h3.6l4.9 4.1V5.3L7.1 9.4z')

const shapes = {
  github: fill(
    'M14.9 22.6A11 11 0 1 0 9.1 22.6V19.6c-2.6.5-3.5-.9-4-2-.3-.6-.7-1-1.3-1.4 1.1-.5 2.1 0 2.8 1 .6.9 1.4 1.2 2.5.8.1-.7.4-1.3.9-1.7-2.9-.4-4.9-1.7-4.9-5 0-1.3.4-2.4 1.2-3.3-.3-1-.2-2.2.2-3.2 1.3-.1 2.4.5 3.4 1.2a8.6 8.6 0 0 1 4.2 0c1-.7 2.1-1.3 3.4-1.2.4 1 .5 2.2.2 3.2.8.9 1.2 2 1.2 3.3 0 3.3-2 4.6-4.9 5 .6.5.9 1.3.9 2.4z'
  ),
  linkedin: fill(
    'M6 2h12a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4zM7.3 5.6a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM5.9 10.2v8h2.8v-8zM10.8 10.2v8h2.8v-4.1c0-1.2.5-2 1.6-2s1.4.8 1.4 2v4.1h2.8v-4.7c0-2.3-1.1-3.6-3.1-3.6-1.3 0-2.2.6-2.7 1.4v-1.1z'
  ),
  discord: fill(
    'M8.7 4l.5 1.2a15 15 0 0 1 5.6 0l.5-1.2c1.6.3 3.1.8 4.4 1.5 2.1 3.2 3 6.8 2.6 11.2a15 15 0 0 1-4.9 2.5l-1.2-2 1.6-.9c-3.7 1.6-7.9 1.6-11.6 0l1.6.9-1.2 2a15 15 0 0 1-4.9-2.5C1.3 12.3 2.2 8.7 4.3 5.5 5.6 4.8 7.1 4.3 8.7 4zM8.5 10.1c-1.1 0-1.9 1-1.9 2.2s.8 2.2 1.9 2.2 1.9-1 1.9-2.2-.8-2.2-1.9-2.2zM15.5 10.1c-1.1 0-1.9 1-1.9 2.2s.8 2.2 1.9 2.2 1.9-1 1.9-2.2-.8-2.2-1.9-2.2z'
  ),
  instagram: box(3, 3, 18, 18, 5.2) + ring(12, 12, 4.1) + dot(17, 7, 1.2),
  x: fill('M2.7 3h5.7l4.7 6.4L18.5 3h2.6l-6.8 8L21.6 21h-5.7l-5-6.9L5 21H2.4l7.3-8.6zM6.5 4.9 16.9 19.1h1L7.5 4.9z'),
  telegram: fill('M20.9 3.3 2.7 10.4c-1.1.5-1.1 1.5.1 1.8l4.6 1.5 1.8 5.5c.3.9 1 1 1.7.4l2.6-2.2 4.6 3.4c.9.6 1.6.3 1.8-.7L22.8 4.8c.2-1.2-.7-1.9-1.9-1.5zM9 13.4l8.8-6.2-7 7.3-.4 3z'),
  mail: box(2.5, 4.8, 19, 14.4, 2.8) + path('M3.4 7l7.1 5.7a2.4 2.4 0 0 0 3 0L20.6 7'),
  resume: path('M13.8 2.8H6.8a2.2 2.2 0 0 0-2.2 2.2v14a2.2 2.2 0 0 0 2.2 2.2h10.4a2.2 2.2 0 0 0 2.2-2.2V8.4zM13.8 2.8v5.6h5.6M8.5 12.8h7M8.5 16.8h4.5'),
  link: path('M10.2 13.8a4 4 0 0 0 5.7 0l3.5-3.5a4 4 0 0 0-5.7-5.7l-1.2 1.2M13.8 10.2a4 4 0 0 0-5.7 0l-3.5 3.5a4 4 0 0 0 5.7 5.7l1.2-1.2'),
  globe: ring(12, 12, 9.2) + path('M2.8 12h18.4M12 2.8c5 5.4 5 13 0 18.4M12 2.8c-5 5.4-5 13 0 18.4'),
  external: path('M7 17 17 7M8.6 7H17v8.4'),
  code: path('M8 6.8 2.8 12 8 17.2M16 6.8l5.2 5.2-5.2 5.2M13.6 4.8l-3.2 14.4'),
  text: path('M4 5.5h16M4 10h16M4 14.5h16M4 19h9'),

  menu: path('M3.5 6.5h17M3.5 12h17M3.5 17.5h10'),
  map: path('M9 3.8 3 6.2v14l6-2.4 6 2.4 6-2.4v-14l-6 2.4zM9 3.8v14M15 6.2v14'),
  sound: speaker + path('M15.4 9a4.2 4.2 0 0 1 0 6M18.2 6.2a8.2 8.2 0 0 1 0 11.6'),
  mute: speaker + path('M16 9.5l5 5M21 9.5l-5 5'),
  camera: box(2.5, 6.8, 12.8, 10.4, 2.4) + path('M15.3 11.2l6.2-3.2v8l-6.2-3.2'),
  photo: path('M8.9 4.8h6.2l1.6 2.6h2.6a2.2 2.2 0 0 1 2.2 2.2v7.8a2.2 2.2 0 0 1-2.2 2.2H4.7a2.2 2.2 0 0 1-2.2-2.2V9.6a2.2 2.2 0 0 1 2.2-2.2h2.6z') + ring(12, 13, 3.4),
  close: path('M5.5 5.5l13 13M18.5 5.5l-13 13'),
  left: path('M19.5 12h-15M11 5.5 4.5 12l6.5 6.5'),
  right: path('M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5'),
  up: path('M12 19.5v-15M5.5 11 12 4.5l6.5 6.5'),
  down: path('M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5'),
  before: path('M15 5l-7 7 7 7'),
  after: path('M9 5l7 7-7 7'),
  check: path('M4.5 12.8l4.9 4.9L19.5 7'),
  lock: box(4.8, 10.8, 14.4, 10, 2.2) + path('M8 10.8V7.5a4 4 0 0 1 8 0v3.3'),
  plus: path('M12 5v14M5 12h14'),
  minus: path('M5 12h14'),
  settings: path('M3.5 7h8.7M17.8 7h2.7M3.5 17h2.7M11.8 17h8.7') + ring(15, 7, 2.8) + ring(9, 17, 2.8),
  expand: path('M3.8 9V3.8H9M20.2 9V3.8H15M3.8 15v5.2H9M20.2 15v5.2H15'),
  locate: ring(12, 12, 6.4) + path('M12 2.2v3.4M12 18.4v3.4M2.2 12h3.4M18.4 12h3.4') + dot(12, 12, 1.8),
  pause: path('M8 5v14M16 5v14'),
  play: path('M7 4.5v15l12.5-7.5z'),
  info: ring(12, 12, 9.2) + path('M12 11.2v5.3') + dot(12, 7.8, 1.2),

  gamepad: path('M7.6 6.8h8.8a5 5 0 0 1 5 4.4l.5 4.3a2.7 2.7 0 0 1-4.9 1.9l-1.8-2.6H8.8L7 17.4a2.7 2.7 0 0 1-4.9-1.9l.5-4.3a5 5 0 0 1 5-4.4zM8.2 9.3v3.2M6.6 10.9h3.2') + dot(15, 11.8, 1.1) + dot(17.4, 9.8, 1.1),
  keyboard: box(2.2, 6, 19.6, 12, 2.4) + path('M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M6 14h.01M9 14h6M18 14h.01'),
  touch: path('M8.7 13.2V5.6a1.9 1.9 0 0 1 3.8 0v5.2l4.9 1.1a2.8 2.8 0 0 1 2.2 3.1l-.5 3.9a2.8 2.8 0 0 1-2.8 2.4h-4.2a4 4 0 0 1-3.1-1.5l-4-5a1.8 1.8 0 0 1 2.6-2.4z'),
  mouse: box(6, 2.6, 12, 18.8, 6) + path('M12 6.6v3.2'),
  wheel: ring(12, 12, 9.2) + ring(12, 12, 2.6) + path('M12 14.6v6.6M9.5 11.3 3.2 9.7M14.5 11.3l6.3-1.6'),
  horn: path('M3 9.8v4.4h3.4l7.6 4V5.8l-7.6 4zM17.3 8.7l2.5-1.5M18 12h3M17.3 15.3l2.5 1.5'),
  boost: path('M5.5 11.5 12 5l6.5 6.5M5.5 18.5 12 12l6.5 6.5'),
  respawn: path('M4.6 9.2a8.3 8.3 0 1 1-.6 4.6M4 3.8v5.5h5.5'),
  car: path('M3.5 17v-3.6a3 3 0 0 1 1-2.2l1.5-1.4 1.3-3.5a2.4 2.4 0 0 1 2.2-1.5h5a2.4 2.4 0 0 1 2.2 1.5L18 9.8l1.5 1.4a3 3 0 0 1 1 2.2V17zM6.2 9.8h11.6M5.5 17v2.2M18.5 17v2.2') + dot(7.5, 13.4, 1.1) + dot(16.5, 13.4, 1.1),

  brace: path('M9 4H8a2.7 2.7 0 0 0-2.7 2.7v2.6A2.7 2.7 0 0 1 2.6 12a2.7 2.7 0 0 1 2.7 2.7v2.6A2.7 2.7 0 0 0 8 20h1M15 4h1a2.7 2.7 0 0 1 2.7 2.7v2.6a2.7 2.7 0 0 0 2.7 2.7 2.7 2.7 0 0 0-2.7 2.7v2.6A2.7 2.7 0 0 1 16 20h-1') + dot(12, 12.6, 1.5),
  tree: path('M12 2.5 6.9 9h2.3l-4.1 5.3h2.7L3.8 19.5h16.4l-4-5.2h2.7L14.8 9h2.3zM12 19.5v2.2'),
  sun: path('M7.2 13.3a5 5 0 1 1 9.6 0M12 2.2v1.6M4.3 5.3l1.2 1.2M19.7 5.3l-1.2 1.2M2.5 16.8c1.6 0 1.6 1.2 3.2 1.2s1.6-1.2 3.2-1.2 1.6 1.2 3.1 1.2 1.6-1.2 3.2-1.2 1.6 1.2 3.2 1.2 1.6-1.2 3.1-1.2M6.5 21.5h11'),
  peak: path('M2.2 19.5 9.3 6l4.3 8 2.2-3.3 6 8.8zM7.2 10l2.1 1.7 2.1-1.7'),

  projects: box(3, 4, 18, 13, 2.2) + path('M8.5 20.8h7M12 17v3.8M3 13.2h18'),
  job: box(2.8, 7.2, 18.4, 12.8, 2.4) + path('M8.4 7.2V5.8a2 2 0 0 1 2-2h3.2a2 2 0 0 1 2 2v1.4M2.8 12.6h18.4'),
  stack: path('M12 2.8 21.2 7.7 12 12.6 2.8 7.7zM3.2 12.3l8.8 4.6 8.8-4.6M3.2 16.7l8.8 4.6 8.8-4.6'),
  certificate: ring(12, 8.8, 6) + path('M8.3 13.5 7 21.5l5-2.9 5 2.9-1.3-8'),
  download: path('M12 3.5v11.8M6.8 10.3l5.2 5.2 5.2-5.2M4 20.3h16'),
  gift: path('M4.3 11v7.8A2.2 2.2 0 0 0 6.5 21h11a2.2 2.2 0 0 0 2.2-2.2V11M2.8 7.2h18.4V11H2.8zM12 7.2V21M12 7.2C10.9 3.9 9.5 2.8 8 2.8a2.2 2.2 0 0 0 0 4.4zM12 7.2c1.1-3.3 2.5-4.4 4-4.4a2.2 2.2 0 0 1 0 4.4z'),
  about: ring(12, 7.8, 4.3) + path('M4 20.8c.8-4.2 3.8-6.3 8-6.3s7.2 2.1 8 6.3'),
  now: ring(12, 12, 9.2) + path('M12 6.8v5.5l3.5 2.1'),
  trophy: path('M7.2 3.5h9.6v6a4.8 4.8 0 0 1-9.6 0zM7.2 5.2H3.5v1.5a3.6 3.6 0 0 0 4 3.6M16.8 5.2h3.7v1.5a3.6 3.6 0 0 1-4 3.6M12 14.3v3.5M7.8 20.5a4.2 2.7 0 0 1 8.4 0z'),
  flag: path('M5 21.5V3.5M5 4.5c4.5-2.2 8 2.2 14 0v9.3c-6 2.2-9.5-2.2-14 0'),
  timer: ring(12, 13.4, 7.8) + path('M12 13.4V9M9.2 2.5h5.6M18.3 5.9l1.3 1.3'),
  pin: path('M12 21.8c4.7-4.5 7.3-8.3 7.3-11.6a7.3 7.3 0 0 0-14.6 0c0 3.3 2.6 7.1 7.3 11.6z') + ring(12, 10, 2.7),
  gem: path('M12 2.5 20.5 12 12 21.5 3.5 12z'),
  ball: ring(12, 12, 9.2) + path('M12 8l3.9 2.8-1.5 4.6H9.6l-1.5-4.6zM12 2.8V8M20.7 9.3l-4.8 1.5M17.4 19.5l-3-4.1M6.6 19.5l3-4.1M3.3 9.3l4.8 1.5'),
  bomb: ring(10.4, 14, 7.6) + path('M15.4 8.2l1.7-1.7a2 2 0 0 1 2.8 0M20.8 3.2l.8-.8M21.6 7h1M17.6 2.6v-1M7.2 13.6a3.4 3.4 0 0 1 3-3'),
  snow: path('M12 2.6v18.8M3.9 7.3l16.2 9.4M20.1 7.3 3.9 16.7M9.4 4.2 12 6.6l2.6-2.4M9.4 19.8l2.6-2.4 2.6 2.4M3.6 11l3.2 1-.8 3.2M20.4 13l-3.2-1 .8-3.2M6 8.6l.8 3.2M18 15.4l-.8-3.2'),
  question: path('M8.2 8.4a3.9 3.9 0 1 1 5.6 3.5c-1.2.6-1.8 1.4-1.8 2.7v.6') + dot(12, 19.2, 1.4),
  sneaker: path('M2.8 8.2v8.6a1.6 1.6 0 0 0 1.6 1.6h15a1.9 1.9 0 0 0 1.9-1.9c0-2-1.2-3-3.2-3.5l-3.4-.9a3 3 0 0 1-1.9-1.4L10.6 7a1.5 1.5 0 0 0-2.2-.4A4.6 4.6 0 0 1 2.8 8.2zM2.8 15h18.2M10.6 11.2l1.9-1.2M12.6 13l1.8-1.2'),
  paw: ring(12, 15.6, 3.9) + ring(5.7, 11, 1.9) + ring(18.3, 11, 1.9) + ring(9.2, 6.2, 1.9) + ring(14.8, 6.2, 1.9),
  wave: path('M2.5 8.5c1.9 0 1.9 1.6 3.8 1.6s1.9-1.6 3.8-1.6 1.9 1.6 3.8 1.6 1.9-1.6 3.8-1.6 1.9 1.6 3.8 1.6M2.5 14.5c1.9 0 1.9 1.6 3.8 1.6s1.9-1.6 3.8-1.6 1.9 1.6 3.8 1.6 1.9-1.6 3.8-1.6 1.9 1.6 3.8 1.6'),
  arch: path('M2.8 20.5v-5.7a9.2 9.2 0 0 1 18.4 0v5.7h-5v-5.3a4.2 4.2 0 0 0-8.4 0v5.3z'),
  hat: path('M2.6 17.2c0-1.3 1.6-2.2 3.9-2.6L7.6 7a2.6 2.6 0 0 1 2.6-2.2h3.6A2.6 2.6 0 0 1 16.4 7l1.1 7.6c2.3.4 3.9 1.3 3.9 2.6 0 1.8-4.2 2.8-9.4 2.8s-9.4-1-9.4-2.8zM6.5 14.6c3.4 1.2 7.6 1.2 11 0'),
  paint: path('M4.5 3.5h11.5a1.8 1.8 0 0 1 1.8 1.8v3a1.8 1.8 0 0 1-1.8 1.8H4.5A1.8 1.8 0 0 1 2.7 8.3v-3a1.8 1.8 0 0 1 1.8-1.8zM17.8 6.2h2.5v6H11v2.6') + box(9, 14.8, 4, 6.7, 1.2),
  wing: path('M3 20.2C3.6 11.4 9.4 4.6 21 3.4c-1.8 2-2.3 3.9-1.8 6-2.3-.4-4 .4-5 2.4-2-.6-3.7 0-4.8 1.9-2.1-.4-3.6.4-4.4 2.4zM21 3.4l-6.8 8.4M21 3.4 9.4 13.7'),
  clock: ring(12, 12, 9.2) + path('M12 6.8v5.5l3.5 2.1'),
  pins: path('M12 2.4a2.8 2.8 0 0 0-2.7 3.6c.5 1.9.3 3.2-.6 5.1-1.5 3.2-1.4 6.9.3 10.4h6c1.7-3.5 1.8-7.2.3-10.4-.9-1.9-1.1-3.2-.6-5.1A2.8 2.8 0 0 0 12 2.4zM9.2 8.3h5.6')
}

export type IconName = keyof typeof shapes

export const iconNames = Object.keys(shapes) as IconName[]

export interface IconOptions {
  size?: number
  color?: string
  stroke?: number
}

export function icon(name: IconName, options: IconOptions = {}): string {
  const { size = 24, color = 'currentColor', stroke = 2 } = options
  const paint = color === 'currentColor' ? shapes[name] : shapes[name].replaceAll('currentColor', color)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paint}</svg>`
}

export const iconUrl = (name: IconName, options: IconOptions = {}) => `data:image/svg+xml,${encodeURIComponent(icon(name, { size: 512, color: '#ffffff', ...options }))}`

export async function iconImage(name: IconName, options: IconOptions = {}): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = iconUrl(name, options)
  await image.decode()
  return image
}

const socials: [RegExp, IconName][] = [
  [/github/, 'github'],
  [/linkedin|linkdin/, 'linkedin'],
  [/discord/, 'discord'],
  [/curr[ií]culo|resume|\bcv\b/, 'resume'],
  [/instagram/, 'instagram'],
  [/telegram|t\.me/, 'telegram'],
  [/^x\b|twitter|\/\/x\.com/, 'x'],
  [/^mailto:|mail/, 'mail']
]

export function socialIcon(social: { id: string; label: string; href: string }): IconName {
  for (const source of [social.id, social.label, social.href]) {
    const found = socials.find(([pattern]) => pattern.test(source.toLowerCase()))
    if (found) return found[1]
  }
  return 'link'
}
