import '../styles/map.css'
import { clamp } from '../../input/mapping'
import { BIOMES } from '../../types'
import { mapHints } from '../controls'
import { pennant } from '../chart'
import { drawing, h } from '../dom'
import { icon } from '../icons'
import { L, biomes, sections } from '../labels'
import { heading, type Shell, type View } from '../shell'
import { placeList, placeMarks } from './places'

const MAX_ZOOM = 5

export function map(shell: Shell): View {
  const { locale, chart, spot } = shell
  const { t } = locale
  const world = chart!.world
  const whole = world.size / world.land
  let moved = false
  const place = (x: number, z: number) => `left:${((x / world.size + 0.5) * 100).toFixed(2)}%;top:${((z / world.size + 0.5) * 100).toFixed(2)}%`

  const sheet = h('div', { class: 'map-sheet' }, chart!.canvas)
  for (const point of world.points ?? []) {
    const purple = point.request?.kind === 'project' || point.request?.kind === 'projects'
    const { request } = point
    sheet.append(
      h(
        'button',
        { type: 'button', class: `map-point${purple ? ' is-project' : ''}`, style: place(point.x, point.z), tabindex: '-1', 'aria-hidden': 'true', disabled: !request, onclick: () => request && !moved && shell.open(request) },
        h('i', null, drawing(icon(point.icon, { size: 12, stroke: 2.6 }))),
        h('span', { class: 'tip' }, h('b', { text: t(point.label) }))
      )
    )
  }
  const list = placeList(shell)
  sheet.append(...placeMarks(shell, place, (id) => !moved && list.reveal(id)))
  for (const exit of chart!.exits) {
    const flag = drawing(pennant(exit.color, 19), '')
    flag.style.cssText = `position:absolute;left:-3px;top:${exit.z / world.land < -0.46 ? -6 : -18}px;line-height:0`
    sheet.append(h('button', { type: 'button', class: 'map-point', style: place(exit.x, exit.z), tabindex: '-1', 'aria-hidden': 'true' }, flag, h('span', { class: 'tip', style: 'bottom:22px' }, h('b', { text: t(exit.label) }))))
  }
  for (const id of BIOMES) sheet.append(h('span', { class: 'map-name', 'aria-hidden': 'true', style: place(world.biomes[id].x, world.biomes[id].z), text: `${t(biomes[id].name)}.` }))
  sheet.append(h('i', { class: 'map-car', 'aria-hidden': 'true', style: `${place(spot.x, spot.z)};--turn:${(-spot.yaw).toFixed(3)}rad` }))

  const frame = h('div', { class: 'map-frame', role: 'img', 'aria-label': t(sections.map) }, sheet)
  let zoom = Math.max(Math.abs(spot.x), Math.abs(spot.z)) * 2 < world.land ? whole : 1
  let x = 0
  let y = 0
  const pointers = new Map<number, { x: number; y: number }>()

  const apply = () => {
    const side = sheet.offsetWidth
    const spareX = Math.max(0, (side * zoom - frame.clientWidth) / 2)
    const spareY = Math.max(0, (side * zoom - frame.clientHeight) / 2)
    x = clamp(x, -spareX, spareX)
    y = clamp(y, -spareY, spareY)
    sheet.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${zoom.toFixed(3)})`
    sheet.style.setProperty('--shrink', (1 / zoom).toFixed(3))
    frame.dataset.zoomed = String(zoom > whole * 1.6)
  }
  const zoomAt = (factor: number, clientX: number, clientY: number) => {
    const next = clamp(zoom * factor, 1, whole * MAX_ZOOM)
    const box = frame.getBoundingClientRect()
    const px = clientX - box.left - box.width / 2
    const py = clientY - box.top - box.height / 2
    x = px - ((px - x) * next) / zoom
    y = py - ((py - y) * next) / zoom
    zoom = next
    apply()
  }
  const zoomCenter = (factor: number) => {
    const box = frame.getBoundingClientRect()
    zoomAt(factor, box.left + box.width / 2, box.top + box.height / 2)
  }
  const find = () => {
    const side = sheet.offsetWidth
    zoom = Math.max(zoom, whole * 2.6)
    x = -(spot.x / world.size) * side * zoom
    y = -(spot.z / world.size) * side * zoom
    apply()
  }

  frame.addEventListener('wheel', (event) => {
    event.preventDefault()
    zoomAt(Math.exp(-clamp(event.deltaY, -200, 200) * 0.0022), event.clientX, event.clientY)
  }, { passive: false })
  frame.addEventListener('pointerdown', (event) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    moved = false
  })
  frame.addEventListener('pointermove', (event) => {
    const point = pointers.get(event.pointerId)
    if (!point) return
    const before = [...pointers.values()].map((item) => ({ ...item }))
    const dx = event.clientX - point.x
    const dy = event.clientY - point.y
    if (!moved && Math.hypot(dx, dy) < 4) return
    if (!moved) frame.setPointerCapture(event.pointerId)
    moved = true
    point.x = event.clientX
    point.y = event.clientY
    if (pointers.size === 1) {
      x += dx
      y += dy
      apply()
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      const was = Math.hypot(before[0].x - before[1].x, before[0].y - before[1].y)
      zoomAt(Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, was), (a.x + b.x) / 2, (a.y + b.y) / 2)
    }
  })
  for (const name of ['pointerup', 'pointercancel'] as const) frame.addEventListener(name, (event) => pointers.delete(event.pointerId))

  const tool = (name: 'plus' | 'minus' | 'locate', label: string, run: () => void) => h('button', { type: 'button', class: 'tile', 'aria-label': label, onclick: run }, drawing(icon(name, { size: 20 })))

  const node = h(
    'div',
    { class: 'map', 'data-scroll': true },
    h('div', { class: 'map-stage' }, frame, h('div', { class: 'map-tools' }, tool('plus', t(L.zoomIn), () => zoomCenter(1.5)), tool('minus', t(L.zoomOut), () => zoomCenter(1 / 1.5)), tool('locate', t(L.locate), find))),
    h('div', { class: 'map-side', 'data-scroll': true }, heading('map', locale), list.node, h('p', { class: 'mono map-hint', text: t(mapHints[shell.device]) }))
  )
  return { node, layout: 'map', mounted: apply }
}
