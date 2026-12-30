import type { ScreenData } from '../../biomes/data'
import type { BiomeId, Lang, Portfolio, Social, Text } from '../../types'
import { CRESTS, NAMES } from '../../ui/map/sites.ts'
import { localized } from '../../portfolio/language.ts'
import { toolsOf } from '../../portfolio/tools.ts'
import { gist, hostOf, pick, shout, twoDigits } from '../texts/words.ts'

export type Kind = 'project' | 'now' | 'job' | 'stack' | 'certificate' | 'download' | 'social' | 'map' | 'photo' | 'section' | 'name'
export type Style = 'led' | 'black' | 'paper' | 'wood' | 'stain'
export const STYLES: Style[] = ['led', 'black', 'paper', 'wood', 'stain']
export const isPaint = (style: Style) => style === 'wood' || style === 'stain'

export interface Panel {
  kind: Kind
  lang: Lang
  title: string
  lines: string[]
  mark: string
  number: string
  text: string
  meta: string
  picture: string
  icon: string
  groups: { label: string; lines: string[] }[]
  items: string[]
  steps: { at: number; labels: string[] } | null
  here: [number, number, number] | null
  places: { text: string; x: number; z: number; top: number }[]
  dot: boolean
  purple: boolean
}

type Title = Record<Lang, [string, string?]>

export interface Wording {
  titles: Record<string, Title>
  sections: Record<string, Text>
  biomes: Record<string, { name: Text }>
  count: { projects(n: number): Text; certificates(n: number): Text; downloads(n: number): Text; links(n: number): Text; jobs(n: number): Text; tools(n: number): Text }
  L: Record<string, Text>
  socialLines: Record<string, Text>
  iconOf(social: Social): string
  places: { id: string; x: number; z: number }[]
}

const blank = (kind: Kind, lang: Lang): Panel => ({ kind, lang, title: '', lines: [], mark: '', number: '', text: '', meta: '', picture: '', icon: '', groups: [], items: [], steps: null, here: null, places: [], dot: false, purple: false })

const ALIAS: Record<string, string> = { project: 'projects', job: 'jobs', certificate: 'certificates', download: 'downloads', social: 'socials', links: 'socials', experience: 'jobs', name: 'about' }

const order = (index: number, total: number) => `${twoDigits(index + 1)} / ${twoDigits(total)}`

const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : -1)

function find<T extends { id: string }>(list: T[], data: ScreenData): [T, number] | null {
  const byIndex = whole(data.index)
  if (byIndex >= 0) return list[byIndex] ? [list[byIndex], byIndex] : null
  if (typeof data.id !== 'string' && typeof data.id !== 'number') return null
  const id = String(data.id).toLowerCase()
  const at = list.findIndex((item) => item.id.toLowerCase() === id)
  return at < 0 ? null : [list[at], at]
}

const year = (text: string) => /\d{4}/.exec(text)?.[0] ?? ''

