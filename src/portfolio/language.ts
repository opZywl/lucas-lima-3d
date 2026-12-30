import { localDate } from '../content/texts/words.ts'
import type { Lang, Portfolio } from '../types.ts'
import { corrections, downloads, english, lines, phrases, projects } from './portuguese.ts'

export const markOf = (text: string) => {
  let mark = 0x811c9dc5
  for (let i = 0; i < text.length; i++) mark = Math.imul(mark ^ text.charCodeAt(i), 0x01000193)
  return (mark >>> 0).toString(36)
}

const fresh = (table: typeof projects, id: string, text: string) => table[id]?.[0] === markOf(text)

const known = new WeakMap<Portfolio, Partial<Record<Lang, Portfolio>>>()

function write(portfolio: Portfolio, lang: Lang): Portfolio {
  const say = (text: string) => (lang === 'pt' ? phrases[text] : english[text]) ?? corrections[text] ?? text
  const long = (table: typeof projects, id: string, text: string) => (lang === 'pt' ? (table[id]?.[1] ?? say(text)) : say(text))
  const line = (table: typeof projects, id: string, text: string) => (lang === 'pt' || fresh(table, id, text) ? lines[id]?.[lang] : undefined)
  return {
    ...portfolio,
    bio: say(portfolio.bio),
    location: say(portfolio.location),
    status: say(portfolio.status),
    building: portfolio.building.map(say),
    learning: portfolio.learning.map(say),
    reading: say(portfolio.reading),
    projects: portfolio.projects.map((project) => ({ ...project, description: long(projects, project.id, project.description), line: line(projects, project.id, project.description) })),
    socials: portfolio.socials.map((social) => ({ ...social, label: say(social.label) })),
    jobs: portfolio.jobs.map((job) => ({ ...job, role: say(job.role), company: say(job.company), start: localDate(job.start, lang), end: localDate(job.end, lang) })),
    stack: portfolio.stack.map((group) => ({ ...group, title: say(group.title), items: group.items.map(say) })),
    certificates: portfolio.certificates.map((certificate) => ({ ...certificate, title: say(certificate.title) })),
    downloads: portfolio.downloads.map((download) => ({ ...download, description: long(downloads, download.id, download.description), line: line(downloads, download.id, download.description) }))
  }
}

export function localized(portfolio: Portfolio, lang: Lang): Portfolio {
  const versions = known.get(portfolio) ?? {}
  known.set(portfolio, versions)
  return (versions[lang] ??= write(portfolio, lang))
}

export function untranslated(portfolio: Portfolio): string[] {
  const short = [portfolio.bio, portfolio.location, portfolio.status, ...portfolio.building, ...portfolio.learning, portfolio.reading, ...portfolio.jobs.map((job) => job.role), ...portfolio.stack.map((group) => group.title)]
  const changed = (table: typeof projects, list: { id: string; description: string }[]) => list.filter(({ id, description }) => description && !fresh(table, id, description)).map(({ description }) => description)
  return [...short.filter((text) => text && !(text in phrases)), ...changed(projects, portfolio.projects), ...changed(downloads, portfolio.downloads)]
}
