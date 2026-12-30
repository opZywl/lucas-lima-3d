import { ACTS, type Act } from '../acting/index.ts'
import { clamp, span, wrap } from './dice.ts'
import type { Scene } from './homes.ts'
import { facing, ring, turnTo } from './moving.ts'
import type { Mode, Person, Town } from './person.ts'
import { mount, ride, rim } from './rides.ts'

const SETTLE = 0.42
const STRETCH = 0.75
const NEAR = 0.36
const STRAY = 1.6
const SLIM = 0.05
const ROOM = 0.22
export const ELBOWS = 0.12
const FRONTS = [0, 1.2, -1.2, Math.PI, 0]
const HERE = new Set<Mode>(['off', 'spot', 'perch', 'play'])
const { talk, listen, laugh, sitTalk, sitListen, sit, sitGround } = ACTS

const heed = ({ solids }: Town, p: Person) => {
  if (p.home!.ride) return rim(p)
  const { x, y, z, yaw, seat, front } = p.home!
  p.goalX = x
  p.goalZ = z
  if (seat < 0) return
  for (const turn of FRONTS) {
    p.goalX = x - Math.sin(yaw + turn) * front
    p.goalZ = z - Math.cos(yaw + turn) * front
    if (solids.roomy(p.goalX, y, p.goalZ, ROOM)) return
  }
}

export const habit = (town: Town, p: Person, fade?: number) => {
  const { habits } = p.home!
  if (!habits.length) return
  const one = habits[p.step % habits.length]
  p.left = one.low + (one.high - one.low) * town.luck()
  p.actor.play(one.act, p.left, fade)
}

const homeward = (p: Person) => {
  p.mode = 'back'
  p.leg = -1
  p.stroll()
}

const strays = ({ finder }: Town, p: Person, x: number, z: number, far: number) => {
  const { actor, base } = p
  if (span(x - actor.x, z - actor.z) < far && finder.clear(actor.x, base, actor.z, x, z, SLIM)) return false
  p.goalX = x
  p.goalZ = z
  homeward(p)
  return true
}

export const resume = (town: Town, p: Person, close = NEAR) => {
  const { home, actor } = p
  p.script = p.trail = null
  p.rest = 0
  p.stuck = 0
  p.jammed = false
  actor.steps.moving = false
  if (!home) return void (p.mode = 'off')
  if (home.pose === 'swim') {
    p.mode = 'swim'
    p.wind = 0
    ring(p)
    return
  }
  if (home.pose === 'skate') {
    p.mode = 'skate'
    p.pause = 5 + town.luck() * 9
    ring(p)
    return
  }
  const { route } = home
  if (route) {
    const lead = home.lead?.person
    if (lead && lead.mode !== 'off' && span(lead.actor.x - actor.x, lead.actor.z - actor.z) < 12) {
      if (!strays(town, p, lead.actor.x, lead.actor.z, Infinity)) p.mode = 'follow'
      return
    }
    p.s = route.nearest(actor.x, actor.z)
    route.sample(p.s)
    if (strays(town, p, route.px, route.pz, STRAY)) return
    p.mode = 'walk'
    p.tries = 0
    p.pause = Math.max(p.pause, 8)
    p.stroll()
    return
  }
  heed(town, p)
  p.away = false
  if (span(p.goalX - actor.x, p.goalZ - actor.z) > close || town.clutter?.covers(p.goalX, p.base, p.goalZ, ELBOWS)) {
    homeward(p)
    return
  }
  p.tries = 0
  if (home.ride) return mount(town, p)
  if (home.seat >= 0 && !home.lost) {
    p.mode = 'perch'
    p.wind = -1
    actor.play(ACTS.look, 0, 0.2)
    return
  }
  settleDown(town, p)
}

const settleDown = (town: Town, p: Person) => {
  const { home } = p
  if (home!.lost) {
    p.mode = 'spot'
    p.left = 6 + town.luck() * 8
    p.actor.play(town.luck() < 0.5 ? ACTS.ponder : ACTS.look, p.left)
    return
  }
  if (!home!.scene?.game) {
    p.mode = 'spot'
    p.goalX = home!.x
    p.goalZ = home!.z
    habit(town, p)
    return
  }
  p.mode = 'play'
  p.away = p.aimed = false
  p.left = 0
  p.goalX = home!.x
  p.goalZ = home!.z
  p.actor.play(ACTS.ready)
}

