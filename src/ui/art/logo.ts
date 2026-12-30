import { art, type Art } from './draw'

const REACH = 15

export function logo(): Art {
  const node = art('logo', '<g class="art-look"><g class="art-eye"><circle class="art-dot" cx="138" cy="150" r="27"/><circle class="art-glint" cx="147" cy="141" r="6"/></g></g>')
  const look = node.querySelector<SVGGElement>('.art-look')!
  const watch = (event: PointerEvent) => {
    const box = node.getBoundingClientRect()
    const [x, y] = [event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2]
    const far = Math.hypot(x, y) || 1
    const pull = Math.min(1, far / 260) * REACH
    look.style.transform = `translate(${((x / far) * pull).toFixed(1)}px, ${((y / far) * pull).toFixed(1)}px)`
  }
  addEventListener('pointermove', watch, { passive: true })
  return { node, dispose: () => removeEventListener('pointermove', watch) }
}
