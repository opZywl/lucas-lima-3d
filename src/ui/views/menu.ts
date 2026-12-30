import '../styles/menu.css'
import { toolsOf } from '../../portfolio/tools'
import { logo } from '../art/logo'
import { drawing, external, h, type Child } from '../dom'
import { icon, socialIcon, type IconName } from '../icons'
import { L, count, sections, type Section } from '../labels'
import { REPOSITORY, SITE_URL, languageSwitch } from '../loader'
import { heading, type Request, type Shell, type View } from '../shell'

export const RINGS = [230, 310, 390, 470, 550, 630, 710, 790]

export const rings = () => h('span', { class: 'rings', 'aria-hidden': 'true' }, ...RINGS.map((size, index) => h('i', { style: `--s:${size}px;--o:${(0.23 - index * 0.03).toFixed(2)};--d:${(index * 0.06).toFixed(2)}s` })))

export function menu(shell: Shell): View {
  const { portfolio, locale } = shell
  const { t } = locale
  const card = (section: Section, request: Request, className: string, ...content: Child[]) =>
    h('button', { type: 'button', class: `bento-card frame ${className}`, 'aria-label': t(sections[section]), onclick: () => shell.open(request) }, heading(section, locale, 'span'), ...content)

  const latest = portfolio.jobs.slice(-5).reverse()
  const tools = toolsOf(portfolio)
  const fact = (label: string, value?: string) => value && h('span', null, h('span', { class: 'mono', text: label }), h('span', { text: value }))

  const brand = logo()
  const intro = h(
    'div',
    { class: 'bento-intro frame' },
    heading('menu', locale),
    brand.node,
    h('p', { class: 'bento-bio', text: portfolio.bio }),
    h(
      'div',
      { class: 'bento-links' },
      h('a', { class: 'button solid', href: SITE_URL, ...external }, h('span', { text: t(L.site) }), drawing(icon('external', { size: 16, stroke: 2.4 }))),
      h('a', { class: 'button', href: REPOSITORY, ...external }, drawing(icon('github', { size: 16 })), h('span', { text: t(L.source) })),
      languageSwitch(locale, (lang) => shell.setLang(lang))
    )
  )

  const links = h(
    'div',
    { class: 'bento-social' },
    h('button', { type: 'button', class: 'bento-label', 'aria-label': t(sections.socials), onclick: () => shell.open({ kind: 'socials' }) }, heading('socials', locale, 'span')),
    ...portfolio.socials.slice(0, 5).map((social) => h('a', { class: 'social-tile', href: social.href, ...external, 'aria-label': `${social.label}, ${t(L.newTab)}` }, drawing(icon(socialIcon(social), { size: 22 })), h('span', { class: 'tip', 'aria-hidden': 'true' }, h('b', { text: social.label }))))
  )

  const action = (name: IconName, label: string, run: () => void, section?: Section) => h('button', { type: 'button', class: 'bento-action', 'aria-label': section && t(sections[section]), onclick: run }, drawing(icon(name, { size: 18 })), h('span', { text: label }))
  const door = (kind: 'map' | 'achievements' | 'controls' | 'settings', name: IconName, label = t(sections[kind])) => action(name, label, () => shell.open({ kind }), kind)

  const node = h(
    'div',
    { class: 'bento', 'data-scroll': true },
    h(
      'div',
      { class: 'bento-actions' },
      !!shell.chart && door('map', 'map', t(L.map)),
      shell.started && action('photo', t(L.photo), () => shell.photo()),
      shell.started && action('respawn', t(L.respawn), () => shell.respawn()),
      door('achievements', 'trophy'),
      door('controls', 'gamepad'),
      door('settings', 'settings')
    ),
    intro,
    h('button', { type: 'button', class: 'bento-card bento-projects', 'aria-label': t(sections.projects), onclick: () => shell.open({ kind: 'projects' }) }, rings(), heading('projects', locale, 'span'), h('span', { class: 'mono', text: t(count.projects(portfolio.projects.length)) })),
    links,
    card(
      'jobs',
      { kind: 'jobs' },
      'bento-jobs',
      h('span', { class: 'bento-timeline' }, ...latest.map((job) => h('span', { class: 'bento-job' }, h('b', { text: [job.role, job.company].filter(Boolean).join(' - ') }), h('span', { class: 'bento-date', text: [job.start, job.end].filter(Boolean).join(' – ') }))))
    ),
    card('stack', { kind: 'stack' }, 'bento-stack', h('span', { class: 'pills' }, ...tools.slice(0, 8).map((tool) => h('span', { class: 'pill', text: tool }))), h('span', { class: 'mono', text: t(count.tools(tools.length)) })),
    card('certificates', { kind: 'certificates' }, 'bento-certificates', h('span', { class: 'mono', text: t(count.certificates(portfolio.certificates.length)) })),
    card('downloads', { kind: 'downloads' }, 'bento-downloads', h('span', { class: 'mono', text: t(count.downloads(portfolio.downloads.length)) })),
    card('now', { kind: 'now' }, 'bento-now', h('span', { class: 'bento-facts' }, fact(t(L.building), portfolio.building[0]), fact(t(L.learning), portfolio.learning.at(-1)), fact(t(L.reading), portfolio.reading))),
    card('about', { kind: 'about' }, 'bento-about', h('span', { class: 'mono', text: portfolio.handle }))
  )
  return { node, layout: 'menu', note: new URL(SITE_URL).host, grid: true, focus: node.querySelector<HTMLElement>('.bento-action') ?? undefined, dispose: brand.dispose }
}
