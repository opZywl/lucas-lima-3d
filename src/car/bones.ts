export const CORNERS = ['fl', 'fr', 'rl', 'rr'] as const
export const WHIP = 5
export const FLAG = 4
export const BANNER = 4

const row = (name: string, count: number) => Array.from({ length: count }, (_, i) => `${name}_${i}`)

export const BONES = [
  'body', 'door_l', 'door_r', 'hood', 'roof', 'bumper', 'spare', 'tailpipe',
  ...row('whip', WHIP), ...row('flag', FLAG),
  ...CORNERS.map((corner) => `flap_${corner}`),
  'wiper_l', 'wiper_r',
  ...CORNERS.map((corner) => `wheel_${corner}`), ...CORNERS.map((corner) => `coil_${corner}`), 'axle_f', 'axle_r',
  'steering', 'charm', 'torso', 'head', 'eyes',
  'sleeve_l', 'sleeve_r', 'forearm_l', 'forearm_r', 'hand_l', 'hand_r',
  'mirror_l', 'mirror_r',
  ...row('load', 4), 'beat', ...row('banner', BANNER), 'horn_l', 'horn_r'
]

const INDEX = new Map(BONES.map((name, i) => [name, i]))

export const boneOf = (name: string) => {
  const index = INDEX.get(name)
  if (index === undefined) throw new Error(`osso do carro ausente: ${name}`)
  return index
}

export const LAMPS = ['none', 'head_l', 'head_r', 'bar', 'tail', 'stop', 'reverse', 'blink_l', 'blink_r', 'dial', 'twinkle', 'nose', 'flame'] as const
export type LampName = (typeof LAMPS)[number]
export const lampOf = (name: LampName) => LAMPS.indexOf(name)

export const ZONE = { shell: 0, wheel: 1, inside: 2, load: 3, cloth: 4 } as const
