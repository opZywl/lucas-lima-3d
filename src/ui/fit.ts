const FACE = '700 100px "Space Grotesk"'
const TRACKING = 0.03

let pen: CanvasRenderingContext2D | null = null

const ems = (line: string) => {
  pen ??= document.createElement('canvas').getContext('2d')!
  pen.font = `${FACE}, system-ui, sans-serif`
  return pen.measureText(line).width / 100 - line.length * TRACKING
}

export function fitted<T extends HTMLElement>(node: T, lines: string[]): T {
  const write = () => node.style.setProperty('--ems', Math.max(...lines.map(ems)).toFixed(3))
  write()
  if (!document.fonts.check(FACE)) void document.fonts.load(FACE).then(write, () => {})
  return node
}
