import type { Device } from '../input/mapping'
import type { Text } from '../types'

export const photoHints: Record<Device, Text> = {
  keyboard: { en: 'drag to look, scroll to zoom', pt: 'arraste para olhar, role para aproximar' },
  gamepad: { en: 'right stick looks, triggers zoom', pt: 'analógico direito olha, gatilhos aproximam' },
  touch: { en: 'drag to look, pinch to zoom', pt: 'arraste para olhar, dois dedos aproximam' }
}
