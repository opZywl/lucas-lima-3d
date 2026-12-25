import '../styles/projects.css'
import { dataUrl } from '../../portfolio/data'
import type { Project } from '../../types'
import { drawing, external, h } from '../dom'
import { icon } from '../icons'
import type { Locale } from '../i18n'
import { L, count } from '../labels'
import { heading, type Shell, type View } from '../shell'
import { rings } from './menu'

const two = (value: number) => String(value).padStart(2, '0')

function picture(project: Project, locale: Locale, eager = false) {
  const figure = h('figure', { class: 'picture' })
  const fail = () => figure.replaceChildren(h('span', { class: 'mono', text: locale.t(L.noPicture) }))
  if (!project.image) fail()
  else figure.append(h('img', { src: dataUrl(project.image), alt: '', width: 1024, height: 576, loading: eager ? 'eager' : 'lazy', decoding: 'async', draggable: 'false', onerror: fail }))
  return figure
}

export function projects(shell: Shell): View {
  const { portfolio, locale } = shell
  const node = h(
    'div',
    { class: 'projects', 'data-scroll': true },
    h('header', { class: 'projects-title' }, rings(), heading('projects', locale), h('p', { class: 'mono', text: locale.t(count.projects(portfolio.projects.length)) })),
    ...portfolio.projects.map((project, index) =>
      h(
        'button',
        { type: 'button', class: 'project-card', onclick: () => shell.open({ kind: 'project', index }) },
        picture(project, locale, index < 6),
        h('span', { class: 'project-card-text' }, h('b', { text: project.title }), h('span', { class: 'mono', 'aria-hidden': 'true', text: two(index + 1) }))
      )
    )
  )
  return { node, layout: 'projects', grid: true }
}

export function project(shell: Shell, index: number): View {
  const { portfolio, locale } = shell
  const { t } = locale
  const list = portfolio.projects
  const at = ((index % list.length) + list.length) % list.length
  const current = list[at]
  const go = (step: number) => shell.swap({ kind: 'project', index: (at + step + list.length) % list.length })
  const code = current.githubUrl
  const live = current.liveUrl !== code ? current.liveUrl : ''

  const button = (href: string, label: string, solid: boolean, github: boolean) =>
    h('a', { class: `button${solid ? ' solid' : ''}`, href, ...external }, github && drawing(icon('github', { size: 17 })), h('span', { text: label }), !github && drawing(icon('external', { size: 16, stroke: 2.4 })), h('span', { class: 'sr', text: `, ${t(L.newTab)}` }))

  const step = (label: string, target: Project, direction: number) =>
    h(
      'button',
      { type: 'button', class: `project-step ${direction < 0 ? 'is-before' : 'is-after'}`, onclick: () => go(direction) },
      drawing(icon(direction < 0 ? 'left' : 'right', { size: 18 })),
      h('span', { class: 'project-step-text' }, h('span', { class: 'mono', text: label }), h('b', { text: target.title }))
    )

  const figure = picture(current, locale, true)
  let from = 0
  figure.addEventListener('pointerdown', (event) => (from = event.clientX))
  figure.addEventListener('pointerup', (event) => {
    if (from && Math.abs(event.clientX - from) > 48) go(event.clientX < from ? 1 : -1)
    from = 0
  })

  const node = h(
    'article',
    { class: 'project', 'data-scroll': true },
    figure,
    h(
      'div',
      { class: 'project-text' },
      h('p', { class: 'mono', text: `${two(at + 1)} / ${two(list.length)}` }),
      h('h2', { class: 'project-title', id: 'panel-title', tabindex: '-1', text: current.title }),
      h('p', { class: 'project-description', lang: 'en', text: current.description }),
      h('div', { class: 'project-links' }, live && button(live, t(L.viewProject), true, false), code && button(code, t(L.code), !live, true))
    ),
    list.length > 1 && h('nav', { class: 'project-steps' }, step(t(L.previous), list[(at - 1 + list.length) % list.length], -1), step(t(L.next), list[(at + 1) % list.length], 1))
  )
  for (const near of [list[(at + 1) % list.length], list[(at - 1 + list.length) % list.length]]) if (near.image) new Image().src = dataUrl(near.image)

  return {
    node,
    layout: 'project',
    mounted: () => shell.achievements.projectSeen(current.id),
    key(code) {
      if (code !== 'ArrowLeft' && code !== 'ArrowRight') return false
      go(code === 'ArrowLeft' ? -1 : 1)
      return true
    }
  }
}
