import './styles/panel.css'
import './styles/art.css'
import { drawing, focusables, h, neighbour, type Direction } from './dom'
import { icon } from './icons'
import { L, sections, type Section } from './labels'
import type { Request, Shell, View } from './shell'
import { achievements } from './views/achievements'
import { map } from './views/map'
import { menu } from './views/menu'
import { controls, settings } from './views/options'
import { project, projects } from './views/projects'
import { about, certificates, downloads, jobs, now, socials, stack } from './views/reading'
import { wardrobe } from './views/wardrobe'

const build = (shell: Shell, request: Request): View => {
  switch (request.kind) {
    case 'menu':
      return menu(shell)
    case 'map':
      return shell.chart ? map(shell) : menu(shell)
    case 'project':
      return shell.portfolio.projects.length ? project(shell, request.index) : projects(shell)
    case 'projects':
      return projects(shell)
    case 'social':
      return socials(shell, request.id)
    case 'socials':
      return socials(shell)
    case 'jobs':
      return jobs(shell, request.index)
    case 'stack':
      return stack(shell)
    case 'certificates':
      return certificates(shell)
    case 'downloads':
      return downloads(shell, request.id)
    case 'about':
      return about(shell)
    case 'now':
      return now(shell)
    case 'settings':
      return settings(shell)
    case 'controls':
      return controls(shell)
    case 'achievements':
      return request.part === 'wardrobe' ? wardrobe(shell, request.reward) : achievements(shell)
  }
}

const sectionOf = (request: Request): Section => {
  if (request.kind === 'project') return 'projects'
  if (request.kind === 'social') return 'socials'
  if (request.kind === 'achievements' && request.part) return request.part
  return request.kind
}

const ARROWS: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const SCROLL: Record<string, number> = { ArrowUp: -72, ArrowDown: 72, PageUp: -420, PageDown: 420, Home: -1e6, End: 1e6 }

export class Panel {
  readonly element: HTMLDialogElement
  onChange: (request: Request | null) => void = () => {}
  #shell: Shell
  #reduced: () => boolean
  #stack: Request[] = []
  #view: View | null = null
  #content = h('div', { class: 'panel-content' })
  #back = h('button', { type: 'button', class: 'panel-key panel-back' })
  #sign = drawing(icon('brace', { size: 20 }), 'icon panel-sign')
  #note = h('p', { class: 'mono panel-note' })
  #leave = h('kbd', { text: 'Esc' })
  #close = h('button', { type: 'button', class: 'panel-key panel-close' }, this.#leave, drawing(icon('close', { size: 18, stroke: 2.4 })))

