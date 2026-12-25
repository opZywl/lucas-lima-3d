import type { Device } from '../input/mapping'
import type { Text } from '../types'
import type { IconName } from './icons'
import { same } from './i18n'
import { L } from './labels'

export type Glyph = { key: string } | { icon: IconName } | { text: Text }

const keys = (...names: string[]): Glyph[] => names.map((key) => ({ key }))
const drawn = (...names: IconName[]): Glyph[] => names.map((icon) => ({ icon }))
const said = (en: string, pt: string): Glyph[] => [{ text: { en, pt } }]

export interface Control {
  id: string
  label: Text
  keyboard: Glyph[]
  gamepad: Glyph[]
  touch: Glyph[]
}

export const controls: Control[] = [
  { id: 'throttle', label: L.throttle, keyboard: keys('W', '↑'), gamepad: keys('RT'), touch: said('large pedal', 'pedal grande') },
  { id: 'brake', label: L.brake, keyboard: keys('S', '↓'), gamepad: keys('LT'), touch: said('small pedal', 'pedal pequeno') },
  { id: 'steer', label: L.steer, keyboard: keys('A', 'D', '←', '→'), gamepad: said('left stick', 'analógico esquerdo'), touch: said('left thumb', 'polegar esquerdo') },
  { id: 'handbrake', label: L.handbrake, keyboard: keys('SPACE'), gamepad: keys('B'), touch: said('both pedals', 'os dois pedais') },
  { id: 'boost', label: L.boost, keyboard: keys('SHIFT'), gamepad: keys('RB'), touch: drawn('boost') },
  { id: 'interact', label: L.interact, keyboard: keys('E', 'ENTER'), gamepad: keys('A'), touch: said('tap the prompt', 'toque no aviso') },
  { id: 'horn', label: L.horn, keyboard: keys('H'), gamepad: keys('X'), touch: drawn('horn') },
  { id: 'camera', label: L.switchCamera, keyboard: keys('C'), gamepad: keys('Y'), touch: drawn('camera') },
  { id: 'orbit', label: L.orbit, keyboard: said('drag', 'arrastar'), gamepad: said('right stick', 'analógico direito'), touch: said('drag', 'arrastar') },
  { id: 'zoom', label: { en: 'Zoom', pt: 'Zoom' }, keyboard: said('scroll', 'rolar'), gamepad: said('photo mode', 'modo foto'), touch: said('pinch', 'pinça') },
  { id: 'map', label: L.map, keyboard: keys('M'), gamepad: keys('VIEW'), touch: drawn('map') },
  { id: 'menu', label: same('Menu'), keyboard: keys('ESC'), gamepad: keys('MENU'), touch: drawn('menu') },
  { id: 'photo', label: L.photo, keyboard: keys('P'), gamepad: keys('R3'), touch: said('in the menu', 'no menu') },
  { id: 'respawn', label: L.respawn, keyboard: keys('R'), gamepad: keys('LB'), touch: said('in the menu', 'no menu') }
]

export const glyphs = (id: string, device: Device) => controls.find((control) => control.id === id)![device]

export const photoHints: Record<Device, Text> = {
  keyboard: { en: 'drag to look, scroll to zoom', pt: 'arraste para olhar, role para aproximar' },
  gamepad: { en: 'right stick looks, triggers zoom', pt: 'analógico direito olha, gatilhos aproximam' },
  touch: { en: 'drag to look, pinch to zoom', pt: 'arraste para olhar, dois dedos aproximam' }
}

export const mapHints: Record<Device, Text> = {
  keyboard: { en: 'drag to move, scroll to zoom', pt: 'arraste para mover, role para aproximar' },
  gamepad: { en: 'D-pad chooses, A selects', pt: 'direcional escolhe, A confirma' },
  touch: { en: 'drag to move, pinch to zoom', pt: 'arraste para mover, dois dedos aproximam' }
}

interface Hint {
  keys: Glyph[]
  label: Text
}

export const hints: Record<Device, Hint[]> = {
  keyboard: [
    { keys: keys('W', 'A', 'S', 'D'), label: L.hintDrive },
    { keys: keys('SPACE'), label: L.hintHandbrake },
    { keys: keys('SHIFT'), label: L.hintBoost },
    { keys: keys('M'), label: L.hintMap },
    { keys: keys('ESC'), label: L.hintMenu }
  ],
  gamepad: [
    { keys: keys('RT', 'LT'), label: L.hintDrive },
    { keys: keys('B'), label: L.hintHandbrake },
    { keys: keys('RB'), label: L.hintBoost },
    { keys: keys('VIEW'), label: L.hintMap },
    { keys: keys('MENU'), label: L.hintMenu }
  ],
  touch: [
    { keys: said('left thumb', 'polegar esquerdo'), label: { en: 'steers', pt: 'vira' } },
    { keys: said('right thumb', 'polegar direito'), label: { en: 'drives', pt: 'acelera e freia' } },
    { keys: said('both pedals', 'os dois pedais'), label: L.hintHandbrake }
  ]
}
