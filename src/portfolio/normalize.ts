import type { Certificate, Download, Job, Portfolio, Project, Social, StackGroup } from '../types.ts'

export const SITE = 'https://lucas-lima.xyz'
export const MIRROR = 'https://opzywl.github.io'
export const ENDPOINT = `${SITE}/api/site/config`

type Bag = Record<string, unknown>

const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g

const bag = (value: unknown): Bag => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Bag) : {})

export const text = (value: unknown, limit = 400) => {
  if (typeof value !== 'string') return ''
  const clean = value.replace(/\r\n?/g, '\n').replace(CONTROL, ' ').trim()
  return clean.length > limit ? `${clean.slice(0, limit - 1).trimEnd()}…` : clean
}

const line = (value: unknown, limit = 160) => text(value, limit).replace(/\s+/g, ' ')

const lines = (value: unknown) =>
  text(value, 2000)
    .split('\n')
    .map((row) => line(row, 240))
    .filter(Boolean)
    .slice(0, 12)

export const link = (value: unknown) => {
  if (typeof value !== 'string') return ''
  const raw = value.trim()
  if (!raw || raw.length > 2048 || /[\s\\]/.test(raw) || raw.search(CONTROL) >= 0) return ''
  const relative = raw.startsWith('/') && !raw.startsWith('//')
  if (!relative && !/^(https|mailto):/i.test(raw)) return ''
  try {
    const url = new URL(raw, SITE)
    if (url.username || url.password) return ''
    return url.protocol === 'https:' || url.protocol === 'mailto:' ? url.href : ''
  } catch {
    return ''
  }
}

export const picture = (value: unknown) => {
  const url = link(value)
  return url.startsWith('https:') ? url : ''
}

export const mirrored = (url: string) => (url.startsWith(`${SITE}/`) ? MIRROR + url.slice(SITE.length) : url)

const slug = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim().replace(/[^\w-]+/g, '-').slice(0, 64) : '')

const rank = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER)

const byOrder = (a: Bag, b: Bag) => rank(a.order) - rank(b.order)
const byWeight = (a: Bag, b: Bag) => byOrder(a, b) || (Number(b.weight) || 0) - (Number(a.weight) || 0)

function collect<T extends { id: string }>(source: unknown, make: (item: Bag, id: string) => T | null, sort = byOrder, limit = 60): T[] {
  const seen = new Set<string>()
  const result: T[] = []
  const items = Array.isArray(source) ? source.map(bag).filter((item) => item.visible !== false) : []
  for (const item of items.sort(sort)) {
    const id = slug(item.id)
    if (!id || seen.has(id)) continue
    const value = make(item, id)
    if (!value) continue
    seen.add(id)
    result.push(value)
    if (result.length === limit) break
  }
  return result
}

const project = (item: Bag, id: string): Project | null => {
  const title = line(item.title, 80)
  const githubUrl = link(item.githubUrl)
  const liveUrl = link(item.liveUrl) || githubUrl
  return title ? { id, title, description: text(item.description, 600), image: picture(item.image), liveUrl, githubUrl } : null
}

const social = (item: Bag, id: string): Social | null => {
  const label = line(item.label, 40)
  const href = link(item.href)
  return label && href ? { id, label, href } : null
}

const job = (item: Bag, id: string): Job | null => {
  const role = line(item.role, 100)
  const company = line(item.company, 100)
  return role ? { id, role, company, start: line(item.startDate, 24), end: line(item.endDate, 24) } : null
}

const group = (item: Bag, id: string): StackGroup | null => {
  const title = line(item.title, 60).replace(/\s*:$/, '')
  const items = (Array.isArray(item.items) ? item.items : []).map((name) => line(name, 40)).filter(Boolean)
  return title && items.length ? { id, title, items: [...new Set(items)].slice(0, 40) } : null
}

const certificate = (item: Bag, id: string): Certificate | null => {
  const title = line(item.title, 140)
  return title ? { id, title, institution: line(item.institution, 80), url: link(item.certificateUrl) || link(item.institutionUrl) } : null
}

const download = (item: Bag, id: string): Download | null => {
  const name = line(item.name, 60)
  const page = slug(item.slug) || id
  return name ? { id, name, description: text(item.desc, 400), url: `${SITE}/archives/${page}` } : null
}

export function normalize(input: unknown): Portfolio {
  const config = bag(input)
  const content = bag(config.content)
  const now = bag(config.now)
  const portfolio: Portfolio = {
    name: line(content.footerName, 60) || 'Lucas Lima',
    handle: line(content.name, 40) || 'Zywl',
    bio: text(content.bio, 600),
    location: line(now.location, 80),
    status: line(now.quickStatus, 200),
    building: lines(now.currentlyBuilding),
    learning: lines(now.currentlyLearning),
    reading: line(now.currentlyReading, 160),
    projects: collect(config.projects, project),
    socials: collect(config.socials, social),
    jobs: collect(config.experience, job),
    stack: collect(config.techStack, group),
    certificates: collect(config.certificates, certificate, byWeight, 120),
    downloads: collect(config.archives, download),
    live: false
  }
  if (!portfolio.projects.length || !portfolio.socials.length) throw new Error('site config without projects or socials')
  return portfolio
}
