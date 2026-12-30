import { art, type Art } from './draw'

export function wheel(): Art {
  const node = art(
    'wheel',
    '<g class="art-steer"><circle class="art-tyre" cx="138" cy="150" r="80"/><circle class="art-rim" cx="138" cy="150" r="66"/><path class="art-spoke" d="M112 150H70M164 150h42M138 176v44"/><path class="art-grip" d="M69 128a72 72 0 0 1 16-30M207 128a72 72 0 0 0-16-30"/><circle class="art-hub" cx="138" cy="150" r="29"/><path class="art-sign" d="M129 138h-1a5 5 0 0 0-5 5v3a4 4 0 0 1-4 4 4 4 0 0 1 4 4v3a5 5 0 0 0 5 5h1M147 138h1a5 5 0 0 1 5 5v3a4 4 0 0 0 4 4 4 4 0 0 0-4 4v3a5 5 0 0 1-5 5h-1"/><circle class="art-dot" cx="138" cy="150" r="4"/></g>'
  )
  return { node }
}
