# Aprendizajes

Solo lo que no es obvio y volverá a hacer falta. Formato: qué pasa, por qué y qué hacer. Los fallos concretos de cada juego están en [errores](errores.md).

## Render

- **WebGPU no siempre rinde más que WebGL en three.js.** El manual oficial avisa de que, según la escena, `WebGLRenderer` puede ir mejor. Compensa con compute shaders: muchas partículas, multitudes, simulación.
- **Cambiar de WebGL a WebGPU obliga a reescribir** los shaders propios (GLSL a TSL) y el posprocesado. Decídelo al empezar el juego.
- **Las sombras desaparecen a pocos metros** porque la cámara de sombras de `DirectionalLight` cubre ±5 unidades. Ajusta `light.shadow.camera` a la zona de juego.
- **En móvil vertical se recorta el escenario** porque el FOV de three.js es vertical. Aleja la cámara según `camera.aspect`.
- **Cada `PointLight` se calcula en cada píxel de toda la escena,** alumbre o no. Con muchos fuegos y cámara alta: un mapa de luz visto desde arriba (`~/Desktop/Files/ocaso/src/fuego.ts`), una sola lectura por píxel con 1 fuego o con 30, y los muros la paran.
- **`EffectComposer` con MSAA lo aplica a todas sus pasadas.** `~/Desktop/Files/ocaso/src/acabado.ts` lo deja solo en la escena, con bloom barato y una única pasada final: unos 2 ms menos a 1080p.
- **Los opacos se ordenan por id de material antes que por distancia.** Un tejado con material nuevo se dibuja el último y todo lo que tapa se pinta para nada: `renderOrder = -1` en lo que más tapa, y el suelo al final.
- **Para comparar rendimiento, alterna las dos versiones en la misma tanda.** Otro Chrome abierto dobla las cifras. En Ocaso: `herramientas/rendimiento.mjs`.

## Pruebas

- **El Chromium headless por defecto de Playwright renderiza por CPU**, así que sus FPS no valen. Usamos `channel: 'chrome'`.
- **Prueba el build, no solo el servidor de desarrollo.** Las rutas de assets fallan justo ahí; por eso Vite lleva `base: './'`.

## Proceso

- **Los juegos buenos no salen a la primera.** Slopwater llevó cuatro días de iteración con Opus 5.6 y Ruhrside, muchas horas de ajuste.
- **Vigila el peso.** RallyBench carga unos 220 MB al empezar: es un freno para compartirlo.

## En línea (Ocaso)

- **PeerJS con `reliable: false` no pierde mensajes, solo los desordena.** Numera todo, repite las órdenes hasta que se confirmen y descarta las fotos viejas.
- **Una pestaña oculta detiene `requestAnimationFrame`** y con él la partida de todos si es la del anfitrión. Los temporizadores de un Web Worker no se frenan: `ticker` en `~/Desktop/Files/ocaso/src/main.ts`.
- **El invitado se predice con la misma función de paso que usa el anfitrión.** Lo que viaja redondeado hay que predecirlo ya redondeado, o cada foto corrige la posición.
- **Prueba la red sin internet:** el enlace es una interfaz, con retraso y desorden simulados y BroadcastChannel entre dos pestañas (`?test`).
- **No pongas `Cache-Control: immutable` en `vercel.json` para los assets:** la regla también se aplica a los 404. Si alguien entra justo durante un despliegue, su navegador recuerda el «no existe» un año y el juego no vuelve a cargar. Sin regla, Vercel revalida con ETag y basta.
- **Tirón de 100-200 ms la primera vez que sale un efecto, y nunca más en ese equipo.** Sin `linkProgram` ni JavaScript de por medio: probablemente la GPU prepara cada combinación de shader y mezcla en su primer dibujo, y macOS la guarda en disco, así que al repetir la prueba no aparece. En la carga hay que **dibujar** (no solo compilar) una vez cada cosa: destellos con sus dos mezclas y proyectiles incluidos, dentro de cámara y con `count > 0`.
- **Cada `SkeletonUtils.clone` crea su propia textura de huesos** y quitarlo de la escena no la libera: casi dos texturas perdidas por enemigo muerto en `ocaso`, invisible en partidas cortas. Al retirarlo, `skeleton.dispose()`. Para cazarlo, repetir la misma escena cinco veces y comparar `renderer.info.memory`.

- **Los GLB pesaban el doble de lo necesario al descargar.** Los decimales sobrantes de cada vértice son ruido que Brotli no comprime. `scripts/recorte.py` los redondea (0,12 mm en la posición) y `pnpm model` lo llama solo: en Ocaso, de 10,3 a 5,4 MB sin diferencia visible ni cambios en el juego.