export function panelOf(data: ScreenData, source: Portfolio, lang: Lang, words: Wording): Panel {
  const portfolio = localized(source, lang)
  const kind = String(data.kind ?? '').toLowerCase()
  const say = (text?: Text) => text?.[lang] ?? ''
  const section = (name: string): Panel => {
    const key = ALIAS[name] ?? name
    const title = words.titles[key]
    if (!title) {
      const panel = blank('name', lang)
      return { ...panel, title: shout(portfolio.name || 'Lucas Lima'), lines: shout(portfolio.name || 'Lucas Lima').split(' '), icon: 'brace', text: say(words.L.tag) }
    }
    const totals: Record<string, Text | null> = {
      projects: words.count.projects(portfolio.projects.length),
      jobs: words.count.jobs(portfolio.jobs.length),
      stack: words.count.tools(toolsOf(portfolio).length),
      certificates: words.count.certificates(portfolio.certificates.length),
      downloads: words.count.downloads(portfolio.downloads.length),
      socials: words.count.links(portfolio.socials.length)
    }
    const lines = title[lang].filter((line): line is string => !!line)
    const icons: Record<string, string> = { projects: 'projects', jobs: 'job', stack: 'stack', certificates: 'certificate', downloads: 'download', socials: 'link', about: 'about', now: 'now', map: 'map' }
    return { ...blank('section', lang), title: lines.join(''), lines, text: say(totals[key] ?? undefined) || say(words.L.tag), icon: icons[key] ?? 'brace', purple: key === 'projects' }
  }
  switch (kind) {
    case 'project': {
      const found = find(portfolio.projects, data)
      if (!found) return section('projects')
      const [item, index] = found
      return { ...blank('project', lang), title: shout(item.title), mark: say(words.sections.projects).toUpperCase(), number: order(index, portfolio.projects.length), text: item.line ?? gist(item.description, 104), meta: hostOf(item.liveUrl || item.githubUrl), picture: item.image, purple: true }
    }
    case 'job': {
      const found = find(portfolio.jobs, data)
      if (!found) return section('jobs')
      const [item, index] = found
      return {
        ...blank('job', lang),
        title: shout(item.role),
        mark: say(words.sections.jobs).toUpperCase(),
        number: order(index, portfolio.jobs.length),
        text: item.company,
        meta: [item.start, item.end].filter(Boolean).join(' – '),
        icon: 'job',
        steps: { at: index, labels: portfolio.jobs.map((job) => year(job.start)) }
      }
    }
    case 'stack': {
      const found = find(portfolio.stack, data)
      if (!found) return section('stack')
      const [item, index] = found
      return { ...blank('stack', lang), title: shout(item.title), mark: say(words.sections.stack).toUpperCase(), number: order(index, portfolio.stack.length), text: say(words.count.tools(item.items.length)), items: item.items, icon: 'stack' }
    }
    case 'certificate': {
      const found = find(portfolio.certificates, data)
      if (!found) return section('certificates')
      const [item, index] = found
      return { ...blank('certificate', lang), title: shout(item.title), mark: say(words.sections.certificates).toUpperCase(), number: order(index, portfolio.certificates.length), text: item.institution, icon: 'certificate' }
    }
    case 'download': {
      const found = find(portfolio.downloads, data)
      if (!found) return section('downloads')
      const [item, index] = found
      return { ...blank('download', lang), title: shout(item.name), mark: say(words.sections.downloads).toUpperCase(), number: order(index, portfolio.downloads.length), text: item.line ?? gist(item.description, 90), meta: hostOf(item.url), icon: 'download' }
    }
    case 'social': {
      const found = find(portfolio.socials, data)
      if (!found) return section('socials')
      const [item] = found
      const icon = words.iconOf(item)
      return { ...blank('social', lang), title: shout(item.label), mark: say(words.sections.socials).toUpperCase(), text: say(words.socialLines[icon] ?? words.socialLines.link), meta: hostOf(item.href), icon }
    }
    case 'now': {
      const groups = [
        { label: say(words.L.building), lines: portfolio.building },
        { label: say(words.L.learning), lines: portfolio.learning },
        { label: say(words.L.reading), lines: portfolio.reading ? [portfolio.reading] : [] }
      ].filter((group) => group.lines.length)
      const lines = words.titles.now[lang].filter((line): line is string => !!line)
      if (!groups.length && !portfolio.status) return section('now')
      return { ...blank('now', lang), title: lines.join(' '), lines, groups, text: portfolio.status, meta: portfolio.location, dot: true, icon: 'now' }
    }
    case 'map': {
      const lines = words.titles.map[lang].filter((line): line is string => !!line)
      const [temple] = CRESTS
      const places = [...words.places.map(({ id }) => ({ text: `${say(words.biomes[id]?.name)}.`, ...NAMES[id as BiomeId] })), { text: temple.name[lang], x: temple.x, z: temple.z, top: temple.top }]
      return { ...blank('map', lang), title: lines.join(' '), lines, here: [data.at[0], data.at[1], data.at[2]], text: say(words.L.here), places, icon: 'map' }
    }
    case 'photo':
    case 'image': {
      const src = [data.src, data.image, data.picture].find((value): value is string => typeof value === 'string' && !!value) ?? ''
      const said = [data.caption, data.text, data.title].find((value): value is string => typeof value === 'string' && !!value) ?? ''
      return { ...blank('photo', lang), picture: src, title: pick(said, lang), icon: 'photo' }
    }
    default:
      return section(kind)
  }
}

const PRINTED: Record<Kind, Style> = { project: 'paper', now: 'wood', job: 'wood', stack: 'wood', certificate: 'paper', download: 'wood', social: 'wood', map: 'paper', photo: 'paper', section: 'wood', name: 'wood' }

export function styleOf(data: ScreenData, kind: Kind): Style {
  const asked = data.style as Style
  const printed = data.lit === false || data.glow === 0
  if (STYLES.includes(asked)) return asked === 'led' && printed ? 'black' : asked
  return printed ? PRINTED[kind] : 'led'
}
