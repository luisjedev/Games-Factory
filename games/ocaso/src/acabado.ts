// Acabado de imagen: resplandor de lo que brilla y, en un solo pase, tono, color y viñeta.
// Solo la escena se dibuja con antialiasing; el EffectComposer lo aplicaba también a cada pase de pantalla completa.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const STEPS = 5; // cada uno, la mitad del anterior: el último da el halo ancho
const VERT = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 vU; ${fragmentShader}`, depthTest: false, depthWrite: false, toneMapped: false, ...more });

export function createFinish(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const image = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const small = () => Array.from({ length: STEPS }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  const down = small(), up = small();
  const tex = () => ({ value: null as THREE.Texture | null }), px = { value: new THREE.Vector2() };
  // Media de cuatro lecturas, cada una entre cuatro píxeles. La primera se queda solo con lo que brilla.
  const shrinkU = { t: tex(), px, first: { value: 0 } }, shrink = pass(shrinkU, `uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 at(vec2 o){ vec3 c = min(texture2D(t, vU + o * px).rgb, vec3(24.0)); return first > 0.5 ? c * smoothstep(1.0, 1.06, dot(c, vec3(0.2126, 0.7152, 0.0722))) : c; }
    void main(){ gl_FragColor = vec4((at(vec2(0.0)) * 4.0 + at(vec2(1.0, 1.0)) + at(vec2(-1.0, 1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, -1.0))) / 8.0, 1.0); }`);
  // De pequeño a grande, sumando cada escala a la siguiente.
  const growU = { t: tex(), base: tex(), px }, grow = pass(growU, `uniform sampler2D t, base; uniform vec2 px;
    void main(){ vec3 c = vec3(0.0);
      c += (texture2D(t, vU + px * vec2(1.0, 1.0)).rgb + texture2D(t, vU + px * vec2(-1.0, 1.0)).rgb + texture2D(t, vU + px * vec2(1.0, -1.0)).rgb + texture2D(t, vU + px * vec2(-1.0, -1.0)).rgb) / 6.0;
      c += (texture2D(t, vU + px * vec2(1.6, 0.0)).rgb + texture2D(t, vU - px * vec2(1.6, 0.0)).rgb + texture2D(t, vU + px * vec2(0.0, 1.6)).rgb + texture2D(t, vU - px * vec2(0.0, 1.6)).rgb) / 12.0;
      gl_FragColor = vec4(texture2D(base, vU).rgb + c * 0.9, 1.0); }`);
  const endU = { t: { value: image.texture }, halo: tex(), strength: { value: 0.22 } };
  const end = pass(endU, `uniform sampler2D t, halo; uniform float strength;
    void main(){
      vec3 c = texture2D(t, vU).rgb;
      if (strength > 0.0) c += texture2D(halo, vU).rgb * strength;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Sombras frías, luces cálidas y viñeta suave.
      c = gl_FragColor.rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.1);
      c += mix(vec3(-0.006, 0.002, 0.026), vec3(0.018, 0.006, -0.014), smoothstep(0.1, 0.75, l));
      vec2 q = vU - 0.5;
      c *= 1.0 - smoothstep(0.32, 0.95, length(q * vec2(1.05, 1.0))) * 0.55;
      gl_FragColor = vec4(c, 1.0);
    }`, { toneMapped: true });
  const quad = new FullScreenQuad();
  const draw = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => { quad.material = m; renderer.setRenderTarget(to); quad.render(renderer); };
  let glowing = true;
  return {
    image,
    setSize(w: number, h: number) {
      image.setSize(w, h);
      for (let i = 0; i < STEPS; i++) for (const t of [down[i], up[i]]) t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)));
    },
    set(samples: number, bloom: boolean) {
      image.samples = samples;
      image.dispose();
      glowing = bloom;
    },
    render() {
      renderer.setRenderTarget(image);
      renderer.render(scene, camera);
      endU.strength.value = glowing ? 0.22 : 0;
      if (glowing) {
        for (let i = 0; i < STEPS; i++) {
          const from = i ? down[i - 1] : image;
          shrinkU.t.value = from.texture;
          shrinkU.first.value = i ? 0 : 1;
          px.value.set(1 / from.width, 1 / from.height);
          draw(shrink, down[i]);
        }
        for (let i = STEPS - 2; i >= 0; i--) {
          const from = i === STEPS - 2 ? down[i + 1] : up[i + 1];
          growU.t.value = from.texture;
          growU.base.value = down[i].texture;
          px.value.set(1 / from.width, 1 / from.height);
          draw(grow, up[i]);
        }
        endU.halo.value = up[0].texture;
      }
      draw(end, null);
    },
  };
}
