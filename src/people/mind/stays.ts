import { ACTS, type Act } from '../acting/index.ts'
import { clamp, span } from './dice.ts'
import { chats, type Scene } from './homes.ts'
import { ring, turnTo } from './moving.ts'
import type { Person, Town } from './person.ts'

const FRONT = 0.5
const SETTLE = 0.42
const { talk, listen, laugh, sitTalk, sitListen, sit, sitGround } = ACTS

const heed = (p: Person) => {
  const { home } = p
  p.goalX = home!.x - (home!.seat >= 0 ? Math.sin(home!.yaw) * FRONT : 0)
  p.goalZ = home!.z - (home!.seat >= 0 ? Math.cos(home!.yaw) * FRONT : 0)
}

export const habit = (town: Town, p: Person, fade?: number) => {
  const { habits } = p.home!
  if (!habits.length) return
  const one = habits[p.step % habits.length]
  p.left = one.low + (one.high - one.low) * town.luck()
  p.actor.play(one.act, p.left, fade)
}

export const resume = (town: Town, p: Person) => {
  const { home, actor } = p
  p.script = null
  p.rest = 0
  p.stuck = 0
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
  if (home.route) {
    const lead = home.lead?.person
    if (lead && lead.mode !== 'off' && span(lead.actor.x - actor.x, lead.actor.z - actor.z) < 12) {
      p.mode = 'follow'
      return
    }
    p.mode = 'walk'
    p.s = home.route.nearest(actor.x, actor.z)
    p.pause = Math.max(p.pause, 8)
    p.stroll()
    return
  }
  heed(p)
  p.away = false
  if (span(p.goalX - actor.x, p.goalZ - actor.z) > 0.36) {
    p.mode = 'back'
    p.stroll()
    return
  }
  if (home.seat >= 0) {
    p.mode = 'perch'
    p.wind = -1
    actor.play(ACTS.look, 0, 0.2)
    return
  }
  settleDown(town, p)
}

const settleDown = (town: Town, p: Person) => {
  if (!p.home!.scene?.game) {
    p.mode = 'spot'
    habit(town, p)
    return
  }
  p.mode = 'play'
  p.away = p.aimed = false
  p.left = 0
  p.goalX = p.home!.x
  p.goalZ = p.home!.z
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
    actor.seat = home!.seat
    p.step++
    habit(town, p, 0.26)
  }
  p.wind = Math.min(1, p.wind + dt / SETTLE)
  const e = p.wind * p.wind * (3 - 2 * p.wind)
  actor.x = p.fromX + (home!.x - p.fromX) * e
  actor.z = p.fromZ + (home!.z - p.fromZ) * e
  p.lift = 0.13 * Math.sin(p.wind * Math.PI)
  turnTo(p, home!.yaw, dt, 60, 7)
  if (p.wind < 1) return
  p.lift = 0
  p.mode = 'spot'
}

export const spot = (town: Town, p: Person, dt: number) => {
  const { home, actor } = p
  const k = Math.min(1, dt * 4)
  actor.x += (home!.x - actor.x) * k
  actor.z += (home!.z - actor.z) * k
  p.speed = 0
  p.left -= dt
  if (p.left <= 0 && !(home!.scene?.chatty && chats(home!) && home!.scene.speaker)) {
    p.step++
    habit(town, p)
  }
  turnTo(p, home!.yaw, dt, 9, 2.2)
}

const present = (p: Person | null | undefined) => !!p && p.mode === 'spot'

export const converse = (town: Town, scene: Scene, dt: number) => {
  let ready = 0
  for (const home of scene.homes) if (chats(home) && present(home.person)) ready++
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
      if (home === last || !chats(home) || !present(home.person) || pick-- > 0) continue
      scene.speaker = home
      break
    }
    scene.left = 2.6 + town.luck() * 4.4
  }
  const speaker = scene.speaker!.person!
  for (const home of scene.homes) {
    const { person } = home
    if (!chats(home) || !present(person)) continue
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
        if (one === home || !chats(one) || !present(one.person)) continue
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
  p.spin = p.speed = p.rest = p.lift = p.stuck = p.ghost = p.detour = 0
  p.dirX = p.dirZ = p.air = p.vy = p.wind = 0
  p.script = p.cue = null
  p.fresh = true
  p.alarm = -1
  p.notice = p.peek = p.cueIn = p.dodge = p.hits = 0
  p.fan = 3 + luck() * 20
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
    p.base = solids.floor(actor.x, actor.z, town.ground.height(actor.x, actor.z) + 0.4)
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
    actor.play(home!.pose === 'skate' ? ACTS.skate : ACTS.swim)
  } else {
    actor.x = home!.x
    actor.z = home!.z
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
