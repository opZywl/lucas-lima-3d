import { icon, type IconName } from '../icons'

export interface Art {
  node: HTMLElement
  light?(at: number | null): void
  dispose?(): void
}

export const WIDE = 276
export const TALL = 300

export const at = (value: number) => Number(value.toFixed(2))

export const glyph = (name: IconName, x: number, y: number, size: number, stroke = 2) => icon(name, { size, stroke }).replace('<svg ', `<svg x="${at(x - size / 2)}" y="${at(y - size / 2)}" `)

export const tile = (x: number, y: number, size: number, inside: string, className = '', style = '') => {
  const half = size / 2
  const round = at(size * 0.29)
  return `<g class="art-tile ${className}" style="${style}"><rect x="${at(x - half)}" y="${at(y - half)}" width="${size}" height="${size}" rx="${round}"/><rect class="art-rim" x="${at(x - half + 2.5)}" y="${at(y - half + 2.5)}" width="${size - 5}" height="${size - 5}" rx="${at(round - 2.5)}"/>${inside}</g>`
}

const BRACE = 'M55 37H46a16 16 0 0 0-16 16v81a16 16 0 0 1-16 16H6M55 263H46a16 16 0 0 1-16-16v-81a16 16 0 0 0-16-16H6'

export const braces = `<path class="art-brace is-left" d="${BRACE}"/><g transform="matrix(-1 0 0 1 ${WIDE} 0)"><path class="art-brace is-right" d="${BRACE}"/></g>`

export function art(name: string, inside: string, tall = TALL, framed = true): HTMLElement {
  const node = document.createElement('div')
  node.className = `split-art art-${name}`
  node.setAttribute('aria-hidden', 'true')
  node.innerHTML = `<svg viewBox="0 0 ${WIDE} ${tall}" preserveAspectRatio="xMidYMid meet" fill="none" stroke-linecap="round" stroke-linejoin="round">${framed ? braces : ''}<g class="art-core">${inside}</g></svg>`
  return node
}

export function lights(node: HTMLElement, parts: ArrayLike<Element>) {
  let lit: Element | null = null
  return (index: number | null) => {
    lit?.classList.remove('is-lit')
    lit = index === null ? null : (parts[index] ?? null)
    lit?.classList.add('is-lit')
    node.classList.toggle('has-lit', !!lit)
  }
}

export function follow(row: HTMLElement, drawing: Art, index: number) {
  if (!drawing.light) return row
  const on = () => drawing.light!(index)
  const off = () => drawing.light!(null)
  row.addEventListener('pointerenter', on)
  row.addEventListener('pointerleave', off)
  row.addEventListener('focusin', on)
  row.addEventListener('focusout', off)
  return row
}
