import { h } from '../dom'
import type { Shell } from '../shell'
import { W } from '../words'

const PATIENCE = 4000

export function eraser(shell: Shell, after: () => void = () => {}) {
  const { t } = shell.locale
  const { achievements } = shell
  const steps = [W.erase, W.sure, W.really]
  let step = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const button = h('button', { type: 'button', class: 'button eraser', text: t(steps[0]), disabled: achievements.list.every((goal) => goal.value === 0) })
  const show = (next: number) => {
    step = next
    button.textContent = t(steps[step])
    button.classList.toggle('is-asking', step > 0)
  }
  button.addEventListener('click', () => {
    clearTimeout(timer)
    if (step < steps.length - 1) {
      show(step + 1)
      timer = setTimeout(() => show(0), PATIENCE)
      return
    }
    achievements.reset()
    show(0)
    button.textContent = t(W.erased)
    button.disabled = true
    after()
  })
  return button
}
