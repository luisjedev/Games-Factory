# Ocaso: diseño acordado (26-12-2026)

Supervivencia isométrica 3D en línea, 1-4 jugadores. Referentes: Valheim (estructura), Tribes of Midgard (vista, noches), Cult of the Lamb (solo su combate directo y frenético).

## Decidido con el usuario
- Ambientación: caída de Roma. Enemigos de mitología clásica. Aspecto estilizado con luz rica, modelado suave en Blender (nada de low poly).
- Mundo persistente generado por semilla; biomas de dificultad creciente, un jefe en cada uno.
- Sin clases. Cuentan el arma, las gemas engarzadas (efectos, tipo Path of Exile pero simple) y los talentos: nivel + árbol común de 25-30, reasignable.
- Supervivencia ligera: la comida sube vida y energía, no se muere de hambre.
- Al morir no se revive solo: a los 3 s se habilita el botón «Revivir» (E o A), que te lleva a la base, y tu botín queda donde caíste.
- Base con piezas en cuadrícula. Algunas noches la atacan, con aviso; escala con jefes vencidos y jugadores. Las piezas se rompen y se reparan.
- El anfitrión guarda el mundo y los datos de todos, para reanudar otro día. Exportar e importar la partida.
- **Solo PC: teclado y ratón, o mando. Nada táctil ni para móvil.**
- Solo servicios gratuitos: se entra con código. Análisis pendiente para pasar a cuentas y mundos en la nube: `COOPERATIVO.md`.

## Primera versión: un bioma (bosque mediterráneo con ruinas)
Gladius, lanza y arco. Gemas: fuego, hielo, rayo en cadena, robo de vida, golpe doble, onda expansiva. Lobos, jabalíes que embisten y se aturden al chocar, sátiros, legionarios muertos, arpías; ciervos que huyen (carne y cuero); jefe Minotauro. Las arcas de las ruinas se rellenan cada 4 días. Suelos, muros, puertas, tejados, antorchas, taller, cocina, cofres, camas, estacas, huerto, estandarte, mesa, escorpión. Unos 12 talentos. Las armas muestran su nivel y el color de sus gemas. En grupo, quedarse junto a un caído lo levanta.

## Fases
1. [x] Combate con formas simples y partida en línea (arena por oleadas, provisional)
2. [x] Mundo, recursos, construcción y guardado (con sus modelos de Blender)
3. [ ] Noches, gemas, talentos y Minotauro
4. [ ] Modelos de Blender, luz, sonido y pulido

## Hecho en la fase 2
- Isla de 112 m de radio por semilla: plaza de partida, 7 ruinas con guardianes y un arca, bosque, playa. Los recursos vuelven a crecer.
- 10 piezas en celdas de 2 m, sin roturas todavía: las rompen las noches de la fase 3. Taller (armas y corazas hasta III), hoguera, cofre, cama.
- Varios mundos en `localStorage`, copia en archivo e importar. El invitado se reconoce por una clave secreta de su navegador.

## Cooperativo (decidido con el usuario, 26-12)
- Rarezas (`src/rareza.ts`): normal gris, poco común verde, raro azul, especial amarillo, legendario naranja. La de una pieza sube con su nivel; joyas un paso por delante; reliquias de jefe, fija. Todo objeto nuevo necesita la suya ahí (`LOOSE`).
- De raro en adelante, en grupo, dados: `World.rolls`, acción `['tirar', id, NEED | GREED | PASS]`, 60 s; quien no contesta pasa; necesidad gana a codicia, luego 1-100, y con empate se repite. Si todos pasan, al suelo. Jefes, arcas y asedios: optan todos los conectados; enemigos sueltos, quien esté a menos de 40 m. Todo botín del grupo sale por `spoil`, nunca por `drop`.
- Piezas y gemas por debajo de raro de arcas y jefes: una por jugador (`Drop.own`), y los demás ni las ven. Materiales: del primero que llega.
- Saco: `tag` dice de quién es (`Player.tag`, público y guardado; 0, de cualquiera: cofres rotos y partidas viejas). Solo lo abre su dueño; otro lo lleva en `Player.load` (`['saco', id]`, `['soltar', i]`) y lo suelta al caer o irse.
- Dormir: `act: 'cama'`; la noche pasa cuando están acostados todos los que siguen en pie (`rest`), cada uno en su cama.
- Se prueba con `artifacts/coop.mjs` (dos navegadores) y `artifacts/coop-solo.mjs`.

