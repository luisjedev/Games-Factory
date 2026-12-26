# Errores ya cometidos

Lo que falló haciendo `arrecife` (25 de diciembre de 2026), para no repetirlo. Lee la lista antes de modelar o montar una escena; el detalle está debajo.

## Lista rápida

**Antes de dar por bueno un modelo**
- [ ] `pnpm model` no da ningún `AVISO` y se ha visto **dentro del juego**, por delante y por detrás.
- [ ] Ninguna pieza flota: aletas, ojos y patas nacen de la superficie del cuerpo.
- [ ] La expresión de la cara es la buena, de frente y de lado.
- [ ] Hay vértices suficientes donde cambia el color.
- [ ] Tiene copia simple para lejos si se repite mucho.

**Antes de dar por bueno el juego**
- [ ] `tsc` pasa antes de abrir el navegador.
- [ ] `pnpm bot` ha jugado un minuto y se ha mirado `artifacts/bot.png`.
- [ ] La luz se ha revisado de cerca, sobre la superficie más clara.
- [ ] El menú móvil explica los controles táctiles, no el teclado.
- [ ] Las capturas de `artifacts/` son de la última ejecución.

## Blender

### Caras invertidas: el error más caro
- **Qué pasó:** en el juego se veía la boca del pez a través de su nuca. En Blender todo parecía correcto.
- **Por qué:** `bmesh.ops.recalc_face_normals` orientó mal varias mallas; lo atribuimos a sus puntas y cierres degenerados. La vista previa no lo delataba porque dibujaba las dos caras; el material del juego, solo la delantera. La oclusión horneada también sale mal, porque lanza sus rayos según las normales.
- **Además:** el primer arreglo tenía el signo al revés e invirtió casi todo. Costó otra ronda de exportar los tres GLB.
- **Ahora:** `pnpm model` lo avisa y lo pinta en magenta. Solo juzga piezas cerradas; en láminas abiertas, mira la imagen.
- **Qué hacer:** orientar cada superficie al construirla, por el signo de su volumen, como `rejilla()` en `scripts/malla.py`. Probar el cambio con un solo modelo en el juego antes de reexportar el resto.

### Forma

| Qué pasó | Por qué | Qué hacer |
|---|---|---|
| Un agujero en la boca del pez loro | El perfil empezaba con altura y anchura mayores que cero | El primer punto del perfil se cierra: arriba = abajo y ancho 0 |
| Aletas pequeñas del tiburón flotando | Su base se puso a ojo, con coordenadas fijas | Calcular la base sobre la piel, con `sup(t, ang)`, y hundirla un poco |
| El pie del coral mesa asomaba por arriba | Era más alto que el disco que sostiene | Terminar los soportes por debajo de la superficie visible |
| Borde de las aletas en dientes de sierra | Demasiada ondulación para tan pocos vértices | Bajar la amplitud o añadir vértices |

### Expresión
- **Qué pasó:** los peces parecían aburridos o enfadados, y las mantas también.
- **Por qué:** el párpado tapaba demasiado ojo y caía hacia el morro.
- **Qué hacer:** párpado corto e inclinado hacia atrás, o sin párpado. Revisar la cara de frente, no solo de perfil.

### Color por vértice
- **Manchas y rayas a bloques** (cirujano, manta, brillo del ojo): el dibujo no puede ser más fino que la malla. Añadir anillos ahí o suavizar la transición.
- **Al recortar triángulos del protagonista se estropeó el brillo del ojo.** Los ojos llevan su propia resolución: no se recortan con el cuerpo.
- **Rocas con manchas chillonas:** ruido demasiado fino y colores muy saturados. Mejor manchas grandes y tonos apagados; el detalle fino lo pone el shader.

### Peso y revisión
- **Protagonista de 80.000 triángulos:** se quedó en 53.000 sin que se notara.
- **Copias para lejos:** un modificador Decimate en el mismo script conserva color y UV. Si el cambio salta demasiado cerca, se ven polígonos: pasó con las algas.
- **Con muchos objetos por GLB, la vista general los saca diminutos.** Usa `pnpm model <script> pieza,pieza`.

## Imagen en three.js

