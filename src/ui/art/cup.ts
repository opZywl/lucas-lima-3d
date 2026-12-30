import { art, at, type Art } from './draw'

const BOWL = 'M98 88h80v44a40 40 0 0 1-80 0z'
const TOP = 88
const DEEP = 84

export function cup(share: number): Art {
  const level = at(DEEP * Math.max(0, Math.min(1, share)))
  return {
    node: art(
      'cup',
      `<clipPath id="art-bowl"><path d="${BOWL}"/></clipPath><path class="art-ear" d="M98 100H80v12a26 26 0 0 0 22 26M178 100h18v12a26 26 0 0 1-22 26"/><path class="art-stem" d="M138 172v24"/><path class="art-foot" d="M116 196h44l5 16h-54z"/><path class="art-bowl" d="${BOWL}"/><g clip-path="url(#art-bowl)"><rect class="art-fill" x="98" y="${at(TOP + DEEP - level)}" width="80" height="${level}"/></g><path class="art-rim" d="${BOWL}"/><path class="art-sign" d="M129 114h-3a4 4 0 0 0-4 4v5a4 4 0 0 1-4 4 4 4 0 0 1 4 4v5a4 4 0 0 0 4 4h3M147 114h3a4 4 0 0 1 4 4v5a4 4 0 0 0 4 4 4 4 0 0 0-4 4v5a4 4 0 0 1-4 4h-3"/><circle class="art-dot" cx="138" cy="127" r="4.5"/>`
    )
  }
}