  constructor(shell: Shell, reduced: () => boolean) {
    this.#shell = shell
    this.#reduced = reduced
    this.#back.addEventListener('click', () => this.back())
    this.#close.addEventListener('click', () => this.close())
    this.element = h('dialog', { class: 'panel', 'aria-labelledby': 'panel-title' }, h('div', { class: 'panel-frame frame' }, this.#content, h('div', { class: 'panel-bar' }, this.#back, this.#sign, this.#note, this.#close)))
    this.element.addEventListener('cancel', (event) => {
      event.preventDefault()
      this.back()
    })
    this.element.addEventListener('close', () => !this.element.open && this.#stack.length && this.#clear())
    let pressed: EventTarget | null = null
    this.element.addEventListener('pointerdown', (event) => (pressed = event.target))
    this.element.addEventListener('click', (event) => event.target === this.element && pressed === this.element && this.close())
    this.element.addEventListener('keydown', (event) => this.#key(event))
  }

  get current(): Request | null {
    return this.#stack.at(-1) ?? null
  }

  open(request: Request, deeper = false) {
    if (deeper && this.#stack.length) this.#stack.push(request)
    else this.#stack = [request]
    this.#render()
  }

  swap(request: Request) {
    this.#stack.splice(-1, 1, request)
    this.#render()
  }

  back() {
    if (this.#view?.back?.()) return
    if (this.#stack.length < 2) return this.close()
    const left = this.#stack.pop()!
    this.#render(left)
  }

  close() {
    if (!this.#stack.length) return
    this.#clear()
    if (this.element.open) this.element.close()
  }

  refresh() {
    if (!this.current) return
    const top = this.#scroller()?.scrollTop ?? 0
    const all = focusables(this.element)
    const at = all.indexOf(document.activeElement as HTMLElement)
    this.#render(undefined, true)
    const scroller = this.#scroller()
    if (scroller) scroller.scrollTop = top
    if (at < 0) return
    const next = focusables(this.element)[at] ?? this.#content.querySelector<HTMLElement>('#panel-title')
    next?.focus({ preventScroll: true })
  }

  move(direction: Direction) {
    const active = document.activeElement
    if (active instanceof HTMLInputElement && (direction === 'left' || direction === 'right') && (active.type === 'range' || active.type === 'radio')) return this.#nudge(active, direction)
    if (this.#view?.key?.(direction === 'left' ? 'ArrowLeft' : direction === 'right' ? 'ArrowRight' : '')) return
    const next = neighbour(focusables(this.element), active, direction)
    next?.focus()
    next?.scrollIntoView({ block: 'nearest' })
  }

  step(direction: 1 | -1) {
    this.#view?.key?.(direction < 0 ? 'ArrowLeft' : 'ArrowRight')
  }

  confirm() {
    const active = document.activeElement
    if (active instanceof HTMLAnchorElement && active.target === '_blank') {
      if (!this.#shell.visit(active)) this.#note.textContent = this.#shell.locale.t(L.blocked)
    } else if (active instanceof HTMLElement && this.element.contains(active)) active.click()
  }

  scroll(amount: number) {
    this.#scroller()?.scrollBy(0, amount)
  }

  #clear() {
    this.#stack = []
    this.#view?.dispose?.()
    this.#view = null
    this.onChange(null)
    if (!this.element.open) this.#content.replaceChildren()
  }

  #render(from?: Request, quiet = false) {
    const request = this.current!
    const { t } = this.#shell.locale
    this.#view?.dispose?.()
    const view = build(this.#shell, request)
    this.#view = view
    this.#content.replaceChildren(view.node)
    this.#content.classList.toggle('is-quiet', quiet)
    this.element.dataset.layout = view.layout
    const parent = this.#stack.at(-2)
    this.#back.hidden = !parent
    this.#sign.hidden = !!parent
    this.#leave.hidden = !!parent
    this.#note.textContent = view.note ?? ''
    this.#close.setAttribute('aria-label', t(L.close))
    if (parent) {
      const name = t(sections[sectionOf(parent)])
      this.#back.setAttribute('aria-label', `${t(L.back)}: ${name}`)
      this.#back.replaceChildren(drawing(icon('left', { size: 18, stroke: 2.4 })), h('span', { text: name }), h('kbd', { text: 'Esc' }))
    }
    const fresh = !this.element.open
    if (fresh) {
      this.element.showModal()
      if (!this.#reduced()) this.element.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
    } else if (!quiet && !this.#reduced()) {
      view.node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 })
    }
    view.mounted?.()
    if (quiet) return
    const returned = from && this.#returning(from)
    const target = returned ?? view.focus ?? this.#content.querySelector<HTMLElement>('#panel-title')
    target?.focus({ preventScroll: !returned })
    this.onChange(request)
  }

  #returning(from: Request) {
    const name = this.#shell.locale.t(sections[sectionOf(from)])
    if (from.kind === 'project') return this.#content.querySelectorAll<HTMLElement>('.project-card')[from.index] ?? null
    return this.#content.querySelector<HTMLElement>(`button[aria-label="${name}"]`)
  }

  #scroller() {
    const areas = [...this.#content.querySelectorAll<HTMLElement>('[data-scroll]')]
    return areas.find((area) => area.scrollHeight > area.clientHeight + 1 && getComputedStyle(area).overflowY !== 'visible') ?? areas[0]
  }

  #nudge(input: HTMLInputElement, direction: 'left' | 'right') {
    const step = direction === 'right' ? 1 : -1
    if (input.type === 'range') {
      step > 0 ? input.stepUp() : input.stepDown()
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return
    }
    const group = [...this.element.querySelectorAll<HTMLInputElement>(`input[name="${input.name}"]`)]
    const next = group[group.indexOf(input) + step]
    next?.focus()
    next?.click()
  }

  #key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const { code } = event
    const target = event.target as HTMLElement
    if (code === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) this.back()
      return
    }
    if (code === 'Tab') return this.#wrap(event)
    if (target instanceof HTMLInputElement) return
    if (this.#view?.key?.(code)) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const direction = ARROWS[code]
    if (direction && this.#view?.grid && !event.shiftKey) {
      event.preventDefault()
      const next = neighbour(focusables(this.element), document.activeElement, direction)
      next?.focus()
      next?.scrollIntoView({ block: 'nearest' })
    } else if (code in SCROLL) {
      event.preventDefault()
      this.#scroller()?.scrollBy({ top: SCROLL[code], behavior: this.#reduced() || event.repeat ? 'auto' : 'smooth' })
    }
  }

  #wrap(event: KeyboardEvent) {
    const all = focusables(this.element)
    if (!all.length) return
    const first = all[0]
    const last = all.at(-1)!
    const active = document.activeElement
    const outside = !active || !this.element.contains(active)
    if (event.shiftKey && (active === first || outside || active?.getAttribute('tabindex') === '-1')) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && (active === last || outside)) {
      event.preventDefault()
      first.focus()
    }
  }
}
