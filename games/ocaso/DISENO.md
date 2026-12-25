# Ocaso: diseño acordado (26-12-2026)

Supervivencia isométrica 3D en línea, 1-4 jugadores. Referentes: Valheim (estructura), Tribes of Midgard (vista, noches), Cult of the Lamb (solo su combate directo y frenético).

## Decidido con el usuario
- Ambientación: caída de Roma. Enemigos de mitología clásica. Aspecto estilizado con luz rica, modelado suave en Blender (nada de low poly).
- Mundo persistente generado por semilla; biomas de dificultad creciente, un jefe en cada uno.
- Sin clases. Cuentan el arma, las gemas engarzadas (efectos, tipo Path of Exile pero simple) y los talentos: nivel + árbol común de 25-30, reasignable.
- Supervivencia ligera: la comida sube vida y energía, no se muere de hambre.
- Al morir reapareces en la base y tu botín queda donde caíste.
- Base con piezas en cuadrícula. Algunas noches la atacan, con aviso; escala con jefes vencidos y jugadores. Las piezas se rompen y se reparan.
- El anfitrión guarda el mundo y los datos de todos, para reanudar otro día. Exportar e importar la partida.
- **Solo PC: teclado y ratón, o mando. Nada táctil ni para móvil.**
- Solo servicios gratuitos: se entra con código.

## Primera versión: un bioma (bosque mediterráneo con ruinas)
Gladius, lanza y arco. Gemas: fuego, hielo, rayo en cadena, robo de vida, golpe doble, onda expansiva. Lobos, sátiros, legionarios muertos, arpías; jefe Minotauro. Suelos, muros, puertas, tejados, antorchas, taller, cocina, cofres, camas, estacas. Unos 12 talentos.

## Fases
1. [x] Combate con formas simples y partida en línea (arena por oleadas, provisional)
2. [ ] Mundo, recursos, construcción y guardado
3. [ ] Noches, gemas, talentos y Minotauro
4. [ ] Modelos de Blender, luz, sonido y pulido

## Arquitectura
- `sim.ts`: reglas puras. El anfitrión ejecuta `step`; `stepPlayer` no toca nada fuera del jugador porque el invitado también lo ejecuta para predecirse.
- `net.ts`: sesiones de anfitrión e invitado sobre un `Link` abstracto. Los mensajes pueden llegar desordenados: todo lleva número y se puede repetir.
- `link.ts`: PeerJS, o BroadcastChannel con `?test&red=local` para las pruebas.
