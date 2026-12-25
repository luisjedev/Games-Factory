---
name: threejs-visual-bugs
description: "Fallos visuales habituales en three.js y cómo evitarlos: texturas o superficies que parpadean (z-fighting), sombras con rayas o que tiemblan, transparencias que se tapan mal, texturas que chisporrotean, objetos que desaparecen o tiemblan. Úsala al colocar superficies pegadas (carteles, carreteras, calcomanías), configurar cámara, sombras o transparencias, y ante cualquier parpadeo."
---

# Fallos visuales en three.js

Son datos técnicos, no normas de estilo. Para `WebGLRenderer` r188; las cifras están medidas en este proyecto.

## Superficies que parpadean al mover la cámara (z-fighting)

Dos superficies quedan tan cerca que la GPU no distingue cuál va delante.

1. **No dejes dos caras en el mismo plano.** Carteles, líneas de carretera, alfombras y ventanas van separados de lo que tienen debajo, o recortados en ello. Borra las caras ocultas de piezas que se tocan.
2. **Si tienen que ir pegadas**, `polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1` en el material de la de encima. Con varias capas, un valor más negativo por capa.
3. **Sube `camera.near` todo lo que permita el juego.** Es lo que más influye; `far` apenas cuenta. La separación mínima que se distingue ronda `distancia² / (near × 16 millones)`.
4. **Mundos enormes con detalle cercano:** `new WebGLRenderer({ reversedDepthBuffer: true })`. Depende del navegador (`renderer.capabilities.reversedDepthBuffer`) y no arregla caras en el mismo plano. `logarithmicDepthBuffer` es la alternativa, con más coste.

Dos planos a 1 cm, vistos a 100 m:

| Cámara | Píxeles mal |
|---|---|
| `near` 0.01 | 32 % |
| `near` 0.1 | 0.3 % |
| `near` 0.5 | 0 % |
| `near` 0.01 con `reversedDepthBuffer` | 0 % |

## Sombras

- **Rayas o motas sobre superficies iluminadas:** sube `light.shadow.normalBias` poco a poco (empieza en 0.02) y ajusta `shadow.camera` a la zona visible. Demasiado bias despega la sombra del objeto.
- **Bordes que tiemblan cuando la luz sigue al jugador:** mueve la luz en saltos del tamaño de un texel, `(right - left) / mapSize.width`, medidos en los ejes de la luz.
- **Sombras cortadas:** `shadow.camera` cubre solo ±5 unidades por defecto. Tras cambiarla, `updateProjectionMatrix()`.

## Transparencias

Se ordenan por el centro de cada objeto, no por píxel; dos que se cruzan o comparten centro pueden alternarse.

- **Hojas, rejas, pelo:** `alphaTest: 0.5` sin `transparent`. Escribe profundidad y no depende del orden.
- **Humo, brillos, cristales:** `transparent: true, depthWrite: false`, y `renderOrder` si el orden importa.
- No marques `transparent` en materiales opacos.

## Texturas que chisporrotean a lo lejos

- Deja los mipmaps activados y sube `texture.anisotropy` en suelos y paredes (8 suele bastar; el máximo está en `renderer.capabilities.getMaxAnisotropy()`).
- Con `EffectComposer`, el `antialias` del renderer no actúa: pasa un render target con `samples: 4`.
- Geometría más fina que un píxel (cables, rejas) parpadea siempre a distancia: engrósala, quítala con LOD o píntala en una textura.

## Objetos que desaparecen o tiemblan

- **Desaparecen en el borde de la pantalla:** su esfera de recorte está anticuada. En `InstancedMesh`, llama a `computeBoundingSphere()` tras mover instancias. Si un shader o un esqueleto los deforma mucho, amplía la esfera o usa `frustumCulled = false`.
- **Tiemblan al moverse:** actualiza primero la simulación, luego los objetos y al final la cámara. Con paso fijo menor que los FPS, interpola entre los dos últimos estados.
- **Tiemblan lejos del origen:** a varios kilómetros falla la precisión. Mantén al jugador cerca del origen y mueve el mundo.

## Comprobarlo

Una captura fija no enseña un parpadeo. Con la simulación en pausa, haz 4 o 5 capturas moviendo la cámara unos centímetros, cerca y lejos, y compáralas: si una superficie cambia de color a manchas, es z-fighting.

Para saber de dónde viene, quita las sombras: si sigue, sube `near` diez veces; si desaparece, era profundidad. Si no cambia, busca caras en el mismo plano.