| Qué pasó | Por qué | Qué hacer |
|---|---|---|
| Arena quemada y todo lavado; costó tres rondas | Luces fuertes, arena muy clara y bloom que saltaba con cualquier zona iluminada | Ajustar primero la luz sin bloom; después, umbral por encima de 1 |
| Arena estirada en las paredes del cañón | La textura se proyectaba solo desde arriba | Proyección por los tres ejes en las pendientes |
| Relieve pixelado en bloques de 2x2 | `dFdx(valor)` es constante en cada bloque | Leer la textura en `p`, `p + dFdx(p)` y `p + dFdy(p)` y restar |
| Relieve facetado en los corales | La normal salía de `dFdx`, que es plana por triángulo | Pasar la normal suave desde el vértice |
| Motas blancas y negras en las siluetas | El MSAA extrapola los varyings: color negativo y reflejos enormes en HDR | `max(color, 0.0)` y un tope con `min` a la luz final |
| Superficie del agua borrosa de cerca y con rayas de lejos | Un solo tamaño de ola para todas las distancias | Rizado fino cerca y oleaje aplanado lejos |
| Burbujas gigantes delante del pez | El rastro pasa junto a la cámara | Desvanecer las partículas cercanas a la cámara |

## Juego

- **El pez se quedaba encajado entre corales.** Se amontonaban y el choque lo devolvía siempre al mismo sitio. Desviarlo al chocar no bastó: hubo que separar los corales macizos y dejar que se escurra si empuja medio segundo sin avanzar.
- **Un coral tapaba al jugador.** La cámara evitaba meterse en los obstáculos, pero no miraba si había algo en medio. Ahora se acerca.
- **En el límite del mapa el pez daba vueltas por el borde.** El giro de vuelta era casi nulo justo en el límite. Necesita un mínimo.
- **Se atravesaban los animales grandes** y los peces de un grupo nadaban encimados. Hay que pensar en cuerpos sólidos y separación desde el principio.
- **El mundo salió vacío:** 30 algas para todo un bosque. Contar elementos por especie nada más generar, sin esperar a verlo.
- **El menú móvil explicaba el teclado.**

- **Con el ataque mantenido no se podía cambiar de arma** (Ocaso): el ataque se atendía antes. Lo delató el bot, siempre con la misma arma en las capturas. Probar cada botón también con otro mantenido.

- **Botones que no respondían mientras cargaban los modelos** (Ocaso): el código espera a los GLB antes de conectar el menú. Dejarlos `disabled` en el HTML y activarlos **antes** de darles el foco: un botón desactivado no lo recibe y el mando se queda sin nada seleccionado.

- **La carga borraba lo que ya habías escrito** (Ocaso): el nombre y el código se rellenaban después de los modelos. Los campos visibles se rellenan antes de cualquier `await`. Salió al pesar más los modelos: fallaron las pruebas de red, que no tenían culpa.

## Aspecto de Ocaso

| Qué se veía | Por qué | Qué hacer |
|---|---|---|
| Teñido y viento aplicados justo donde no tocaba | glTF guarda la V del UV al revés que Blender | Leer `1.0 - uv.y` en el shader |
| Trama de puntos en el suelo | Ruido con `sin` en coordenadas grandes y octavas alineadas | `NOISE` de `material.ts` y girar cada octava |
| Silueta de «tapado» en los pies y tras la propia arma | Se comparaba con la profundidad exacta | Adelantar la profundidad de la silueta 0,7 m |
| Hojas negras por una cara | `DoubleSide` invierte la normal trasera | Usar en las dos la normal de la copa |
| Línea de puntos en el borde de una estela | `pow` de un valor interpolado algo negativo, con MSAA | `clamp` antes de `pow` |
| Losas como cojines idénticos | Un modelo repetido con color radial | Voronoi en una geometría y detalle por píxel |
| Interior negro de una copa al abrir un hueco para ver al jugador | Se comparaba la profundidad de cada punto: la copa alta de un árbol de detrás queda más cerca de la cámara | Comparar la base de cada instancia |
| Un fuego tapaba el arca en algunas ruinas | Se colocaba según el camino, no según la cámara | En vista fija, colocar lo importante en ejes de pantalla |

- **Las capturas sueltas no juzgan un golpe.** Sacar la secuencia con el hook `film` (congelar, avanzar N fotogramas, capturar) y verla en una hoja.

## Rendimiento

- **8 millones de triángulos con 100 llamadas** (Ocaso): un `InstancedMesh` por especie se dibuja entero aunque se vea una esquina. Repartir en parcelas de 14 m: 3,8 millones.

