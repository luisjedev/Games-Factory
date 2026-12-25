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

Utilidades compartidas: `scripts/malla.py` (tubos, esferas, cuerpos por secciones, ruido, oclusión) y `games/ocaso/models/_figura.py` (personajes con esqueleto y pesos, telas, mechones). En ambas el color va por vértice y el UV lleva datos: u = metal, v = teñido o viento.

Los fallos que ya nos han pasado al modelar están en [errores](errores.md).

Ante la duda, pregunta a Blender qué acepta: `[s.name for s in nodo.inputs]` o `obj.bl_rna.properties["x"].enum_items`.
