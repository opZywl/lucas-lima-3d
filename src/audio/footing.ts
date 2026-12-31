import type { CarState, Climate } from '../types.ts'
import { PAVED, SCRAPE, SQUEAL, SURFACE_FEEL } from './surfaces.ts'
import { bare } from './synth/feel.ts'
import { clamp } from './synth/parts.ts'

const FASTEST = 46
const BREEZE = 30

export type Ride = Pick<CarState, 'speed' | 'throttle' | 'submerged' | 'afloat' | 'wheels'>

export class Footing {
  feel = bare()
  speed = 0
  spin = 0
  squeal = 0
  scrape = 0
  wind = 0
  touching = 0

  read(car: Ride, climate: Climate, carried = false) {
    const { feel } = this
    const sailing = car.afloat === true
    const dry = sailing ? 1 : 1 - clamp(car.submerged)
    let hiss = 0
    let tone = 0
    let spray = 0
    let rumble = 0
    let hum = 0
    let grain = 0
    let density = 0
    let pitch = 0
    let plank = 0
    let gap = 0
    let body = 0
    let squeak = 0
    let slosh = 0
    let wash = 0
    let squeal = 0
    let scrape = 0
    let paved = 0
    let touching = 0
    for (let i = 0; i < car.wheels.length; i++) {
      const wheel = car.wheels[i]
      if (!wheel.contact && !sailing) continue
      const surface = sailing ? 'water' : wheel.surface
      const own = SURFACE_FEEL[surface]
      touching++
      hiss += own.hiss
      tone += own.tone * own.hiss
      spray += own.spray
      rumble += own.rumble
      hum += own.hum
      grain += own.grain
      density += own.density * own.grain
      pitch += own.pitch * own.grain
      plank += own.plank
      gap += own.gap * own.plank
      body += own.body * own.plank
      squeak += own.squeak
      slosh += own.slosh
      wash += own.wash
      paved += PAVED[surface]
      const hard = wheel.slip * SQUEAL[surface]
      const loose = wheel.slip * SCRAPE[surface]
      squeal = Math.max(squeal, hard) + hard * 0.12
      scrape = Math.max(scrape, loose) + loose * 0.12
    }
    if (hiss > 0) feel.tone = tone / hiss
    if (grain > 0) {
      feel.density = density / grain
      feel.pitch = pitch / grain
    }
    if (plank > 0) {
      feel.gap = gap / plank
      feel.body = body / plank
    }
    feel.hiss = (hiss / 4) * dry
    feel.spray = (spray / 4 + (paved / 4) * climate.wet * 0.8) * dry
    feel.rumble = (rumble / 4) * dry
    feel.hum = (hum / 4) * dry
    feel.grain = (grain / 4) * (1 + scrape * 0.5) * dry
    feel.plank = (plank / 4) * dry
    feel.squeak = (squeak / 4) * dry
    feel.slosh = slosh / 4 + car.submerged
    feel.wash = wash / 4
    this.speed = carried ? 0 : car.speed
    this.spin = clamp(scrape) * dry
    this.squeal = clamp(squeal) * clamp(car.speed / 3 + car.throttle) * dry
    this.scrape = clamp(scrape) * dry
    this.wind = clamp(car.speed / (carried ? BREEZE : FASTEST), 0, 1.2)
    this.touching = touching
  }
}
