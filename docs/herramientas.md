# Herramientas y referencias

Revisado el 25 de diciembre de 2026.

## Skills incluidas

| Skill | Origen (licencia MIT) | Cambios |
|---|---|---|
| `engine-guide` | [htdt/godogen](https://github.com/htdt/godogen) `07eaa1d` | Solo las guías de three.js y HTML; quitadas Godot, Bevy y Babylon.js |
| `threejs-qa-release` | [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) `def2d5b` | Adaptada a `template/` y al Chrome instalado; sin referencias al resto del pack |
| `threejs-performance` | [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) `9dd1234` | Solo esta de las 18; quitadas las referencias a las demás |
| `threejs-visual-bugs` | Propia | Parpadeos, sombras, transparencias y recortes |

Añade otra solo si resuelve un problema que ya hayamos tenido.

## Para cuando hagan falta

- [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills): consulta de la API actual de three.js, incluidos WebGPU y TSL.
- [Rapier](https://rapier.rs/): física de cuerpos rígidos. Con Vite, usa el paquete `-compat`.
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh): raycasts y colisiones rápidas contra mallas grandes.
- [Personajes CC0 animados](https://github.com/mintdotgg/free-animated-3d-characters), [KayKit](https://kaylousberg.itch.io/kaykit-adventurers), [Quaternius](https://quaternius.com/) y [Poly Haven](https://polyhaven.com/): modelos gratis. Revisa la licencia de cada pack.
- [MCP for Blender](https://github.com/ahujasid/mcp-for-blender): controla un Blender abierto. No lo usamos; `pnpm model` trabaja sin ventana.
- Meshy y Tripo: generación de modelos 3D, de pago. Revisa precio y licencia antes de usarlos.

## Alternativas a three.js

- [Babylon.js](https://www.babylonjs.com/): motor 3D más completo, con física e interfaz incluidas.
- [Phaser](https://phaser.io/): juegos 2D.

## Juegos hechos con Opus 5.6

- [Catálogo con 52 juegos](https://github.com/JackChen-me/awesome-claude-opus-5.6-games), 13 de ellos con su prompt.
- [Ruhrside](https://ruhrside.com/), [Slopwater](https://games.tslop.org/slopwater-opus/), [Standing Rain](https://rezait00.github.io/agent-demos/prompts/standing-rain/generations/opus-5.6-claude-code-team/standing-rain.html).

## Qué se usa

- [Vibe Jam 2026](https://gamesbuiltwithai.com/blog/how-to-make-a-game-with-ai), 945 juegos: three.js 65 %, Canvas 11 %, Phaser 6 %. La jam recomendaba three.js.
- En los 16 juegos del catálogo en los que se pudo identificar el renderer de three.js: 13 WebGL, 3 WebGPU.