- **Tirón de 100 ms en plena pelea** (Ocaso): al parecer, shaders compilados al aparecer el primer enemigo; desapareció al compilarlos antes. Dibujar uno de cada al cargar y conservar ese material: al liberar el último, three.js borra el programa.

Medido en un M5 a 1512x860, sin límite de FPS, al empezar la partida.

- **Densidad de píxeles 2:** 13,7 ms por fotograma; con 1,5, 9,9 ms. Tope de 1,5 si hay MSAA.
- **La resolución automática bajaba por un tirón suelto** y no volvía a subir. Limitar cuánto pesa cada fotograma en la media.
- **Los corales menudos** dispararon los triángulos (8,4 millones en la vista inicial). No proyectan sombra y dejan de dibujarse antes que los grandes.
- **Una casa llena bajaba los FPS a la mitad** (Ocaso, publicado): cada tramo de estacas llevaba 16.752 triángulos y había seis luces puntuales fijas. Las piezas que se repiten pasan por `aligera()` (`scripts/malla.py`) al final de su script, y el rendimiento se mide con la finca grande (`setState('finca')`), no en el campo.

## Forma de trabajar

- **Atacar daba tirones y parecía el temblor de la cámara** (Ocaso): el avance del golpe se cortaba en seco (18 m/s a 0) y la cámara, con un `lerp`, lo copiaba. Los avances arrancan y frenan con curva, y la cámara sigue con un muelle crítico. Se mide con `pixel` de un punto fijo del suelo, fotograma a fotograma.
- **Las pruebas fallaban cada vez en un sitio, siempre al moverse o apuntar:** había un mando real encendido y Chrome también se lo da a Playwright. El bot y las herramientas anulan `navigator.getGamepads`.
- **Una pestaña olvidada borraba horas de juego** (Ocaso): al cerrarse guardaba sin mirar si había algo más nuevo, y el menú decía «Partida guardada» aunque fallase. Todo guardado compara antes la fecha de lo que hay y devuelve si pudo escribir.
- **La A del mando pulsaba un botón y cerraba el panel a la vez** (Ocaso): el menú y el juego leían el mismo botón en el mismo fotograma. Con un panel abierto, el juego no debe ver los botones del panel.
- **Abrir el navegador con errores de `tsc`.** El fallo ya estaba avisado, y se repitió en cada fotograma hasta llenar 143 kB de consola. Encadenar con `&&` y mostrar cada mensaje una sola vez.
- **Dos sesiones editando la misma carpeta** se pisan los archivos y los commits. Si hay otra trabajando, usa un `git worktree` propio y rebasa antes de subir.
- **`@types/three` 0.188 no acepta `defines` en el constructor** de `MeshStandardMaterial`. Asignarlo después: `material.defines!.X = ''`.
- **Mirar capturas viejas.** Si falla la compilación, `artifacts/` conserva las anteriores: encadena con `&&`.
- **Las capturas sueltas no enseñan atascos ni cámara tapada.** Los encontró un bot que nadó un minuto con el acelerador pulsado y giros al azar: es `pnpm bot`.
- **Servidor de desarrollo olvidado.** `pkill` por nombre no lo encontró. Localizarlo con `lsof -ti :5188` y comprobar de quién es antes de cerrarlo.

