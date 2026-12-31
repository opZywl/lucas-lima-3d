import type { Text } from '../types'
import { same } from '../ui/i18n'
import type { IconName } from '../ui/icons'
import { L } from '../ui/labels'
import type { Device } from './mapping'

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
  { id: 'hop', label: L.hop, keyboard: said('space', 'espaço'), gamepad: keys('Y'), touch: said('hop button', 'botão de pular') },
  { id: 'boost', label: L.boost, keyboard: keys('SHIFT'), gamepad: keys('B'), touch: drawn('boost') },
  { id: 'handbrake', label: L.handbrake, keyboard: keys('CTRL', 'B'), gamepad: keys('X'), touch: said('drift button', 'botão de derrapar') },
  { id: 'flips', label: L.flips, keyboard: keys('S', 'CTRL'), gamepad: keys('LT', 'X'), touch: said('small pedal, in the air', 'pedal pequeno, no ar') },
  { id: 'lowrider', label: L.lowrider, keyboard: [...keys('1', '2', '3', '4'), ...said('numpad', 'teclado numérico')], gamepad: keys('LB', 'RB'), touch: said('pull the hop button to a side', 'puxe o botão de pular para um lado') },
  { id: 'interact', label: L.interact, keyboard: keys('E', 'ENTER'), gamepad: keys('A'), touch: said('tap the prompt', 'toque no aviso') },
  { id: 'horn', label: L.horn, keyboard: keys('H'), gamepad: keys('L3'), touch: drawn('horn') },
  { id: 'respawn', label: L.respawn, keyboard: keys('R'), gamepad: keys('VIEW'), touch: said('in the menu', 'no menu') },
  { id: 'camera', label: L.switchCamera, keyboard: keys('C'), gamepad: keys('R3'), touch: drawn('camera') },
  { id: 'orbit', label: L.orbit, keyboard: said('drag', 'arrastar'), gamepad: said('right stick', 'analógico direito'), touch: said('drag', 'arrastar') },
  { id: 'zoom', label: same('Zoom'), keyboard: said('scroll', 'rolar'), gamepad: said('photo mode', 'modo foto'), touch: said('pinch', 'pinça') },
  { id: 'map', label: L.map, keyboard: keys('M'), gamepad: said('D-pad up', 'direcional para cima'), touch: drawn('map') },
  { id: 'menu', label: same('Menu'), keyboard: keys('ESC'), gamepad: keys('MENU'), touch: drawn('menu') },
  { id: 'photo', label: L.photo, keyboard: keys('P'), gamepad: said('D-pad down', 'direcional para baixo'), touch: said('in the menu', 'no menu') }
]

export interface Hint {
  keys: Glyph[]
  label: Text
}

export interface Tip {
  icon: IconName
  text: Text
  detail: Text
}

export type Written = Record<Exclude<Device, 'touch'>, Hint[]>

export interface Lesson extends Written {
  touch: Tip
}

export const hints: Written & { touch: Hint[] } = {
  keyboard: [
    { keys: keys('W', 'A', 'S', 'D'), label: L.hintDrive },
    { keys: said('space', 'espaço'), label: L.hintHop },
    { keys: keys('SHIFT'), label: L.hintBoost },
    { keys: keys('CTRL', 'B'), label: L.hintHandbrake },
    { keys: keys('M'), label: L.hintMap }
  ],
  gamepad: [
    { keys: keys('RT', 'LT'), label: L.hintDrive },
    { keys: keys('Y'), label: L.hintHop },
    { keys: keys('B'), label: L.hintBoost },
    { keys: keys('X'), label: L.hintHandbrake },
    { keys: keys('MENU'), label: L.hintMenu }
  ],
  touch: [
    { keys: said('left thumb', 'polegar esquerdo'), label: { en: 'steers', pt: 'vira' } },
    { keys: said('right thumb', 'polegar direito'), label: { en: 'drives, hops and drifts', pt: 'acelera, pula e derrapa' } }
  ]
}

export const tricks: Lesson = {
  keyboard: [
    { keys: keys('1', '2', '3', '4'), label: L.hintLowrider },
    { keys: [...said('space', 'espaço'), ...keys('S')], label: L.hintFlips },
    { keys: keys('C'), label: L.hintCamera },
    { keys: keys('H'), label: L.hintHorn }
  ],
  gamepad: [
    { keys: keys('LB', 'RB'), label: L.hintLowrider },
    { keys: keys('Y', 'LT'), label: L.hintFlips },
    { keys: keys('R3'), label: L.hintCamera },
    { keys: keys('L3'), label: L.hintHorn }
  ],
  touch: { icon: 'touch', text: { en: 'HOP BUTTON.', pt: 'BOTÃO DE PULAR.' }, detail: { en: 'pulled to a side, it raises the car', pt: 'puxado para um lado, levanta o carro' } }
}

export const sailing: Lesson = {
  keyboard: [
    { keys: keys('W', 'A', 'S', 'D'), label: L.hintSail },
    { keys: said('space', 'espaço'), label: L.hintHop },
    { keys: keys('CTRL', 'B'), label: L.hintSwing },
    { keys: drawn('flag'), label: L.hintShore }
  ],
  gamepad: [
    { keys: keys('RT', 'LT'), label: L.hintSail },
    { keys: keys('Y'), label: L.hintHop },
    { keys: keys('X'), label: L.hintSwing },
    { keys: drawn('flag'), label: L.hintShore }
  ],
  touch: { icon: 'flag', text: { en: 'AT SEA.', pt: 'NO MAR.' }, detail: L.hintShore }
}

export const stuckHint: Written = {
  keyboard: [{ keys: keys('R'), label: L.hintRespawn }],
  gamepad: [{ keys: keys('VIEW'), label: L.hintRespawn }]
}