export const perch = (town: Town, p: Person, dt: number) => {
  const { home, actor } = p
  p.speed = 0
  if (p.wind < 0) {
    if (turnTo(p, home!.yaw, dt, 60, 7) > 0.3) return
    p.wind = 0
    p.fromX = actor.x
    p.fromZ = actor.z
    p.far = Math.max(1, span(home!.x - actor.x, home!.z - actor.z) / STRETCH)
    actor.seat = home!.seat
    p.step++
    habit(town, p, 0.26)
  }
  p.wind = Math.min(1, p.wind + dt / (SETTLE * p.far))
  const e = p.wind * p.wind * (3 - 2 * p.wind)
  actor.x = p.fromX + (home!.x - p.fromX) * e
  actor.z = p.fromZ + (home!.z - p.fromZ) * e
  p.lift = 0.13 * p.far * Math.sin(p.wind * Math.PI)
  turnTo(p, home!.yaw, dt, 60, 7)
  if (p.wind < 1) return
  p.lift = 0
  p.goalX = home!.x
  p.goalZ = home!.z
  p.mode = 'spot'
}

const gone = (p: Person) => {
  const { scene, chatty, seat } = p.home!
  if (seat >= 0 || !chatty || !scene?.chatty || scene.speaker) return null
  for (const { person } of scene.homes) if (person && person !== p && !person.home!.lost && !HERE.has(person.mode)) return person
  return null
}

export const spot = (town: Town, p: Person, dt: number) => {
  const { home, actor } = p
  const k = Math.min(1, dt * 4)
  actor.x += (p.goalX - actor.x) * k
  actor.z += (p.goalZ - actor.z) * k
  p.speed = 0
  p.left -= dt
  if (p.left <= 0 && !(home!.scene?.chatty && home!.chatty && home!.scene.speaker)) {
    p.step++
    if (home!.lost) settleDown(town, p)
    else habit(town, p)
  }
  const friend = gone(p)
  if (!friend) return void turnTo(p, home!.yaw, dt, 9, 2.2)
  const { x, y, z } = friend.actor
  const way = facing(p, x, z)
  if (p.notice <= 0) p.lookAt(x, y + headOf(friend), z, 0.3)
  turnTo(p, Math.abs(p.spin) > 0.15 || Math.abs(wrap(way - actor.yaw)) > 0.7 ? way : actor.yaw, dt, 9, 2.2)
}

const present = (p: Person | null | undefined) => !!p && p.mode === 'spot' && !p.home!.lost

export const converse = (town: Town, scene: Scene, dt: number) => {
  let ready = 0
  for (const home of scene.homes) if (home.chatty && present(home.person)) ready++
  if (ready < 2) {
    scene.speaker = null
    return
  }
  scene.left -= dt
  scene.laugh -= dt
  if (scene.left <= 0 || !scene.speaker || !present(scene.speaker.person)) {
    if (scene.laugh < -1 && town.luck() < 0.2) scene.laugh = 1.8 + town.luck()
    let pick = Math.floor(town.luck() * (ready - (scene.speaker && present(scene.speaker.person) ? 1 : 0)))
    const last = scene.speaker
    for (const home of scene.homes) {
      if (home === last || !home.chatty || !present(home.person) || pick-- > 0) continue
      scene.speaker = home
      break
    }
    scene.left = 2.6 + town.luck() * 4.4
  }
  const speaker = scene.speaker!.person!
  for (const home of scene.homes) {
    const { person } = home
    if (!home.chatty || !present(person)) continue
    const lead = person === speaker
    const seated = home.seat >= 0
    const fun = scene.laugh > 0
    const act: Act = seated ? (lead ? sitTalk : sitListen) : fun ? laugh : lead ? talk : listen
    if (person!.actor.act !== act) person!.actor.play(act, 0, 0.34)
    person!.left = 3
    if (person!.notice > 0 || person!.peek > 0) continue
    let other = speaker
    if (lead) {
      let pick = Math.floor(scene.left / 1.7) % (ready - 1)
      for (const one of scene.homes) {
        if (one === home || !one.chatty || !present(one.person)) continue
        other = one.person!
        if (pick-- <= 0) break
      }
    }
    if (other !== person) person!.lookAt(other.actor.x, other.actor.y + headOf(other), other.actor.z, 0.3)
  }
}

