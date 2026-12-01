/**
 * The background below the hero: a few ribbons of light flowing across the page like waves.
 * The pointer bends them, a click sends a ripple through them, and scrolling carries them
 * along. Drawn as one full-screen shader quad, so it costs one draw call.
 */
import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform vec2 uRes;
  uniform vec2 uPointer;
  uniform vec3 uClick;
  uniform float uAmount;
  uniform float uScroll;
  uniform float uZoom;
  uniform vec3 uLow;
  uniform vec3 uHigh;
  uniform vec3 uHot;
  varying vec2 vUv;

  const int WAVES = 6;

  void main() {
    float aspect = uRes.x / uRes.y;
    vec2 p = vec2((vUv.x - 0.5) * aspect, vUv.y - 0.5);
    float phase = uTime * 0.22 + uScroll * 0.9;

    vec2 d = p - uPointer;
    float bump = exp(-dot(d, d) * 14.0);
    float rd = length(p - uClick.xy);
    float ring = exp(-pow((rd - uClick.z * 0.9) * 7.0, 2.0)) * exp(-uClick.z * 1.4);

    vec3 col = vec3(0.0);
    for (int i = 0; i < WAVES; i++) {
      float fi = float(i);
      float k = fi / float(WAVES - 1);
      float freq = 1.1 + fi * 0.28;
      // The ribbons spread apart while the robot scene is still leaving, then settle.
      float y = (k - 0.5) * 0.8 * uZoom;
      y += (0.11 + 0.035 * sin(fi * 1.7 + uTime * 0.17)) * sin(p.x * freq * 2.2 + phase * (0.8 + 0.14 * fi) + fi * 1.3);
      y += 0.04 * sin(p.x * freq * 4.6 - phase * 1.1 + fi * 2.1);
      y += bump * 0.09 * sin(fi * 1.3 + uTime * 2.2);
      y += ring * 0.08 * (fi < 3.0 ? 1.0 : -1.0);

      float dist = abs(p.y - y);
      float core = exp(-(dist * dist) / (2.0 * 0.0045 * 0.0045));
      float halo = exp(-(dist * dist) / (2.0 * 0.05 * 0.05));
      vec3 tint = mix(mix(uLow, uHigh, k), uHot, 0.5 + 0.5 * sin(fi + p.x * 1.3 + uTime * 0.25));
      tint = mix(tint, uHot, clamp(bump * 0.7 + ring, 0.0, 1.0));
      col += tint * (core * 0.95 + halo * 0.3);
    }

    // Turn the summed light into color plus coverage for normal alpha blending.
    float m = max(max(col.r, col.g), col.b);
    float a = clamp(m, 0.0, 1.0) * uAmount;
    gl_FragColor = vec4(col / max(m, 1e-3), a);
  }
`;

export class PatternBg {
  readonly mesh: Mesh;
  private last = 0;
  private u = {
    uTime: { value: 0 },
    uRes: { value: new Vector2(1, 1) },
    uPointer: { value: new Vector2() },
    uClick: { value: new Vector3(0, 0, 99) },
    uAmount: { value: 0 },
    uScroll: { value: 0 },
    uZoom: { value: 1 },
    uLow: { value: new Color() },
    uHigh: { value: new Color() },
    uHot: { value: new Color() },
  };

  constructor(low: number, high: number, hot: number) {
    this.u.uLow.value.setHex(low);
    this.u.uHigh.value.setHex(high);
    this.u.uHot.value.setHex(hot);
    this.mesh = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: this.u,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.visible = false;
  }

  resize(w: number, h: number) {
    this.u.uRes.value.set(w, h);
  }

  /** `ndc` is the pointer in -1..1 screen space; `amount` is 0 (hidden) to 1 (full). */
  update(time: number, ndc: Vector2, amount: number, scroll: number, zoom: number) {
    this.mesh.visible = amount > 0.004;
    const aspect = this.u.uRes.value.x / this.u.uRes.value.y;
    this.u.uTime.value = time;
    this.u.uPointer.value.set(ndc.x * aspect * 0.5, ndc.y * 0.5);
    this.u.uAmount.value = amount;
    this.u.uScroll.value = scroll;
    this.u.uZoom.value = zoom;
    if (this.u.uClick.value.z < 90) this.u.uClick.value.z += Math.max(0, time - this.last);
    this.last = time;
  }

  /** Send a ripple outward from a screen position. */
  ripple(ndc: Vector2) {
    const aspect = this.u.uRes.value.x / this.u.uRes.value.y;
    this.u.uClick.value.set(ndc.x * aspect * 0.5, ndc.y * 0.5, 0);
  }
}
