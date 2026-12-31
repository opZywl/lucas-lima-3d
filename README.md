<div align="center">
<h3>My portfolio as an open 3D world you drive through in the browser.</h3>
<p>Five biomes, the sea around them and a small car with real physics. Modeled in Blender and built in the open.</p>

<a href="https://github.com/opZywl/lucas-lima-3d/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/opZywl/lucas-lima-3d/ci.yml?branch=main&style=flat-square&labelColor=110f10&color=fafafa&label=build" alt="Build"></a>
<a href="https://opzywl.github.io/lucas-lima-3d/"><img src="https://img.shields.io/badge/play-online-9333ea?style=flat-square&labelColor=110f10" alt="Play online"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-fafafa?style=flat-square&labelColor=110f10" alt="License: MIT"></a>

<a href="https://opzywl.github.io/lucas-lima-3d/"><img src="docs/assets/plaza.webp" width="100%" alt="A huge black dragon with open wings on top of the 3D letters that spell LUCAS LIMA, with the car and people in the plaza and a mountain shaped like a skull behind"></a>

Play: <a href="https://opzywl.github.io/lucas-lima-3d/">opzywl.github.io/lucas-lima-3d</a><br>
Website: <a href="https://lucas-lima.xyz">lucas-lima.xyz</a><br>
Leia em <a href="README.pt-BR.md">português</a><br>
</div>

## The world
| Christmas | Beach | Highlands |
|:--:|:--:|:--:|
| <img src="docs/assets/christmas.webp" alt="A snowy village with a giant tree and a clock tower"> | <img src="docs/assets/beach.webp" alt="A sandy beach with a castle arch, umbrellas and rock towers in the sea"> | <img src="docs/assets/highlands.webp" alt="A long wooden house, a mill and carved stones on a green hill"> |
| Snow, a frozen lake to skid on and a village around the tree | Sun, ramps, a football pitch and plenty to knock over | A river, a forest and a trail that climbs through my career |

You start in the **LUCAS LIMA** plaza, with my name in 3D, the project gallery and my links. Roads lead to the other four, and the sea goes all the way around.

Press `M` for the map: choose a place and follow the route, or go straight there.

<img src="docs/assets/map.webp" width="100%" alt="The world map: a colorful island seen from above, with a route from the plaza to the mountain shaped like a skull">

## MÍSTICO
The east side is always a full moon night. There is a castle over the lake, a street turned inside out, three good wizards and a night train that goes around everything.

<img src="docs/assets/mystic.webp" width="100%" alt="A castle with wizard hats for roofs under a huge moon, and a giant stag made of starry sky with planets in its antlers">

| The night train | The mirrors | The forest |
|:--:|:--:|:--:|
| <img src="docs/assets/mystic-train.webp" alt="A night train crossing a stone viaduct over the lake"> | <img src="docs/assets/mystic-mirrors.webp" alt="People in wizard clothes looking into tall mirrors that show them dressed for the snow and for the beach"> | <img src="docs/assets/mystic-forest.webp" alt="A huge dark wolf facing a sleepy three-headed dog in a purple forest"> |
| It runs over the lake and through the castle. The car can come too | See yourself dressed for another biome. Push the glass and you come out there | A three-headed dog, and the wolf that brings him home when he runs away |

The water belongs to **Aetherion**, a stag made of starry sky, 22 meters tall. Breu stays out of here.

## The sea
| The sanctuary | The Hook Fleet | The deep duel |
|:--:|:--:|:--:|
| <img src="docs/assets/sanctuary.webp" alt="A stone giant half asleep in the fog with a crown of huge blades on its back"> | <img src="docs/assets/fleet.webp" alt="A dragon attacking a dark wooden ship with a red sail and a hook on it"> | <img src="docs/assets/clash.webp" alt="A green serpent with three necks fighting a six-legged creature made of black rock"> |
| A stone giant sleeps in the fog, with a whole valley inside | Hunters with nets and cages. Board their ships and free the cubs | Two sea monsters that fight now and then, south of the beach |

## The dragon in the mountain
The dragons live here too. They fly around, run from the hunters and sink their ships.

The biggest one is **Breu**. He falls from the sky with a lightning bolt, lands on top of my name, blocks the road in front of the car and is gone in black smoke. Nobody knows where he will show up next.

<img src="docs/assets/night-dragon.webp" width="100%" alt="A huge black dragon with open wings blocking the road in front of the car">

| Skull Peak | The nest |
|:--:|:--:|
| <img src="docs/assets/skull-peak.webp" alt="A mountain shaped like a skull with horns of ice and lit eyes, in the middle of a snowy forest"> | <img src="docs/assets/nest.webp" alt="The black dragon awake, wings open over the nest, with the small car in front of him"> |
| If the eyes of the mountain are lit, he is home | He sleeps with one eye open. I would not honk |

His home is out in the snow. You can go up by balloon and drive in through the mouth. The villagers stay away, the hunters only watch from a distance, and the goats hope he is not hungry when he comes back. If you need to leave in a hurry, there is a 216-meter ice slide.

## What to do there
- See every project in the gallery, with pictures and links, without leaving the world.
- Drive into the sea: the car turns into a boat. Ramps and hot-air balloons bring it back to land.
- Jump, boost and crash. The car gets dents, catches fire and explodes, then comes back whole.
- Look for the hidden bombs, and run.
- Pick up a wand. `sudo jump` and `git clone` do exactly what they say.
- Fly on a carpet to the terrace of the castle.
- Wait for the surprises: a storm, shooting stars, a sleigh, lost sheep that need a lift home.
- Go after 120 achievements and earn hats and paint jobs for the car.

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
| `R` | Back to the road |

Phones and gamepads work too.

## Follow along
Every change lands on `main`, and GitHub Actions tests it, builds it and publishes it to the page above. Ideas and bugs are welcome in the [issues](https://github.com/opZywl/lucas-lima-3d/issues) and [discussions](https://github.com/opZywl/lucas-lima-3d/discussions).

## Running it
You need Node.js 22.12 or newer. On Windows, `abrir.cmd` does everything and opens the world in Chrome. On any system:
```
npm ci
npm run dev
```
[Contributing](docs/CONTRIBUTING.md) shows where things live and how to send a change.

## License
The code is under the [MIT license](LICENSE). The Zywl name and logo are not covered by it.
