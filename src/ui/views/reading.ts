import '../styles/reading.css'
import { box } from '../art/box'
import { clock } from '../art/clock'
import { follow } from '../art/draw'
import { links } from '../art/links'
import { logo } from '../art/logo'
import { medal } from '../art/medal'
import { plates } from '../art/plates'
import { trail } from '../art/trail'
import { drawing, external, h, type Child } from '../dom'
import { icon, socialIcon } from '../icons'
import { L, count, socialLines } from '../labels'
import { REPOSITORY, SITE_URL } from '../loader'
import { split, type Shell, type View } from '../shell'

const pretty = (href: string) => {
  if (href.startsWith('mailto:')) return href.slice(7).split('?')[0]
  const url = new URL(href)
  const host = url.hostname.replace(/^www\./, '')
  const full = `${host}${url.pathname.replace(/\/$/, '')}`
  return full.length <= 30 ? full : host
}

const nothing = (shell: Shell) => h('p', { class: 'mono', text: shell.locale.t(L.empty) })

export function socials(shell: Shell, id?: string): View {
  const { portfolio, locale } = shell
  const { t } = locale
  const art = links(portfolio.socials)
  let focus: HTMLElement | undefined
  const items = portfolio.socials.map((social, at) => {
    const name = socialIcon(social)
    const link = h(
      'a',
      { class: 'social frame', href: social.href, ...external },
      drawing(icon(name, { size: 30 })),
      h('span', { class: 'social-text' }, h('b', { text: social.label }), h('span', { class: 'mono', text: pretty(social.href) })),
      h('span', { class: 'mono social-line', text: t(socialLines[name] ?? socialLines.link) }),
      drawing(icon('external', { size: 16 }), 'icon social-out'),
      h('span', { class: 'sr', text: `, ${t(L.newTab)}` })
    )
    if (social.id === id) focus = link
    return h('li', null, follow(link, art, at))
  })
  return { node: split(shell, 'socials', items.length ? [h('ul', { class: 'socials' }, ...items)] : [nothing(shell)], art), note: t(count.links(items.length)), layout: 'split', focus, grid: true }
}

export function jobs(shell: Shell, index?: number): View {
  const { portfolio, locale } = shell
  const art = trail(portfolio.jobs)
  let focus: HTMLElement | undefined
  const items = portfolio.jobs.map((job, at) => {
    const node = h(
      'li',
      { class: at === index ? 'is-current' : '', tabindex: at === index ? '-1' : null },
      h('h3', { text: job.role }),
      job.company && h('p', { text: job.company }),
      h('p', { class: 'timeline-date', text: [job.start, job.end].filter(Boolean).join(' – ') })
    )
    if (at === index) focus = node
    return follow(node, art, at)
  })
  return {
    node: split(shell, 'jobs', items.length ? [h('ol', { class: 'timeline' }, ...items)] : [nothing(shell)], art),
    note: locale.t(count.jobs(items.length)),
    layout: 'split',
    focus,
    mounted: () => focus?.scrollIntoView({ block: 'center' })
  }
}

export function stack(shell: Shell): View {
  const { portfolio, locale } = shell
  const art = plates(portfolio.stack)
  const total = new Set(portfolio.stack.flatMap((group) => group.items)).size
  const groups = portfolio.stack.map((group, at) => follow(h('section', { class: 'stack-group' }, h('h3', { text: group.title }), h('ul', { class: 'pills' }, ...group.items.map((item) => h('li', { class: 'pill', text: item })))), art, at))
  return { node: split(shell, 'stack', groups.length ? groups : [nothing(shell)], art), note: locale.t(count.tools(total)), layout: 'split' }
}

const row = (href: string, content: Child[], newTab: string, className = '') =>
  h('li', null, h(href ? 'a' : 'div', { class: `row ${className}`, ...(href ? { href, ...external } : {}) }, ...content, href && drawing(icon('external', { size: 16 }), 'icon row-out'), href && h('span', { class: 'sr', text: `, ${newTab}` })))

export function certificates(shell: Shell): View {
  const { portfolio, locale } = shell
  const art = medal(portfolio.certificates)
  const items = portfolio.certificates.map((item, at) => follow(row(item.url, [h('b', { text: item.title }), h('span', { class: 'mono', text: item.institution })], locale.t(L.newTab), 'row-certificate'), art, at))
  return { node: split(shell, 'certificates', items.length ? [h('ul', { class: 'rows' }, ...items)] : [nothing(shell)], art), note: locale.t(count.certificates(items.length)), layout: 'split' }
}

export function downloads(shell: Shell, id?: string): View {
  const { portfolio, locale } = shell
  const art = box(portfolio.downloads)
  let focus: HTMLElement | undefined
  const items = portfolio.downloads.map((item, at) => {
    const node = row(item.url, [drawing(icon(item.id === id ? 'gift' : 'download', { size: 22 })), h('span', { class: 'row-text' }, h('b', { text: item.name }), h('span', { text: item.description }))], locale.t(L.newTab), 'row-download')
    if (item.id === id) {
      node.classList.add('is-current')
      focus = node.querySelector('a') ?? undefined
    }
    return follow(node, art, at)
  })
  return {
    node: split(shell, 'downloads', items.length ? [h('ul', { class: 'rows' }, ...items)] : [nothing(shell)], art),
    note: locale.t(count.downloads(items.length)),
    layout: 'split',
    focus,
    mounted: () => focus?.scrollIntoView({ block: 'nearest' })
  }
}

const fact = (label: string, ...values: Child[]) => values.some(Boolean) && h('div', { class: 'fact' }, h('dt', { class: 'mono', text: label }), h('dd', null, ...values))

export function about(shell: Shell): View {
  const { portfolio, locale } = shell
  const { t } = locale
  const art = logo()
  const body = [
    portfolio.bio && h('p', { class: 'about-bio', text: portfolio.bio }),
    h('dl', { class: 'facts' }, fact(t(L.location), portfolio.location), fact(t(L.status), portfolio.status)),
    h('p', { class: 'mono available' }, h('i', null), h('span', { text: t(L.available) })),
    h(
      'div',
      { class: 'about-links' },
      h('a', { class: 'button solid', href: SITE_URL, ...external }, h('span', { text: 'lucas-lima.xyz' }), drawing(icon('external', { size: 16, stroke: 2.4 }))),
      h('a', { class: 'button', href: REPOSITORY, ...external }, drawing(icon('github', { size: 16 })), h('span', { text: t(L.source) }))
    )
  ]
  return { node: split(shell, 'about', body, art), note: portfolio.handle, layout: 'split', dispose: art.dispose }
}

export function now(shell: Shell): View {
  const { portfolio, locale } = shell
  const { t } = locale
  const art = clock()
  const list = (items: string[]) => items.map((item) => h('p', { text: item }))
  const body = [
    h(
      'dl',
      { class: 'facts facts-wide' },
      fact(t(L.building), ...list(portfolio.building)),
      fact(t(L.learning), ...list(portfolio.learning)),
      fact(t(L.reading), ...(portfolio.reading ? list([portfolio.reading]) : [])),
      fact(t(L.location), ...(portfolio.location ? list([portfolio.location]) : []))
    )
  ]
  return { node: split(shell, 'now', body, art), note: portfolio.status, layout: 'split', dispose: art.dispose }
}