- **Interfaz diminuta en monitores reales.** Todas las capturas se hacían a 1280x720, y a 1080p o 1440p la letra en píxeles fijos quedaba ilegible. Mira la interfaz también a 1920x1080 y 2560x1440. En `ocaso`, `--ui` crece con la ventana y `zoom: var(--ui)` escala cada bloque; las medidas en `vh`/`vw` y las posiciones que pone el código se dividen entre `--ui`.
- **Personaje cabeza abajo al reaparecer** (Ocaso): la velocidad del dibujo salía de la posición anterior, así que un salto de 40 m contaba como una carrera a miles de m/s y la inclinación daba vueltas. Tras un salto, velocidad a cero, y tope siempre. Las capturas tras `place` lo enseñaban desde hacía horas: mira al personaje, no solo lo que estás probando.
- **Esquivar bien no servía** (Ocaso): el golpe enemigo seguía activo 0,24 s y la rueda protegía 0,28 s, así que solo valía una ventana de 0,04 s. Quien esquiva un golpe queda a salvo de ese golpe entero (`miss` en `Enemy`). Al medir la dificultad, prueba con jugadores de distinta pericia: si jugar mejor sale peor, el fallo es de las reglas.
- **Golpes básicos que nunca llegaban** (Ocaso): el enemigo se paraba a prepararlos y bastaba con andar. Se simula a quien solo esquiva y se mide cuánta vida pierde; se arregla avanzando durante la preparación, más rápido que andar y menos que correr.
- **La tecla de usar reparaba en vez de abrir** (Ocaso, publicado): «tiene nota al lado» servía de señal de «hay que reparar», y al poner nota a otra cosa («1 por recoger») cambió lo que hacía la tecla. No deduzcas la acción de un adorno del aviso, y prueba con la tecla de verdad cada aviso nuevo, no solo con la orden directa.
- **Un campo nuevo de la partida se perdía al cargar** (Ocaso): `readSave` copia los campos uno a uno. Cada campo nuevo de `LandState` va también allí: guarda, recarga y mira que siga.
- **El pico golpeaba de lado** (Ocaso): el filo iba a +Z en Blender, que en el juego es +Y, y la pose lo daba por +Z. Al cambiar una herramienta o su pose, mira el golpe por detrás y de lado: `node artifacts/cerca.mjs`.
- **La mano izquierda flotaba junto al asta** (Ocaso): el agarre se medía para los brazos del cuerpo anterior y con la muñeca, no con la palma. `applyPose` acerca la mano hasta donde llega el brazo; al cambiar de cuerpo, revisa todas las armas a dos manos.
- **La voltereta flotaba** (Ocaso): el cuerpo giraba sobre la cadera, a 0,7 m del suelo, con las piernas estiradas. Para rodar, recoge el cuerpo y gira sobre el centro de la bola (`BALL` en `actors.ts`), siempre a la misma altura. Se ve con `SIGUE=1 node artifacts/cerca.mjs`, que sigue al jugador.
- **Menús incómodos con mando** (Ocaso): la diagonal del stick daba dos pasos, el foco se guardaba por índice (al gastar algo saltaba a otra cosa) y pasaba por las pestañas. Usa un solo eje con histéresis (`stickWay`), recuerda la columna, conserva el foco por posición y contenido (`drawPanel`) y deja pestañas y cierre a LB, RB y B.
- **Menús que saltan de altura** (Ocaso): centrados en vertical, cambian de sitio con cada contenido. Ancla arriba y limita el alto.
- **Armas al revés y cuerpo mirando a un lado** (Ocaso, publicado): se usaron capturas de movimiento sin comprobar hacia dónde miran ni qué lado del arma va delante. Desde la cámara del juego no se veía; de lado y desde arriba, sí. Mira cada postura con `herramientas/estudio.mjs`, con todas las armas, quieto y corriendo.
- **La mano saltaba 80 cm al empezar un golpe** (Ocaso): el cuerpo se fundía entre posturas, pero la muñeca por IK y el arma no. Todo lo que se coloca aparte del esqueleto se funde también, avanzando desde el fotograma anterior en ejes del pecho. En fotos sueltas no se ve: `herramientas/tirones.mjs`.
- **La espada se abría hacia fuera al andar y el remate caía recto desde arriba** (Ocaso): `dir` con Z de 0,3 más el vaivén del pecho son 30° de lado; con una mano, Z casi 0. Un tajo sin `at` deja la muñeca donde la captura, con el brazo estirado sobre la cabeza: dale recorrido de muñeca y un plano en diagonal. Pasó también con la doble espada, que se quedó sin corregir: al tocar una postura, repasa las armas que comparten el mismo agarre.
- **Lanza y bastón gigantes** (Ocaso): el largo se mide contra el héroe (1,75 m): lanza 2,1, bastón 1,6.
- **`rig.limb` no actualiza la posición de la mano** hasta el siguiente `rig.turn('hand…')`. Calcula un solo destino y gira la mano después.
- **El hacha atravesaba el tronco** (Ocaso): se recolectaba pegado al árbol. Las reglas dan un paso atrás (`SWING_ROOM`).
- **El último hachazo no sonaba** (Ocaso): el evento `fell` lleva un ángulo en `x`, y el sonido lo usaba como posición, fuera de alcance. Si un evento reutiliza `x`/`z` para otra cosa, pasa el sitio a mano al sonido y a los efectos.