export const headOf = (p: Person) => (p.seated ? p.home!.seat + 0.75 * p.actor.look.shape.tall : p.actor.act === sitGround || p.floored ? 0.85 * p.actor.look.shape.tall : 1.4 * p.actor.look.shape.tall)

export const begin = (town: Town, p: Person) => {
  const { home, actor } = p
  const { luck, solids } = town
  p.step = Math.floor(luck() * 5)
  p.spin = p.speed = p.rest = p.lift = p.stuck = p.ghost = p.detour = p.tries = 0
  p.dirX = p.dirZ = p.air = p.vy = p.wind = p.rolled = 0
  p.leg = p.idler = p.cueX = p.cueZ = 0
  p.best = Infinity
  p.script = p.cue = p.trail = null
  p.jammed = p.cueAimed = false
  p.fresh = true
  p.alarm = -1
  p.notice = p.peek = p.cueIn = p.dodge = p.wary = p.numb = p.stiff = p.hits = p.skips = 0
  p.fan = 1 + luck() * 14
  p.side = luck() < 0.5 ? -1 : 1
  actor.flip = actor.roll = 0
  if (home!.route) {
    const route = home!.route!
    const s = route.pendulum(home!.start + home!.dir * home!.cruise * town.time)
    route.sample(s)
    p.s = s
    p.dir = home!.dir
    if (!route.loop) {
      const lap = route.total * 2
      const at = (((home!.start + home!.dir * home!.cruise * town.time) % lap) + lap) % lap
      p.dir = at > route.total ? -home!.dir : home!.dir
    }
    p.lane = p.laneTo = 0.2 + luck() * 0.7
    p.laneIn = 4 + luck() * 10
    p.pause = 8 + luck() * 40
    const side = home!.lead ? p.lane + 0.62 : p.lane
    actor.x = route.px - route.dz * p.dir * side
    actor.z = route.pz + route.dx * p.dir * side
    actor.yaw = Math.atan2(-route.dx * p.dir, -route.dz * p.dir)
    p.base = solids.floor(actor.x, actor.z, route.py || town.ground.height(actor.x, actor.z) + 0.4)
    if (!solids.open(actor.x, p.base, actor.z)) {
      actor.x = route.px
      actor.z = route.pz
      p.lane = p.laneTo = 0
      p.base = solids.floor(actor.x, actor.z, route.py || town.ground.height(actor.x, actor.z) + 0.4)
    }
    p.speed = home!.cruise
    p.mode = 'walk'
    if (home!.lead) {
      p.dir = luck() < 0.5 ? 1 : -1
      p.mode = 'follow'
    }
    p.stroll()
  } else if (home!.pose === 'skate' || home!.pose === 'swim') {
    const a = home!.seed * 6.28
    actor.x = home!.x + Math.sin(a) * home!.radius
    actor.z = home!.z + Math.cos(a) * home!.radius
    p.dir = home!.dir = home!.seed * 7 % 1 < 0.5 ? 1 : -1
    actor.yaw = Math.atan2(-Math.cos(a) * p.dir, Math.sin(a) * p.dir)
    p.speed = home!.cruise
    p.base = town.ground.height(actor.x, actor.z)
    ring(p)
    p.mode = home!.pose
    p.pause = 3 + luck() * 12
    actor.play(home!.pose === 'skate' ? ACTS.skate : p.afloat ? ACTS.paddle : ACTS.swim)
  } else if (home!.ride) ride(town, p)
  else {
    heed(town, p)
    actor.x = home!.lost ? p.goalX : home!.x
    actor.z = home!.lost ? p.goalZ : home!.z
    actor.yaw = home!.yaw
    p.base = home!.y
    actor.seat = home!.seat >= 0 ? home!.seat : 0.46
    settleDown(town, p)
    p.left *= 0.2 + 0.8 * luck()
  }
  actor.y = p.base
  p.oldX = actor.x
  p.oldZ = actor.z
  actor.vx = actor.vz = 0
  actor.settle()
  actor.scale = clamp(p.born, 0, 1)
}
