<div align="center">
<h3>My portfolio as an open 3D world you drive through in the browser.</h3>
<p>Four biomes, the sea around them and a small car with real physics. Modeled in Blender and built in the open.</p>

<a href="https://github.com/opZywl/lucas-lima-3d/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/opZywl/lucas-lima-3d/ci.yml?branch=main&style=flat-square&labelColor=110f10&color=fafafa&label=build" alt="Build"></a>
<a href="https://opzywl.github.io/lucas-lima-3d/"><img src="https://img.shields.io/badge/play-online-9333ea?style=flat-square&labelColor=110f10" alt="Play online"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-fafafa?style=flat-square&labelColor=110f10" alt="License: MIT"></a>

<a href="https://opzywl.github.io/lucas-lima-3d/"><img src="docs/assets/plaza.webp" width="100%" alt="The car in front of 3D letters that spell LUCAS LIMA, with people around it and a Ferris wheel behind"></a>

Play: <a href="https://opzywl.github.io/lucas-lima-3d/">opzywl.github.io/lucas-lima-3d</a><br>
Website: <a href="https://lucas-lima.xyz">lucas-lima.xyz</a><br>
Leia em <a href="README.pt-BR.md">português</a><br>
</div>

## The world
| Christmas | Beach | Highlands |
|:--:|:--:|:--:|
| <img src="docs/assets/christmas.webp" alt="A snowy village with a giant tree and a clock tower"> | <img src="docs/assets/beach.webp" alt="A sandy beach with a castle arch, umbrellas and rock towers in the sea"> | <img src="docs/assets/highlands.webp" alt="A long wooden house, a mill and carved stones on a green hill"> |
| Snow, a frozen lake to skid on and a village around the tree | Sun, ramps, a football pitch and plenty to knock over | A river, a forest and a trail that climbs through my career |

You start in the **LUCAS LIMA** plaza, with my name in 3D, the project gallery and my links. Roads lead to the other three, and the sea goes all the way around.

Press `M` for the map: choose a place and follow the route, or go straight there.

<img src="docs/assets/map.webp" width="100%" alt="The world map: a colourful island seen from above, with a route from the plaza to the sanctuary">

## The sea
| The sanctuary | The Hook Fleet | The clash |
|:--:|:--:|:--:|
| <img src="docs/assets/sanctuary.webp" alt="A stone giant half asleep in the fog with a crown of huge blades on its back"> | <img src="docs/assets/fleet.webp" alt="A dragon attacking a dark wooden ship with a red sail and a hook on it"> | <img src="docs/assets/clash.webp" alt="A green serpent with three necks fighting a six-legged creature made of black rock"> |
| A stone giant sleeps in the fog, with a whole valley inside | Hunters with nets and cages. Board their ships and free the cubs | Two sea monsters that fight now and then, south of the beach |

The dragons live here too. They fly around, run from the hunters and sink their ships. The black one throws lightning, folds into a star to show up somewhere else, and likes to play next to your car.

<img src="docs/assets/night-dragon.webp" width="100%" alt="A black dragon with starry wings sitting next to the car in the plaza">

## What to do there
- See every project in the gallery, with pictures and links, without leaving the world.
- Drive into the sea: the car turns into a boat. Ramps and hot-air balloons bring it back to land.
- Jump, boost and crash. The car gets dents, catches fire and explodes, then comes back whole.
- Look for the hidden bombs, and run.
- Wait for the surprises: a storm, a meteor shower, a sleigh, sheep crossing the road.
- Go after 104 achievements and earn hats and paint jobs for the car.

## Controls
| Key | What it does |
|:--|:--|
| `W` `A` `S` `D` or arrows | Drive |
| `Shift` | Boost |
| `Space` | Jump |
| `Ctrl` or `B` | Handbrake |
| `E` | Use what is in front of you |
| `M` | Map and fast travel |
| `C` | Change the camera |
| `P` | Photo mode |
| `H` | Horn |
| `R` | Get back on your wheels |

Phones and gamepads work too.

## Follow along
Every change lands on `main`, and GitHub Actions tests it, builds it and publishes it to the page above. Ideas and bugs are welcome in the [issues](https://github.com/opZywl/lucas-lima-3d/issues) and [discussions](https://github.com/opZywl/lucas-lima-3d/discussions).

## Running it
You need Node.js 22 or newer. On Windows, `abrir.cmd` does everything and opens the world in Chrome. On any system:
```
npm ci
npm run dev
```
[Contributing](docs/CONTRIBUTING.md) shows where things live and how to send a change.

## License
The code is under the [MIT license](LICENSE). The Zywl name and logo are not covered by it.
