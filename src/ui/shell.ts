import type { Device } from '../input/mapping'
import type { BiomeId, Lang, PanelRequest, Portfolio, Text } from '../types'
import type { Achievements } from './achievements'
import type { Chart } from './chart'
import { h, type Child } from './dom'
import type { Locale } from './i18n'
import type { SettingsStore } from './settings'
import { sections, titles, type Section } from './labels'

export type Request = PanelRequest | { kind: 'menu' } | { kind: 'map' } | { kind: 'settings' } | { kind: 'controls' } | { kind: 'achievements'; part?: 'wardrobe' }

export interface Shell {
  readonly locale: Locale
  readonly settings: SettingsStore
  readonly achievements: Achievements
  readonly portfolio: Portfolio
  readonly device: Device
  readonly chart: Chart | null
  readonly started: boolean
  readonly spot: { x: number; z: number; yaw: number; biome: BiomeId | null }
  open(request: Request): void
  swap(request: Request): void
  close(): void
  travel(biome: BiomeId, to?: string): void
  respawn(): void
  photo(): void
  setLang(lang: Lang): void
  visit(link: HTMLAnchorElement): void
}

export interface View {
  node: HTMLElement
  layout: 'menu' | 'split' | 'project' | 'projects' | 'map' | 'wardrobe'
  focus?: HTMLElement
  grid?: boolean
  mounted?(): void
  dispose?(): void
  key?(code: string): boolean
  back?(): boolean
}

export const heading = (section: Section, locale: Locale, tag: 'h2' | 'span' = 'h2') => {
  const lines = titles[section][locale.lang]
  const node = h(tag, { class: 'title', ...(tag === 'h2' ? { id: 'panel-title', tabindex: '-1', 'aria-label': locale.t(sections[section]) } : { 'aria-hidden': 'true' }) })
  for (const line of lines) if (line) node.append(h('span', { text: line }))
  return node
}

export function split(shell: Shell, section: Section, note: Text | null, body: Child[], extra: Child[] = []): HTMLElement {
  const { t } = shell.locale
  return h(
    'div',
    { class: `split split-${section}`, 'data-scroll': true },
    h('header', { class: 'split-side' }, heading(section, shell.locale), note && h('p', { class: 'mono split-note', text: t(note) }), ...extra),
    h('div', { class: 'split-body', 'data-scroll': true }, ...body)
  )
}
