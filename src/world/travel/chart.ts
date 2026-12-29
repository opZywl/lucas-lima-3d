import type { MapPoint } from '../../ui/chart'
import { wholeOf } from '../../ui/map/marks'
import { worldFromLayout } from '../../ui/ui'
import type { World } from '../world'
import { arrivalAt } from './arrivals'

const icons = (landmarks: MapPoint[]) => new Map(landmarks.map(({ request, icon }) => [request?.kind, icon]))

export const stopsOf = ({ game }: World): MapPoint[] => {
  const look = icons(game.landmarks)
  return game.guide.places.map(({ x, z, request, prompt }) => ({ id: prompt.id, x, z, icon: look.get(wholeOf(request)) ?? 'pin', label: prompt.label, line: prompt.hint, request }))
}

export const chartOf = (world: World) =>
  worldFromLayout(world.engine.layout, world.game.landmarks, { stops: stopsOf(world), height: (x, z) => world.engine.ground.height(x, z), arrival: arrivalAt })
