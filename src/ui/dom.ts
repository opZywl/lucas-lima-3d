export type Child = Node | string | null | undefined | false

type Props = Record<string, unknown>

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue
    if (key === 'class') node.className = String(value)
    else if (key === 'text') node.textContent = String(value)
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value as EventListener)
    else node.setAttribute(key, value === true ? '' : String(value))
  }
  for (const child of children) if (child || child === '') node.append(child)
  return node
}

export function drawing(markup: string, className = 'icon'): HTMLSpanElement {
  const node = h('span', { class: className, 'aria-hidden': 'true' })
  node.innerHTML = markup
  return node
}

export const external = { target: '_blank', rel: 'noopener noreferrer' }

export const setText = (node: Node, value: string) => {
  if (node.textContent !== value) node.textContent = value
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex="0"]'

export const focusables = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((node) => node.getClientRects().length > 0 && !node.closest('[inert]'))

export type Direction = 'up' | 'down' | 'left' | 'right'

export function neighbour(nodes: HTMLElement[], from: Element | null, direction: Direction): HTMLElement | null {
  const current = from && nodes.includes(from as HTMLElement) ? from.getBoundingClientRect() : null
  if (!current) return direction === 'up' || direction === 'left' ? (nodes.at(-1) ?? null) : (nodes[0] ?? null)
  const vertical = direction === 'up' || direction === 'down'
  const sign = direction === 'down' || direction === 'right' ? 1 : -1
  let best: HTMLElement | null = null
  let lowest = Infinity
  for (const node of nodes) {
    if (node === from) continue
    const box = node.getBoundingClientRect()
    const ahead = vertical ? (sign > 0 ? box.top - current.bottom : current.top - box.bottom) : sign > 0 ? box.left - current.right : current.left - box.right
    if (ahead < -4) continue
    const overlap = vertical ? Math.min(box.right, current.right) - Math.max(box.left, current.left) : Math.min(box.bottom, current.bottom) - Math.max(box.top, current.top)
    const aside = overlap > 0 ? 0 : -overlap
    const middle = vertical ? Math.abs(box.left - current.left) : Math.abs(box.top - current.top)
    const cost = Math.max(0, ahead) + aside * 3 + middle * 0.2
    if (cost < lowest) {
      lowest = cost
      best = node
    }
  }
  return best
}