## Arquitectura
- `sim.ts`: reglas puras. El anfitrión ejecuta `step`; `stepPlayer` no toca nada fuera del jugador porque el invitado también lo ejecuta para predecirse. Lo que no es combate va por `act(w, p, acción, dry)`, que devuelve `null` o el motivo para no hacerlo.
- `land.ts`: isla (semilla + lista de cambios), claves de celda y choques. `items.ts`: objetos, piezas y recetas. `save.ts`: valida lo que se importa.
- `net.ts`: sesiones de anfitrión e invitado sobre un `Link` abstracto. Los mensajes pueden llegar desordenados: todo lleva número y se puede repetir.
- `link.ts`: PeerJS, o BroadcastChannel con `?test&red=local` para las pruebas.
- `terrain.ts`: parcelas de 16 m que se montan alrededor del jugador, mar y mapa. `base.ts`: lo construido; el tejado sale de la planta. `ui.ts`: interfaz. `scene.ts`: luz, fuegos (6 luces fijas para los más cercanos), cámara y calidad gráfica (`QUALITY`: baja, media por defecto y alta).
- Interfaz: papiro, bronce y rojo pompeyano (variables en `style.css`); `focus.ts` mueve el foco con flechas y mando. `artifacts/ui.mjs` la retrata entera.
- `veil` en `material.ts` abre un hueco en lo que tapa al jugador.

## Encargo de la noche del 26-12-2026 (en curso, por entregas; subir cada una comprobada)
El usuario duerme: no preguntar, decidir. Mirar el límite de sesión cada 5-10 min (`get_usage`) y no dejar nada a medias. Solo este bioma (MVP).
1. [x] Combate menos exagerado: especial de lanza más corto, un golpe por pulsación (combo de 3 = 3 pulsaciones), energía más lenta. Ritmo aporreando el botón: 1,7-2,2 golpes por segundo (dobles 2,7; espadón 1,4) y un especial cada 0,8-0,95 s. A 2,6-3,1 se sentía como una metralleta; a 1,5-1,9, lento.
2. [x] Tocones fuera al construir encima. Herramientas con ranura propia: hacha (árboles y plantas) y pico (piedra y hierro). Recolectar: acercarse, «Recolectar», mantener pulsado, se rompe, se recoge.
3. [x] Interfaz con el estilo del juego (sin fondo negro plano) y mejor navegación en bolsa, cofre y paneles.
   Hecho y subido hasta aquí. Diseño decidido para lo que sigue:
   - Noches (`src/noche.ts`, puro): día de 600 s (noche 440-580). `w.time` viaja en cada foto. Asedio desde la noche 2, ~55 % de las noches (por semilla), nunca más de 2 noches seguidas sin él, solo si hay base (≥6 piezas). Si rompen media base se retiran: nunca se pierde entera. Aviso al anochecer con dirección; 3 oleadas; premio en el centro de la base si se resiste; al amanecer los que queden se van.
   - Enemigos `raid`: van a la pieza más cercana, pegan a jugadores a <7 m, rompen lo que les cierra el paso. `Build.hp` (sin él, entera), cambio `['h', clave, hp]`, `PieceInfo.hp`. Las estacas pinchan. Un cofre roto suelta un saco. Reparar: E junto a la pieza dañada, cuesta parte del material principal.
   - Gemas: fuego, hielo, rayo, sangre, doble, onda. Una ranura por nivel de arma (I=1, II=2, III=3). `p.gems` (bolsa de gemas) y `p.set[arma]`. Pestaña «Gemas» en la bolsa. Salen de arcas y de enemigos.
   - Nivel: xp por matar, recolectar, arcas y asedios. los talentos, más abajo; reasignables gratis en la cama o pestaña «Talentos».
   - Arpía (vuela por encima de los muros, se lanza en picado) y Minotauro (jefe, en una arena propia o ruina de anillo 2; embestida, pisotón, hachazo; suelta gema segura y sube la dificultad de los asedios).
   Hechas: noches y asedios, gemas (`models/gemas.py`, `artifacts/gemas.mjs`, `artifacts/noche.mjs`).
   **Hecho, pedido del usuario (26-12):** panel de equipamiento con casco, collar, hombreras, pecho, guantes, pantalones, botas, abalorio y dos armas (principal y secundaria); se cambia solo entre esas dos. Armas del MVP, cada una un solo hueco: espada y escudo, doble espada, espadón a dos manos, lanza, arco y bastón de mago. Con el uso habitual en los juegos: p. ej. espada y escudo ataca con el básico y con el secundario se defiende y bloquea.
   Diseño del equipamiento (`src/equipo.ts`, puro):
   - Pieza = `Gear {k, n: nivel 1-3, g?: gemas}`. Jugador: `eq` (casco, collar, hombreras, pecho, guantes, pantalones, botas, abalorio, arma1, arma2), `pack` (sueltas, 24), `hand` (0/1). `p.w` sigue siendo el tipo de arma en la mano (índice de `WEAPONS`), `cmd.w` pasa a ser la mano pedida. Sustituye a `up`, `armor` y `set`; `save.ts` convierte las partidas viejas.
   - Armas: 0 espada y escudo (secundario: cubrirse manteniendo; al levantarlo justo a tiempo, aturde), 1 lanza, 2 arco, 3 dobles (torbellino), 4 espadón (lento, ancho; golpe al suelo), 5 bastón (orbes; orbe grande que estalla).
   - Armadura en 3 familias: lino (energía), cuero (daño), hierro (defensa). Joyas: 2 collares y 2 abalorios. Se hacen y se mejoran en el taller; las arcas y legionarios sueltan piezas.
   - Héroe partido en mallas por ranura, con el aspecto de la familia por uniforme. Pestaña «Equipo» con retrato, ranuras a los lados y lo suelto debajo.
