# Contributing

Leia em [português](pt-BR/CONTRIBUTING.md).

## Report a bug or suggest an idea

Open an [issue](https://github.com/opZywl/lucas-lima-3d/issues) for bugs and a
[discussion](https://github.com/opZywl/lucas-lima-3d/discussions) for ideas and
questions.

For a bug, say which browser and graphics card you use, where in the world it
happened and what you expected to see. A screenshot helps a lot: press `P` in
the world, or choose Photo mode in the menu, and save the picture.

For security issues, follow the [security policy](../SECURITY.md) instead.

## Run it

You need Node.js 22.12 or newer.

On Windows, `abrir.cmd` installs what is missing, starts the server and opens
the world in Chrome. On any system:

```sh
npm ci
npm run dev
```

The world opens at `http://localhost:5199`.

## Where things live

| Folder | What is in it |
| --- | --- |
| `src/` | What runs in the browser, in TypeScript: engine, sky, water, physics, game, interface |
| `blender/` | The Python scripts that model the world in Blender |
| `tools/` | The scripts that raise the island, plant the forest, make the textures and pack everything |
| `shared/` | Data that both sides read: roads, regions, suns, materials and plants |
| `public/assets/` | What the browser downloads. The scripts write it, nobody edits it by hand |
| `tests/` | Automated tests for the physics, the game, the controls and the data |
| `dev/` | Tools that film the game, measure it and rebuild what depends on a region |

You only need Blender and Python to change a model, a texture or the terrain.
To work on the code, Node.js is enough: the generated files are in the
repository.

After rebuilding a region, rebuild its collision shapes too, so the car hits
what people see and nothing else. The second command drops cars all over the map
and lists anything that stops them without being drawn:

```sh
node --experimental-strip-types dev/fisica.solids.mjs praia --write
node --experimental-strip-types dev/fisica.blind.mjs
```

The ground is drawn a little lower under roads and floors, so grass never shows
through them. If you moved a road or a floor, refresh that list. The second
command shows any place where the ground still comes up through the asphalt:

```sh
node --experimental-strip-types tools/floors.mjs
node --experimental-strip-types dev/fisica.pierced.mjs
```

The map and the minimap are pictures taken inside the world. If something big
moved, appeared or vanished, take them again with `npm run dev` running. The same
command redoes the routes and the spots where fast travel leaves the car. It
needs Google Chrome and was made on Windows:

```sh
node --experimental-strip-types dev/mapa.mjs
```

## Send a change

1. Fork the repository and start from `main`.
2. Make the smallest focused change possible.
3. Run the checks.
4. Open a pull request that says what changes for the person driving. If it
   shows on the screen, attach a picture of before and after.

Commit messages follow `type: (scope) subject`. The types in use are `feat`,
`fix`, `perf`, `refactor`, `test`, `docs`, `chore` and `ci`.

## Checks

GitHub Actions runs the same commands on every pull request:

```sh
npm test
npm run build
```

`npm run build` also checks the types.

## Guidelines

- To change a model, a texture or a sound, change the script that makes it and
  run it again.
- Only send work you made yourself or work in the public domain.
- Do not send `.blend` files, renders or raw downloads.
- Text shown in the world needs English and Portuguese.
- Do not commit secrets or build output.
