# Aprendizajes

Solo lo que no es obvio y volverá a hacer falta. Formato: qué pasa, por qué y qué hacer. Los fallos concretos de cada juego están en [errores](errores.md).

## Render

- **WebGPU no siempre rinde más que WebGL en three.js.** El manual oficial avisa de que, según la escena, `WebGLRenderer` puede ir mejor. Compensa con compute shaders: muchas partículas, multitudes, simulación.
- **Cambiar de WebGL a WebGPU obliga a reescribir** los shaders propios (GLSL a TSL) y el posprocesado. Decídelo al empezar el juego.
- **Las sombras desaparecen a pocos metros** porque la cámara de sombras de `DirectionalLight` cubre ±5 unidades. Ajusta `light.shadow.camera` a la zona de juego.
- **En móvil vertical se recorta el escenario** porque el FOV de three.js es vertical. Aleja la cámara según `camera.aspect`.

## Pruebas

- **El Chromium headless por defecto de Playwright renderiza por CPU**, así que sus FPS no valen. Usamos `channel: 'chrome'`.
- **Prueba el build, no solo el servidor de desarrollo.** Las rutas de assets fallan justo ahí; por eso Vite lleva `base: './'`.

## Proceso

- **Los juegos buenos no salen a la primera.** Slopwater llevó cuatro días de iteración con Opus 5.6 y Ruhrside, muchas horas de ajuste.
- **Vigila el peso.** RallyBench carga unos 220 MB al empezar: es un freno para compartirlo.
