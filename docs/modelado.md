# Modelado 3D con Blender

Cada modelo es un script de Python en `games/<juego>/models/`. Blender lo ejecuta en segundo plano, sin ventana.

```bash
pnpm model games/mi-juego/models/coche.py
```

Genera `src/assets/coche.glb` (el modelo que carga el juego) y `artifacts/coche.png` (cuatro vistas para revisarlo), e indica triángulos, peso y medidas. Avisa si una pieza cerrada tiene las caras del revés; en la vista previa, toda cara trasera sale en magenta.

Para ver piezas de cerca, de frente y por detrás: `pnpm model <script> rueda,puerta` (o `todas`), en `artifacts/coche-piezas.png`.

## Proceso

1. **Referencia.** Imagen o descripción, estilo, paleta y tamaño en metros. Se acuerda antes de modelar.
2. **Silueta.** Formas grandes y proporciones; se revisa la vista previa antes de seguir.
3. **Detalle.** Biseles, piezas, materiales y texturas.
4. **Revisión.** Claude mira las cuatro vistas, corrige el script y repite.
5. **En el juego.** Se comprueba con su cámara y su luz: es la prueba que cuenta.

## Convenciones

- El script empieza con la escena vacía y solo modela; de exportar se encarga `pnpm model`.
- Metros, Z arriba y el frente hacia +X. En three.js, Z pasa a ser Y.
- Lo que se mueva por separado (ruedas, puertas) es un objeto con nombre y su origen en el eje de giro.
- Los materiales van en Principled BSDF. Los nodos procedurales no se exportan a GLB: hay que convertirlos en textura (bake).
- Los cambios se hacen en el script. El GLB se sobrescribe en cada ejecución, así que un retoque manual sobre él se pierde.
- Se guardan en git el script y el GLB.

Si Blender está en otra ruta: `BLENDER=/ruta/a/blender pnpm model ...`

## Tripo: seres vivos

Tripo pone malla y textura; el esqueleto es nuestro, y las animaciones de las criaturas también (sus animaciones de cuadrúpedo son solo «andar», y los golpes van al compás de las reglas). Unos 50 créditos por criatura.

1. **Generar** con `tripo_text_to_model`: `hd`, `v3.5-20261108`, `face_limit` 18000-24000, `texture_quality: standard`, `pbr` y `delight`. Una clave de idempotencia por criatura y versión. En el texto: anatomía y número exacto de patas, «Stylized hand-painted fantasy game creature, painterly texture, clean silhouette», postura neutra (T en los de dos patas; patas rectas y separadas en los de cuatro) y sin armas, peana ni suelo. Nada personal ni del proyecto.
2. **Mirar las cuatro vistas antes de atar.** Si la anatomía falla, repetir: «monstruoso», «hombreras» o «capa de pelo» convierten a un animal en gorila o le añaden patas; van en `negative_prompt` junto a `arms, hands, extra limbs, bipedal`.
3. **Exportar** a GLB con `texture_size: 1024`. Llega con Meshopt, que Blender no lee: `pnpm dlx @gltf-transform/cli` para quitarlo, y se guarda en `models/tripo/<nombre>.glb`.
4. **Atar** en `models/<nombre>.py` con `criatura()` y `cuadrupedo()` o `bipedo()` de `scripts/criatura.py`. Las articulaciones se leen de vistas ortográficas con cuadrícula. Cabeza, casco y cuernos, en `rigidos`. Si vino girada, `giro` y `retoca`.
5. **En el juego:** `node artifacts/bichos.mjs <nombre>` (Ocaso) saca la secuencia de acercarse, avisar, golpear y descansar. Las posturas se miden desde los hombros y tobillos de cada cuerpo (`rig.ts`), así que valen para otras proporciones.

- Las armas de los enemigos son de Blender y necesitan su propio material de color por vértice: con el del cuerpo leen su textura y salen de un color liso.
- Lo más oscuro o saturado de Tripo se corrige con un tinte en el juego, sin volver a generar.
- Una criatura completa dentro del juego antes de pedir las demás.

### Personaje con equipo a la vista (Ocaso: `models/heroe.py`, `models/arsenal.py`)

