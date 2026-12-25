<div align="center">

# 🎮 Games Factory

**Un taller para crear juegos 3D de navegador con ayuda de la IA.**<br>
De una idea a algo que se comparte con un enlace, sin instalar nada.

![three.js](https://img.shields.io/badge/three.js-r188-black?logo=threedotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Blender](https://img.shields.io/badge/Blender-5.2-e87d0d?logo=blender&logoColor=white)

<img src="docs/plantilla.gif" width="720" alt="La plantilla en marcha: una cápsula azul recoge esferas amarillas mientras la persiguen cubos rojos">

<sub>La plantilla: feíta a propósito, pero jugable y probada desde el primer minuto.</sub>

</div>

## De qué va

La IA ya hace juegos sorprendentes, pero suelen tropezar en lo mismo: modelos hechos con cubos, texturas que parpadean y partidas que nadie ha probado. Este monorepo reúne lo necesario para evitarlo y lo que vamos aprendiendo por el camino.

- 🕹️ **Cada juego es independiente** y nace de una plantilla que ya funciona, con teclado, ratón, pantalla táctil y mando de Xbox.
- 🤖 **La IA puede jugar.** Las reglas están separadas del dibujado, así que se simulan partidas enteras y se comprueban solas.
- 🧊 **Modelos hechos con código.** Un script describe la pieza y Blender la construye sin abrir ni una ventana.
- 🧠 **Memoria propia.** Lo que cuesta descubrir se apunta para no tropezar dos veces.

## Empezar

Necesitas Node 24, pnpm y Google Chrome. Blender, solo para modelar.

```bash
git clone https://github.com/luisjedev/Games-Factory.git
cd Games-Factory
pnpm install
pnpm --filter template dev     # http://localhost:5188
```

Y para crear tu juego:

```bash
pnpm new mi-juego
pnpm --filter mi-juego dev     # con --host lo abres también desde el móvil
```

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm new <juego>` | Crea `games/<juego>` a partir de la plantilla |
| `pnpm --filter <juego> dev` | Arranca el juego en local |
| `pnpm --filter <juego> build` | Genera en `dist/` una web estática que funciona en cualquier hosting |
| `pnpm --filter <juego> check` | Prueba las reglas, compila y juega una partida en Chrome, en escritorio y móvil simulado |
| `pnpm model games/<juego>/models/<pieza>.py` | Modela en Blender, exporta el GLB y saca cuatro vistas |
| `pnpm bot <juego> [segundos] [mantenidas] [al azar]` | Juega solo, mide los fotogramas y guarda capturas de la partida |
| `pnpm site` | Genera en `dist/` la web que publica Vercel: la portada y cada juego en su ruta |
| `pnpm check` | Comprueba la plantilla y todos los juegos |

## Cómo se hace un juego

```mermaid
flowchart LR
  A[💡 Idea] --> B[🧱 Jugable con<br>formas simples]
  B --> C{¿Divierte?}
  C -- No --> B
  C -- Sí --> D[🧊 Modelos<br>y ambiente]
  D --> E[🧪 Pruebas y<br>rendimiento]
  E --> F[🚀 Compartir]
```

## Qué hay dentro

```
games/             los juegos
template/          el punto de partida de cada juego
scripts/           crear, modelar, probar y publicar
docs/              lo aprendido
.claude/skills/    conocimiento técnico para Claude Code
CLAUDE.md          las reglas de la casa
```

Para leer: [aprendizajes](docs/aprendizajes.md), [errores ya cometidos](docs/errores.md), [modelado 3D con Blender](docs/modelado.md) y [herramientas y referencias](docs/herramientas.md).

## Skills

Pocas y técnicas: aportan datos, no dictan cómo debe ser un juego.

| Skill | Para qué |
|---|---|
| `engine-guide` | Trampas de three.js y de los juegos en HTML |
| `threejs-visual-bugs` | Parpadeos, sombras, transparencias y objetos que desaparecen |
| `threejs-performance` | Medir y optimizar |
| `threejs-qa-release` | Probar y publicar |

`threejs-visual-bugs` es propia. Las demás son adaptaciones de proyectos con licencia MIT, que se incluye en cada carpeta; su origen está en [herramientas](docs/herramientas.md).

## Licencia

[MIT](LICENSE). Las skills adaptadas conservan la de sus autores en su carpeta.