4. [x] Fase 3: noches y asedios con aviso, piezas que se rompen y reparan; gemas; nivel y talentos (hechos: 8 niveles, 12 talentos en `src/talentos.ts`); arpías (vuelan sobre los muros; las para un techo) y Minotauro (vive en `land.lair`, la ruina más alejada; tres ataques, se aturde al chocar, se enfurece a media vida y al caer endurece los asedios).
5. [x] Fase 4: animaciones revisadas una a una con `artifacts/poses.mjs`; sonido en `src/sound.ts` (todo sintetizado: `play(nombre, x, z)` lo sitúa; `ambience()` lleva viento, mar, fuego, pájaros, grillos, lira y tambores con peligro).
6. [ ] Pulido general. Piezas nuevas: `sillar` (muro de piedra), `escorpion` (dispara solo; `quarry` decide a quién), `huerto` (`Build.at`, cambio `['g', clave, segundo]`), `estandarte` (+10 % de daño a 9 m).
   Capitanes (`promote` en `sim.ts`): dorados, ×2,4 de vida, ×1,35 de daño, no se aturden con golpes ligeros y siempre sueltan una gema. Uno por ruina (lejanas desde el día 4, cercanas desde el 6; antes si ha caído el Minotauro) y otro en la última oleada desde el día 5. Un golpe esquivado rodando queda esquivado entero (`miss`).
   Talentos (`src/talentos.ts`): dos árboles con experiencia propia, `xp` (Combate: matar, ruinas, asedios) y `oficio` (Supervivencia: recolectar, fabricar, cocinar, cosechar, ciervos). 12 niveles y 11 puntos cada uno; 3 ramas de 8: raíz, dos caminos de dos pasos y una especialización de tres excluyentes. Los de base (Ingeniero, Murallas, Púas, Abanderado) valen para todo el grupo si los tiene uno (`crew`). Las explicaciones van en `#tip`, nunca dentro del panel.
   Pesca: tercera herramienta (`ROD`), se hace a mano y se mejora en el taller. En la orilla, E lanza y, cuando pica (`Player.bite`, lo decide el anfitrión), E otra vez saca el pez antes de 0,9 s; si escapa, el sedal sigue en el agua. Moverse, atacar o recibir un golpe la recoge. Lo que se ve está en `src/pesca.ts`. Talentos `pescador` y `perlas`: Diana tiene tres caminos.
   Ruinas (`src/ruinas.ts`, solo datos): cuatro clases (cuartel, guarida, bacanal, nido), cada una con guardianes, refuerzos (solo las lejanas, `World.calls`), botín, familia de armadura y un modelo propio (`signum`, `osario`, `cratera`, `nido`). Las tres cercanas son siempre distintas; lejos hay siempre un nido y un cuartel. Lo que se añada a `Land.generate` va al final o conserva los `rand`: si no, cambia la isla de las partidas guardadas.
   Contenido horizontal que falta, por orden: altares con bendiciones a elegir, sucesos en el mundo (caravana, eclipse), recompensas únicas por clase de ruina.

