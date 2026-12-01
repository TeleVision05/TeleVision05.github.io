/** Floor, lights and shadows for the background robot scene. */
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PlaneGeometry,
  PointLight,
  ShaderMaterial,
  ShadowMaterial,
} from 'three';

const gridVertex = /* glsl */ `
  varying vec2 vXZ;
  void main() {
    vXZ = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Anti-aliased grid lines, fading with distance from the middle of the floor.
const gridFragment = /* glsl */ `
  uniform vec3 uLine;
  uniform float uAlpha;
  varying vec2 vXZ;
  float lines(vec2 p, float size) {
    vec2 g = abs(fract(p / size - 0.5) - 0.5) / fwidth(p / size);
    return 1.0 - min(min(g.x, g.y), 1.0);
  }
  void main() {
    float minor = lines(vXZ, 1.0) * 0.55;
    float major = lines(vXZ, 5.0);
    float fade = smoothstep(26.0, 3.0, length(vXZ * vec2(0.8, 1.15)));
    float a = max(minor, major) * fade * uAlpha;
    gl_FragColor = vec4(uLine, a);
  }
`;

export type SceneColors = { line: number; key: number; rim: number };

export function buildEnvironment(colors: SceneColors) {
  const env = new Group();

  const grid = new Mesh(
    new PlaneGeometry(70, 50),
    new ShaderMaterial({
      vertexShader: gridVertex,
      fragmentShader: gridFragment,
      uniforms: { uLine: { value: new Color(colors.line) }, uAlpha: { value: 0.55 } },
      transparent: true,
      depthWrite: false,
    }),
  );
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = -0.002;

  const shadow = new Mesh(new PlaneGeometry(40, 30), new ShadowMaterial({ opacity: 0.5 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.receiveShadow = true;

  const sun = new DirectionalLight(colors.key, 2.4);
  sun.position.set(-4, 10, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
  sun.shadow.bias = -0.0006;
  const rim = new DirectionalLight(colors.rim, 2.2);
  rim.position.set(6, 4, -6);

  env.add(grid, shadow, sun, rim, new AmbientLight(0x8fa4c8, 0.55));
  env.add(new HemisphereLight(0x9fb8ff, 0x0b1020, 0.7));
  return { env, sun };
}

/** A small light that rides with the gripper and tints whatever it is holding. */
export function buildTipLight(color: number) {
  return new PointLight(color, 6, 4.5, 2);
}
