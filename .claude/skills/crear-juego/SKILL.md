---
name: crear-juego
description: Proceso obligatorio de este monorepo para crear un juego o ampliarlo de forma notable (mecánicas, modelos, escenarios, aspecto), desde la petición hasta la entrega, con la ronda de pulido final. Úsala al empezar cualquier trabajo así, antes de escribir código o modelar. No hace falta para arreglos pequeños.
---

# Crear o ampliar un juego

Quien pide el juego no lee documentación ni revisa código: juega. La calidad depende de este proceso. No se entrega lo primero que funciona, sino lo que está bien en aspecto, manejo y rendimiento.

## 1. Preparar

1. Lee `docs/errores.md` entero; si vas a modelar, también `docs/modelado.md`.
2. Juego nuevo: `pnpm new <nombre>`. Ampliación: ejecuta antes `check`, para saber de qué estado partes.
3. Decide tú lo que tenga una opción razonable. Pregunta solo lo que cambie el juego de verdad o cueste dinero.

## 2. Que sea jugable

Reglas con sus tests, controles (teclado, ratón, táctil y mando) y cámara, con formas simples. Ejecuta `pnpm bot` ya aquí: los atascos y la cámara tapada salen mucho más baratos antes de decorar.

## 3. Modelar sin malgastar ejecuciones

1. Haz **un solo modelo** de principio a fin y míralo dentro del juego. Valida orientación, escala, color y luz antes de hacer el resto.
2. Después, agrupa: escribe varios modelos y ejecuta una vez. Reúne todos los fallos que veas en la imagen y corrígelos juntos.
3. `pnpm model <script> pieza,pieza` fotografía de cerca solo esas piezas. Evita `todas` si hay más de diez: la imagen se reduce y no se aprecia nada.
4. Un `AVISO: ... caras del revés` se arregla antes de seguir. El magenta sin aviso es la trasera de una lámina: correcto solo si su material es `DoubleSide` en el juego.
5. Si falla, lee el error completo y consulta la tabla de API de `docs/modelado.md` antes de reintentar. No repitas la ejecución sin haber cambiado la causa.

## 4. Pulir

Obligatorio en un juego nuevo o una ampliación notable. En un arreglo pequeño basta con `check`.

Cada ronda:

1. `pnpm bot <juego> 60 <teclas mantenidas> <teclas al azar>` con las teclas de ese juego, y mira `artifacts/bot.png`.
2. Mira de cerca al protagonista, los elementos principales, cada zona y los menús, en escritorio y móvil.
3. Apunta todos los defectos de esta lista y arréglalos juntos, empezando por el que más se note:
   - **Aspecto:** luz quemada o plana, colores que chocan, zonas vacías, piezas que flotan o se atraviesan, repetición evidente, parpadeos, texto ilegible.
   - **Vida:** animación, reacción a lo que hace el jugador, partículas, ambiente.
   - **Manejo:** respuesta inmediata, sin atascos, cámara que nunca pierde al jugador, límites del mapa sin tirones.
   - **Rendimiento:** mediana de 16,7 ms y p99 por debajo de 20 ms en el bot. Si no llega, skill `threejs-performance`: medir y luego cambiar.
4. Repite. Haz al menos dos rondas y para cuando una entera no encuentre nada que un jugador notaría.

El bot va limitado a los hercios de la pantalla y en este equipo, que es rápido: 16,7 ms no indica cuánto margen queda. En escenas cargadas, mide también el coste por fotograma sin ese límite.

## 5. Entregar

1. `pnpm --filter <juego> check` en verde **después del último cambio**, y capturas de `artifacts/` revisadas.
2. Errores nuevos en `docs/errores.md`: qué pasó, por qué y qué hacer. Si un script puede detectarlo, mejor en el script que en el documento.
3. Para que salga en la portada: `games/<juego>/cover.jpg` (1280x720, una captura del juego sin interfaz), `<title>` y `<meta name="description">` en su `index.html`. Comprueba con `pnpm site`. Se publica al subir a `main`: hazlo al terminar, sin esperar a que te lo pidan.
4. Cierra los servidores que hayas abierto tú.
5. Respuesta breve: cómo se juega, qué hay y qué no se ha podido comprobar.
