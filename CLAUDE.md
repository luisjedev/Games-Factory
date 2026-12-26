# Games Factory

Monorepo de juegos de navegador. `template/` es el punto de partida, `games/` contiene cada juego y `docs/` lo aprendido.

```bash
pnpm new <juego>                                # crear
pnpm --filter <juego> dev                       # http://localhost:5188
pnpm --filter <juego> check                     # tipos y build
pnpm model games/<juego>/models/<pieza>.py      # Blender -> src/assets/<pieza>.glb
pnpm bot <juego> 60 KeyW KeyA,KeyD              # juega solo y deja artifacts/bot.png
pnpm site                                       # portada y juegos -> dist/, lo que publica Vercel
```

# Reglas

- **Para crear un juego o ampliarlo de forma notable, usa siempre la skill `crear-juego` antes de empezar**.
- **Sin tests automáticos** (ni unitarios ni de navegador): el juego cambia demasiado. Se compila, se prueba lo cambiado en el juego y se mira. No los vuelvas a crear.
- **Ve al grano, en tiempo y en tokens:** comprueba solo lo que has tocado, con pocas capturas y las necesarias juntas en una imagen. Mide el rendimiento solo si el cambio puede afectarlo. No repitas una comprobación que ya salió bien.
- Antes de modelar o montar una escena, lee `docs/errores.md`. Si cometes un error nuevo, añádelo allí; si un script puede detectarlo, mejor en el script.
- La documentación y las skills son para ti, no para que las lea una persona: escríbelas breves y accionables, y no pidas a quien usa el proyecto que las consulte.
- La web se publica en Vercel con cada push a `main`: portada en `/` y cada juego en `/<juego>/`. Un juego aparece cuando tiene `cover.jpg`; sin ella es un borrador. Los juegos con repo propio solo tienen tarjeta, en `enlaces/`: Ocaso vive en `~/Desktop/Files/ocaso` (`luisjedev/ocaso`) y no se toca desde aquí.
- Responde y documenta en español.
- Crea los juegos con `pnpm new <nombre>`, nunca copiando a mano.
- Stack por defecto: three.js con `WebGLRenderer`, interfaz en HTML sobre el canvas, sin React. Usa `WebGPURenderer` + TSL solo si el juego necesita compute shaders o sus efectos, y decídelo antes de escribir shaders.
- Física: propia si es arcade; `@dimforge/rapier3d-compat` si hacen falta cuerpos rígidos.
- Las reglas del juego van en módulos sin three.js ni DOM, con paso fijo y aleatoriedad con semilla.
- Antes de montar una escena o tocar cámara, sombras o transparencias, usa la skill `threejs-visual-bugs`. Para rendimiento, `threejs-performance`: primero medir, luego optimizar.
- Todo juego se maneja también con mando de Xbox, menús incluidos: si cambias los controles en `src/input.ts`, adapta el mando.
- Mantén vivos los hooks de `src/main.ts` (`?test`): con ellos se prepara cada escena para mirarla sin jugar hasta allí.
- Modelos 3D: sigue `docs/modelado.md`. Blender siempre en segundo plano con `pnpm model`, nunca abriendo la app.
- **Seres vivos (personajes, jefes, criaturas y todo lo que tenga muchas animaciones): genéralos con el MCP de Tripo** (skill `tripo-studio-mcp`; hay cuenta PRO y permiso para gastar sus créditos en esto, sin preguntar cada vez). También las armas y armaduras que lleva el protagonista. Lo demás (edificios, objetos, plantas) sigue en Blender. El proceso está en `docs/modelado.md`, sección «Tripo»: una criatura completa dentro del juego antes de generar el resto.
- Primero que sea divertido con geometría simple; después, los assets.
- No crees un paquete compartido hasta que dos juegos repitan el mismo código.
- Antes de dar un cambio por terminado: `pnpm --filter <juego> check` y una captura de lo cambiado, o `pnpm bot` si toca el manejo; que la consola no dé errores.
- **Al terminar un trabajo (feature cerrada, arreglo, ajuste), haz commit y push directo a `main` sin pedir permiso**, para que Vercel lo despliegue y se pueda probar desde cualquier sitio. Solo si compila y se ha visto funcionar, y nunca con `--force`; si algo falla o queda a medias, no lo subas y dilo.
- Pregunta antes de usar servicios de pago (Tripo ya está autorizado para seres vivos). Ninguna clave de API puede llegar al código del navegador.
- Cuando algo no obvio cueste tiempo, añádelo a `docs/aprendizajes.md`: qué pasaba, por qué y cómo se resuelve.