## Encargo del 26-12 (tarde): tres mecánicas del usuario, una entrega cada una
Pedido textual: «Npc vendedor con un puesto de venta, que aparece aleatoriamente algún día en alguna parte de cada bioma y te ofrece intercambiar objetos. Cuevas instanciadas, con un montón de enemigos y un jefe final con un botín especial, en función del nivel de la cueva. Fabricación con tiempo: nuevo horno de fundición para minerales -> hacer lingotes, y la cocina en hoguera tendrá un tiempo de preparación (podrás dejar un stack de 20, cada comida tardará p. ej. 5 s la más normalita, se hará en bucle hasta que termine y el resultado se queda ahí hasta que el jugador lo recoja)».
1. [x] Fabricación con tiempo. `Build.job {k, n, at}`: tanda de una receta, cuántas y segundo en que empezó; lo hecho sale de `w.time` (`readyOf` en `items.ts`), sin nada que avanzar cada paso. Acciones `['cocer', clave, receta, cuántas]` (paga al ponerlas, hasta 20) y `['recoger', clave]`. Cambio `['j', clave, job]`. Las vetas dan `mineral`; el horno lo funde con madera en `hierro` (lingotes).
2. [x] Mercader: algunos días (por semilla y día), puesto lejos de la base, visible en el mapa al acercarse; trueques limitados que cambian cada visita.
3. [x] Cuevas: entradas fijas en la isla, interior aparte generado por semilla y nivel, salas con enemigos y jefe final; botín según el nivel.
   Diseño de cuevas (`src/cuevas.ts`, sin three.js): el interior es otra «isla» en el mismo mundo, muy lejos (x = 1000 + 600·i), y `Land.shore` devuelve ahí la distancia a la pared; así choques, predicción del invitado y red valen tal cual. Tres bocas en la isla (niveles 1, 2 y 3), colocadas al FINAL de `generate` con su propio azar. Salas en cadena: cada una suelta a sus enemigos al acercarse; la última, un jefe por cueva (Jabalí de Erimanto, Centurión, Celeno, que reaprovechan esqueletos). Al vencer sube un nivel y cierra unos días. Estado: `Land.caves[i] = {n: veces vencida, at: segundo en que reabre}`, cambio `['q', i, n, at]`. Quien guarda dentro reaparece en la boca. Dentro no se construye, ni se pesca, ni salen manadas. Dibujo: `src/gruta.ts`, suelo y paredes sacados de la misma distancia; las paredes del lado de la cámara son bajas.

## Seres vivos con Tripo (26-12)
Pedido: personajes, jefes y criaturas con Tripo, en el estilo del juego y sin millones de polígonos. Proceso en `docs/modelado.md`.
- [x] Lobo, jabalí, ciervo, sátiro, legionario, arpía, Minotauro y los tres jefes de cueva, cada uno con su modelo.
- [x] Mercader, con espera propia detrás del mostrador (`SELLING`).
- [x] Héroe: cuerpo base y seis piezas a la vista (casco, hombreras, pecho, guantes, pantalones, botas) por tres familias, que se mezclan entre sí. Collares y abalorios solo tienen icono. `bodyOf` elige las piezas y la piel que se ve.
- [x] Armas y herramientas del jugador (`arsenal.glb`); la caña, las flechas y las armas enemigas siguen en `armas.py`.
