import * as nodes from 'three/tsl'

const { Fn } = nodes as any

export const settled = (place: () => any): any => Fn(() => place().toVar())()
