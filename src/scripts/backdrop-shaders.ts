/**
 * GLSL for the background field. All motion happens here so the CPU only updates uniforms.
 */

// 3D simplex noise by Ian McEwan and Stefan Gustavson (Ashima Arts), MIT licence.
// https://github.com/ashima/webgl-noise
const noise = /* glsl */ `
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }
  vec3 snoise3(vec3 p) {
    return vec3(snoise(p), snoise(p + vec3(31.4, 7.1, 13.7)), snoise(p + vec3(-9.2, 21.3, 5.5)));
  }
`;

export const fieldVertex = /* glsl */ `
  attribute vec3 aB;
  attribute vec3 aC;
  attribute vec3 aD;
  attribute vec4 aRand;

  uniform float uTime;
  uniform float uMorph;
  uniform float uSize;
  uniform vec3 uRayO;
  uniform vec3 uRayD;
  uniform float uHover;
  uniform vec3 uShockO;
  uniform float uShockT;

  varying float vGlow;
  varying float vTone;
  varying float vAlpha;
  varying float vSpark;

  ${noise}

  void main() {
    float m = clamp(uMorph, 0.0, 3.0);
    float seg = floor(min(m, 2.999));
    float f = m - seg;
    // Each point leaves at a slightly different moment, so a morph reads as a swarm.
    float lf = smoothstep(0.0, 1.0, clamp(f * 1.7 - aRand.x * 0.7, 0.0, 1.0));
    vec3 from = seg < 0.5 ? position : (seg < 1.5 ? aB : aC);
    vec3 to = seg < 0.5 ? aB : (seg < 1.5 ? aC : aD);
    vec3 p = mix(from, to, lf);

    // Living drift, stronger mid-morph.
    float travel = sin(lf * 3.14159);
    vec3 drift = snoise3(p * 0.42 + vec3(0.0, uTime * 0.12, uTime * 0.05));
    p += drift * (0.07 + travel * 1.1);

    vec4 world = modelMatrix * vec4(p, 1.0);

    // Pointer: points near the pointer ray are pushed off it and light up.
    vec3 rel = world.xyz - uRayO;
    vec3 closest = uRayO + uRayD * dot(rel, uRayD);
    vec3 off = world.xyz - closest;
    float d = length(off);
    float infl = uHover * exp(-d * d * 1.15);
    float wobble = 0.75 + 0.25 * sin(uTime * 3.0 + aRand.y * 6.28);
    world.xyz += (off / max(d, 1e-3)) * infl * 1.25 * wobble;
    world.xyz += uRayD * infl * -0.6;

    // Click: an expanding shell pushes outward from the click point.
    float shock = 0.0;
    if (uShockT >= 0.0 && uShockT < 3.0) {
      vec3 so = world.xyz - uShockO;
      float sd = length(so);
      float front = uShockT * 6.5;
      shock = exp(-pow((sd - front) * 1.3, 2.0)) * exp(-uShockT * 1.4);
      world.xyz += (so / max(sd, 1e-3)) * shock * 1.1;
    }

    vec4 mv = viewMatrix * world;
    gl_Position = projectionMatrix * mv;

    vGlow = clamp(infl + shock * 1.4, 0.0, 1.0);
    vTone = clamp(p.y * 0.22 + 0.5 + drift.x * 0.25, 0.0, 1.0);
    vSpark = step(0.94, aRand.z);
    vAlpha = (0.35 + 0.65 * aRand.w) * smoothstep(-22.0, -6.0, mv.z);

    float size = uSize * (0.55 + aRand.y * 0.9) * (1.0 + vGlow * 1.6 + vSpark * 0.6);
    gl_PointSize = clamp(size / -mv.z, 1.0, 64.0);
  }
`;

export const fieldFragment = /* glsl */ `
  uniform vec3 uCool;
  uniform vec3 uBright;
  uniform vec3 uSparkC;
  uniform vec3 uHot;
  uniform float uAlpha;

  varying float vGlow;
  varying float vTone;
  varying float vAlpha;
  varying float vSpark;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float soft = smoothstep(0.5, 0.0, r);
    float core = smoothstep(0.22, 0.0, r);
    vec3 col = mix(uCool, uBright, vTone);
    col = mix(col, uSparkC, vSpark * 0.85);
    col = mix(col, uHot, vGlow);
    float a = uAlpha * vAlpha * (soft * 0.55 + core * 0.6) * (1.0 + vGlow * 1.4);
    gl_FragColor = vec4(col * a, a);
  }
`;

export const dustVertex = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uSize;
  varying float vA;
  void main() {
    vec3 p = position;
    p.y = mod(p.y + uTime * (0.05 + aSeed * 0.12) + 8.0, 16.0) - 8.0;
    p.x += sin(uTime * 0.2 + aSeed * 30.0) * 0.15;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uSize * (0.4 + aSeed) / -mv.z, 1.0, 6.0);
    vA = (0.25 + 0.75 * aSeed) * smoothstep(-30.0, -8.0, mv.z) * smoothstep(8.0, 4.0, abs(p.y));
  }
`;

export const dustFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vA;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.0, length(c)) * vA * uAlpha;
    gl_FragColor = vec4(uColor * a, a);
  }
`;
