// Final pass: tone curve + sRGB encode, replacing three's OutputPass.
// Same shape as Khronos Neutral, but the highlight shoulder starts later
// (0.96 instead of 0.80) and desaturates less, so the cream walls, the board
// face and the lit floor keep the high-key, pastel look of the portfolio
// pictures instead of being pressed down to light grey.
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export function makeOutputPass({ shoulder = 0.96, desat = 0.08 } = {}) {
  return new ShaderPass({
    name: 'QLOutput',
    uniforms: {
      tDiffuse: { value: null },
      exposure: { value: 1 },
      shoulder: { value: shoulder },
      desat: { value: desat },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float exposure;
      uniform float shoulder;
      uniform float desat;
      varying vec2 vUv;
      vec3 neutralQL(vec3 color) {
        float x = min(color.r, min(color.g, color.b));
        float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
        color -= offset;
        float peak = max(color.r, max(color.g, color.b));
        float start = shoulder - 0.04;
        if (peak < start) return color;
        float d = 1.0 - start;
        float newPeak = 1.0 - d * d / (peak + d - start);
        color *= newPeak / peak;
        float g = 1.0 - 1.0 / (desat * (peak - newPeak) + 1.0);
        return mix(color, vec3(newPeak), g);
      }
      vec3 toSRGB(vec3 c) {
        return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
      }
      void main() {
        vec4 t = texture2D(tDiffuse, vUv);
        vec3 c = neutralQL(max(t.rgb, vec3(0.0)) * exposure);
        gl_FragColor = vec4(toSRGB(clamp(c, 0.0, 1.0)), t.a);
      }
    `,
  });
}