- **Pide cuerpos enteros vestidos, no piezas sueltas**: el mismo hombre en postura T con cada juego. Las hombreras y guantes sueltos salen como cascos o camisas; los cascos y las armas sí salen bien solos.
- El script lleva todos los cuerpos a un mismo esqueleto, los corta por planos y por el color de la piel, y cada pieza **sustituye** a la de su ranura. Nunca una encima de otra. Los pesos de todas se copian del cuerpo base en el punto más cercano: así las capas se mueven igual.
- En las uniones, prolonga la piel por dentro de la prenda (`faldon`), engorda un poco la manga y afina el brazo. El talle se iguala para mezclar familias.
- `scripts/atlas.py` reúne todas las texturas en una y deja en el rojo del mapa de metal una máscara para teñir (color del jugador, nivel del arma).
- Armas: di «punta arriba, mango abajo» y aun así mira cómo vienen. El mango puede no ir por el centro y las cruces salen enormes (`FINO`).
- Blender +Z es +Y en el juego: el filo del modelo mira hacia `Ru` de la pose.
- **Personaje humano: animaciones de Tripo, no poses a mano.** Las poses por código se ven ortopédicas por mucho que se afinen. `tripo_text_to_motion` da movimiento humano; `tripo_retarget_model` lo pasa a un modelo con esqueleto y se exporta en GLB. En Ocaso, `models/movimientos.mjs` lo hornea en un `.bin` de 150 kB (giros respecto al reposo): `node models/movimientos.mjs` tras cambiar `CLIPS`, y `… ver <clip> <t0> <t1>` da la trayectoria de las manos para elegir el corte y el instante del golpe. `src/clips.ts` lo reproduce.
  - **Las capturas no miran al frente:** suelen venir giradas 30-50°. `node models/movimientos.mjs hoja <clips>` las dibuja desde arriba; se corrige con el giro de `CLIPS`, y `face()` lleva la cabeza al objetivo.
  - **El arma no la lleva la muñeca de la captura** (sale torcida o al revés): cuerpo de Tripo, y hoja y muñeca como datos en `src/golpes.ts` (plano del corte, filo por delante, ángulo en cada momento). Míralo con `herramientas/estudio.mjs`: al frente y cortando con el filo.
  - Antes de dar por buena una animación: `node herramientas/estudio.mjs ataca-espada` (cuatro vistas y desvíos en grados) y `node herramientas/tirones.mjs` (saltos entre fotogramas; más de unos 45 cm o 65° por fotograma se nota).
  - El esqueleto necesita columna, cuello, clavículas y puntera; con un solo hueso de torso el movimiento se pierde.
  - El golpe se estira en el tiempo para que dé cuando dicen las reglas, y los pasos avanzan según los metros recorridos: así los pies no patinan.
  - Lo que se lleva en la mano no viene en el movimiento: cada arma declara cómo se agarra (`CARRY` y `STRIKE` en `actors.ts`).

## Si un script falla

Comprobado en Blender 5.2.1. Son datos de la API, no normas de diseño.

Mucho código de ejemplo es de Blender 3 o 4 y ya no funciona:

| Antes | Ahora |
|---|---|
| Motor `BLENDER_EEVEE_NEXT` | `BLENDER_EEVEE` |
| `mesh.use_auto_smooth` | `mesh.shade_smooth()` y `mesh.set_sharp_from_angle(angle=...)` |
| `action.fcurves` | `bpy_extras.anim_utils.action_get_channelbag_for_slot(action, slot).fcurves` |
| `scene.node_tree` | `scene.compositing_node_group` |
| `use_nodes = True` | Sobra: los materiales ya tienen nodos |

Fallos que no avisan:

- **Pieza del revés:** una escala negativa o una matriz reflejada invierte las caras. Hay que darles la vuelta después.
- **Posición antigua:** `matrix_world` no cambia al mover un objeto hasta llamar a `bpy.context.view_layer.update()`.
- **Animación congelada:** `scene.frame_current = n` no actualiza la escena; `scene.frame_set(n)` sí.
- **Modificadores ignorados:** `obj.data` es la malla original. La final está en `obj.evaluated_get(depsgraph).data`.
- **`context is incorrect`:** los `bpy.ops` dependen del objeto activo y del modo. `bmesh` y `bpy.data` no.

Objetos con fuego: malla y textura de Tripo, apagados (`~/Desktop/Files/ocaso/models/fuegos.py`); llama, brasas, humo y luz los pone el juego (`src/fuego.ts`). Toda pieza que se repita acaba en `aligera()`.

Utilidades compartidas: `scripts/malla.py` (tubos, esferas, cuerpos por secciones, ruido, oclusión) y `~/Desktop/Files/ocaso/models/_figura.py` (personajes con esqueleto y pesos, telas, mechones). En ambas el color va por vértice y el UV lleva datos: u = metal, v = teñido o viento.

Los fallos que ya nos han pasado al modelar están en [errores](errores.md).

Ante la duda, pregunta a Blender qué acepta: `[s.name for s in nodo.inputs]` o `obj.bl_rna.properties["x"].enum_items`.
