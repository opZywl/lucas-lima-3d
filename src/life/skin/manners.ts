import type { Body } from './body.ts'
import { TAU, wave } from './curves.ts'
import type { Gait } from './gaits.ts'
import type { Manner, TailMood } from './quadruped.ts'

const walk = (part: Partial<Gait>): Gait => ({ name: 'walk', seconds: 1, speed: 0.5, duty: [0.66, 0.66], phase: [0, 0.25, 0.5, 0.75], lift: [0.05, 0.04], bounce: 0.4, rock: 0.35, sway: 0.016, roll: 0.05, flex: 0.02, nod: 1.6, crouch: 0.012, neck: 0, tail: 0, curl: [0.9, 0.5], heel: [0.5, 0.45], ...part })
const trot = (part: Partial<Gait>): Gait => ({ name: 'trot', seconds: 0.5, speed: 1.6, duty: [0.45, 0.45], phase: [0, 0.5, 0.5, 0], lift: [0.075, 0.065], bounce: 1, rock: 0.4, sway: 0.007, roll: 0.03, flex: 0.02, nod: 0.9, crouch: 0.012, neck: 0.04, tail: 0, curl: [1.1, 0.7], heel: [0.6, 0.6], ...part })
const run = (part: Partial<Gait>): Gait => ({ name: 'run', seconds: 0.42, speed: 4.4, duty: [0.28, 0.3], phase: [0, 0.5, 0.1, 0.62], lift: [0.12, 0.11], bounce: 1.5, rock: 0.9, sway: 0.004, roll: 0.02, flex: 0.2, nod: 0.6, crouch: 0.03, neck: 0.02, tail: 0, curl: [1.2, 0.9], heel: [0.7, 0.8], ...part })

type Pose = readonly [number, number, number]

const tail = (shapes: Record<TailMood, readonly [Pose, Pose, Pose]>, swing: Record<TailMood, number>, beats: Record<TailMood, number>) => (body: Body, phase: number, mood: TailMood) => {
  const shape = shapes[mood]
  for (let i = 0; i < 3; i++) {
    const lag = Math.sin((phase * beats[mood] - i * 0.14) * TAU) * swing[mood] * (0.6 + i * 0.35)
    const lift = Math.sin((phase * beats[mood] * 2 - i * 0.16) * TAU) * swing[mood] * 0.3
    body.turn(`tail${i + 1}`, shape[i][0] + lift, shape[i][1] + lag, shape[i][2])
  }
}

const stub = (rest: number) => (body: Body, phase: number, mood: TailMood) => body.turn('tail1', mood === 'fast' ? -rest : wave(phase, 3) * 0.05, wave(phase, mood === 'move' || mood === 'fast' ? 1 : 4) * 0.16)

export const MANNERS: Record<string, Manner> = {
  capybara: {
    gaits: [
      walk({ seconds: 1.05, speed: 0.46, lift: [0.042, 0.036], sway: 0.02, roll: 0.075, nod: 2 }),
      trot({ seconds: 0.5, speed: 1.35, lift: [0.06, 0.055], roll: 0.05 }),
      run({ seconds: 0.44, speed: 3.9, lift: [0.09, 0.085], bounce: 1.25, rock: 0.62 })
    ],
    flab: 2.6,
    heel: 0.058,
    graze: { neck: 1.5, chest: 0.24 },
    rest: { drop: 0.108, neck: 0.06, head: -0.02, front: 'under', forward: 0.1, back: 0.34, spread: 1.12 },
    sit: { pitch: 0.4, drop: 0.1, neck: -0.1, head: -0.12, back: 0.3, spread: 1.16 },
    swim: { neck: 0.24, head: -0.12 },
    acts: ['shake', 'yawn'],
    breath: 1
  },
  sheep: {
    gaits: [
      walk({ seconds: 1, speed: 0.6, lift: [0.075, 0.06], sway: 0.018, roll: 0.06, nod: 2.2, bounce: 0.5, crouch: 0.015 }),
      trot({ seconds: 0.48, speed: 1.9, lift: [0.1, 0.085], roll: 0.05, bounce: 1.15, neck: 0.1, nod: 1.1 }),
      run({ seconds: 0.5, speed: 4.6, duty: [0.25, 0.26], phase: [0, 0.4, 0.05, 0.48], lift: [0.16, 0.14], bounce: 1.35, rock: 1.05, flex: 0.12, neck: 0.12, nod: 0.5, curl: [1.4, 1] })
    ],
    flab: 1.8,
    graze: { neck: 1.5, chest: 0.24, stoop: 0.09, step: 0.16, longer: 0.95 },
    rest: { drop: 0.285, neck: 0.05, head: -0.02, front: 'under', back: 0.42, spread: 1.3, roll: 0.05 },
    acts: ['shake', 'stamp', 'leap'],
    tail: stub(0.3),
    breath: 1
  },
  goat: {
    gaits: [
      walk({ seconds: 0.92, speed: 0.74, lift: [0.11, 0.09], sway: 0.02, roll: 0.06, nod: 2.2, bounce: 0.6, crouch: 0.016, curl: [1.1, 0.6] }),
      trot({ seconds: 0.46, speed: 2.3, lift: [0.15, 0.12], roll: 0.05, bounce: 1.35, neck: 0.12, nod: 1, curl: [1.4, 0.8] }),
      run({ seconds: 0.46, speed: 5.6, duty: [0.24, 0.25], phase: [0, 0.42, 0.06, 0.5], lift: [0.2, 0.18], bounce: 1.5, rock: 1.15, flex: 0.16, neck: 0.1, nod: 0.5, curl: [1.5, 1.05] })
    ],
    flab: 2.2,
    graze: { neck: 1.8, chest: 0.24, stoop: 0.09, step: 0.18, longer: 0.8 },
    rest: { drop: 0.36, neck: 0.06, head: -0.02, front: 'under', back: 0.42, spread: 1.3, roll: 0.05 },
    acts: ['shake', 'stamp', 'bleat', 'butt', 'bound', 'freeze', 'kick'],
    tail: stub(0.35),
    breath: 1.1
  },
  reindeer: {
    gaits: [
      walk({ seconds: 1.2, speed: 0.95, lift: [0.15, 0.12], sway: 0.022, roll: 0.045, nod: 1.6, bounce: 0.42, crouch: 0.02, curl: [1.15, 0.6] }),
      trot({ seconds: 0.62, speed: 3, lift: [0.21, 0.17], roll: 0.03, bounce: 0.95, neck: 0.1, nod: 0.5, curl: [1.5, 0.9], crouch: 0.03 }),
      run({ seconds: 0.52, speed: 7, duty: [0.25, 0.27], lift: [0.26, 0.22], bounce: 1.1, rock: 0.8, flex: 0.13, neck: -0.08, nod: 0.35, curl: [1.6, 1.1], crouch: 0.05 })
    ],
    flab: 0.8,
    graze: { neck: 2.1, chest: 0.2, stoop: 0.08, step: 0.28, longer: 0.2, face: 0.34 },
    rest: { drop: 0.565, neck: 0.04, head: -0.03, front: 'under', back: 0.42, spread: 1.4, roll: 0.07 },
    acts: ['shake', 'stamp', 'dig'],
    tail: stub(0.6),
    breath: 0.8
  },
  dog: {
    gaits: [
      walk({ seconds: 0.72, speed: 0.92, lift: [0.075, 0.06], sway: 0.014, roll: 0.05, nod: 1.6, bounce: 0.5, crouch: 0.012 }),
      trot({ seconds: 0.44, speed: 2.2, lift: [0.1, 0.085], roll: 0.035, bounce: 1, neck: 0.06, nod: 0.8 }),
      run({ seconds: 0.4, speed: 6.4, duty: [0.24, 0.25], phase: [0, 0.46, 0.09, 0.56], lift: [0.15, 0.14], bounce: 1.3, rock: 1, flex: 0.34, neck: -0.12, nod: 0.5, crouch: 0.045, curl: [1.3, 1] })
    ],
    flab: 0.8,
    heel: 0.046,
    graze: { neck: 1.8, chest: 0.24, stoop: 0.05, step: 0.1, longer: 0.3, chew: 0 },
    rest: { drop: 0.318, neck: 0.1, head: -0.1, front: 'ahead', back: 0.36, spread: 1.35, pitch: 0.03 },
    sit: { pitch: 0.82, drop: 0.262, neck: -0.36, head: -0.34, back: 0.2, spread: 1.4 },
    acts: ['shake', 'bark', 'scratch', 'stretch'],
    tail: tail(
      { still: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], move: [[-0.05, 0, 0], [0, 0, 0], [0, 0, 0]], fast: [[0.5, 0, 0], [0.42, 0, 0], [0.2, 0, 0]], down: [[0.75, 0, 0], [0.1, 0, 0], [0, 0, 0]], flat: [[1.4, 0.25, 0], [0.1, 0.3, 0], [0, 0.2, 0]] },
      { still: 0.06, move: 0.12, fast: 0.16, down: 0.06, flat: 0.05 },
      { still: 2, move: 1, fast: 1, down: 2, flat: 1 }
    ),
    breath: 1.2
  },
  cat: {
    gaits: [
      walk({ seconds: 0.78, speed: 0.52, lift: [0.042, 0.034], sway: 0.008, roll: 0.06, nod: 1.4, bounce: 0.36, crouch: 0.014, neck: -0.24, narrow: 0.62 }),
      trot({ seconds: 0.36, speed: 1.35, lift: [0.055, 0.046], bounce: 0.8, roll: 0.03, neck: -0.14, crouch: 0.012, narrow: 0.6 }),
      run({ seconds: 0.34, speed: 4.6, duty: [0.22, 0.24], phase: [0, 0.48, 0.07, 0.56], lift: [0.08, 0.075], bounce: 1.25, rock: 1, flex: 0.42, neck: -0.16, nod: 0.6, crouch: 0.03 })
    ],
    flab: 1.4,
    heel: 0.026,
    rest: { drop: 0.137, neck: -0.05, head: 0.04, front: 'under', back: 0.24, spread: 1.4 },
    sit: { pitch: 0.95, drop: 0.128, neck: -0.42, head: -0.44, back: 0.12, spread: 1.35 },
    acts: ['groom', 'stretch', 'yawn', 'scratch', 'shake'],
    tail: tail(
      { still: [[0, 0, 0], [0, 0, 0], [0.1, 0, 0]], move: [[-0.1, 0, 0], [-0.1, 0, 0], [0.25, 0, 0]], fast: [[0.75, 0, 0], [0.35, 0, 0], [-0.2, 0, 0]], down: [[0.5, 0.5, 0], [0.15, 0.8, 0], [0.12, 0.95, 0]], flat: [[1.25, 0.5, 0], [0.2, 0.85, 0], [0.1, 0.95, 0]] },
      { still: 0.11, move: 0.14, fast: 0.16, down: 0.07, flat: 0.06 },
      { still: 1, move: 1, fast: 1, down: 1, flat: 1 }
    ),
    breath: 1
  },
  fox: {
    gaits: [
      walk({ seconds: 0.72, speed: 0.64, lift: [0.05, 0.042], sway: 0.008, roll: 0.045, nod: 1.4, bounce: 0.4, neck: -0.14, narrow: 0.6 }),
      trot({ seconds: 0.38, speed: 1.9, lift: [0.075, 0.062], bounce: 0.9, roll: 0.025, neck: -0.08, narrow: 0.5 }),
      run({ seconds: 0.36, speed: 5.8, duty: [0.22, 0.24], phase: [0, 0.47, 0.08, 0.56], lift: [0.11, 0.1], bounce: 1.25, rock: 1, flex: 0.38, neck: -0.12, nod: 0.5, crouch: 0.035 })
    ],
    flab: 0.8,
    heel: 0.028,
    graze: { neck: 1.7, chest: 0.24, stoop: 0.06, step: 0.1, longer: 0.3, chew: 0 },
    rest: { drop: 0.222, neck: 0, head: -0.04, front: 'ahead', back: 0.3, spread: 1.4 },
    sit: { pitch: 0.88, drop: 0.19, neck: -0.38, head: -0.38, back: 0.14, spread: 1.35 },
    acts: ['pounce', 'shake', 'stretch'],
    tail: tail(
      { still: [[0.12, 0, 0], [0.12, 0, 0], [-0.1, 0, 0]], move: [[-0.12, 0, 0], [-0.18, 0, 0], [-0.3, 0, 0]], fast: [[-0.3, 0, 0], [-0.3, 0, 0], [-0.42, 0, 0]], down: [[-0.92, 0.5, 0], [-0.2, 0.7, 0], [-0.22, 0.75, 0]], flat: [[0.02, 0.6, 0], [-0.22, 0.8, 0], [-0.3, 0.8, 0]] },
      { still: 0.05, move: 0.1, fast: 0.14, down: 0.04, flat: 0.03 },
      { still: 1, move: 1, fast: 1, down: 1, flat: 1 }
    ),
    breath: 1
  },
  hare: {
    gaits: [
      walk({ seconds: 0.62, speed: 0.6, duty: [0.5, 0.56], phase: [0, 0.5, 0, 0.56], lift: [0.03, 0.045], bounce: 0.7, rock: 0.2, sway: 0, roll: 0, flex: 0.26, nod: 1.8, crouch: 0.01, gather: 0.24 }),
      trot({ seconds: 0.4, speed: 2.2, duty: [0.34, 0.34], phase: [0, 0.5, 0.02, 0.58], lift: [0.05, 0.06], bounce: 1.1, rock: 0.34, sway: 0, roll: 0, flex: 0.38, nod: 1, crouch: 0.012, gather: 0.24 }),
      run({ seconds: 0.3, speed: 6.6, duty: [0.2, 0.2], phase: [0, 0.44, 0.05, 0.58], lift: [0.08, 0.09], bounce: 1.35, rock: 0.7, sway: 0, roll: 0.02, flex: 0.5, nod: 0.7, crouch: 0.02, gather: 0.24 })
    ],
    flab: 2,
    graze: { neck: 1.5, chest: 0.25, stoop: 0.1, longer: 0.55, face: 0.16 },
    rest: { drop: 0.062, neck: 0.02, head: -0.04, front: 'ahead', back: 0.5, spread: 1.06, toes: 0.2 },
    acts: ['alert', 'wash', 'shake'],
    tail: (body, phase, mood) => {
      body.turn('tail1', mood === 'fast' ? -0.4 : wave(phase, 3) * 0.05, wave(phase, 3) * 0.1)
      if (mood !== 'flat') return
      for (const [side, sign] of [['R', 1], ['L', -1]] as const) {
        body.turn(`ear${side}`, 1.05 + wave(phase, 2) * 0.02, 0, sign * 0.06)
        body.turn(`tip${side}`, 0.22)
      }
    },
    breath: 1.6,
    sit: { pitch: 0.12, drop: 0.045, neck: 0.02, head: -0.04, back: 0.5, spread: 1.05, toes: 0.2 },
    style: (body, phase, gait) => {
      const sweep = gait.name === 'run' ? -1.05 : gait.name === 'trot' ? -0.6 : -0.12
      const flap = Math.sin((phase - 0.18) * TAU) * (gait.name === 'run' ? 0.22 : 0.14)
      for (const [side, sign] of [['R', 1], ['L', -1]] as const) {
        body.turn(`ear${side}`, -sweep * 0.7 + flap, 0, sign * 0.05)
        body.turn(`tip${side}`, -sweep * 0.3 + flap * 0.8, 0, 0)
      }
    }
  }
}
