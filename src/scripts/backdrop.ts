/**
 * Site background: one GPU particle field that morphs between four shapes as the page
 * scrolls (sensor sphere, torus knot, terrain, double helix). The pointer is a force field
 * along its 3D ray, and a click sends a shockwave through the points.
 *
 * Sections choose the shape with data-scene="0..3"; data-focus="side" moves the field to
 * the right and brings it to full brightness (hero and footer). Under reduced motion it
 * draws one still frame; without WebGL the CSS gradient on <html> shows instead.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  Group,
  OneFactor,
  PerspectiveCamera,
  Points,
  Ray,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { reducedMotion } from './motion';
import { helix, rng, sphere, terrain, torusKnot } from './backdrop-shapes';
import { dustFragment, dustVertex, fieldFragment, fieldVertex } from './backdrop-shaders';

const css = (name: string) =>
  new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());

function fieldGeometry(n: number) {
  const rand = rng(7);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(sphere(n, rand), 3));
  g.setAttribute('aB', new BufferAttribute(torusKnot(n, rand), 3));
  g.setAttribute('aC', new BufferAttribute(terrain(n, rand), 3));
  g.setAttribute('aD', new BufferAttribute(helix(n, rand), 3));
  const r = new Float32Array(n * 4);
  for (let i = 0; i < r.length; i++) r[i] = rand();
  g.setAttribute('aRand', new BufferAttribute(r, 4));
  return g;
}

function dustGeometry(n: number) {
  const rand = rng(21);
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set([(rand() - 0.5) * 30, (rand() - 0.5) * 16, -rand() * 20 + 3], i * 3);
    seed[i] = rand();
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new BufferAttribute(seed, 1));
  return g;
}

type Stop = { top: number; scene: number; side: boolean };

export function startBackdrop(canvas: HTMLCanvasElement) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return; // No WebGL: the CSS gradient stays.
  }
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const scene = new Scene();
  const camera = new PerspectiveCamera(42, 1, 0.1, 60);
  const group = new Group();
  scene.add(group);

  const u = {
    uTime: { value: 0 },
    uMorph: { value: 0 },
    uSize: { value: 30 },
    uRayO: { value: new Vector3() },
    uRayD: { value: new Vector3(0, 0, -1) },
    uHover: { value: 0 },
    uShockO: { value: new Vector3() },
    uShockT: { value: -1 },
    uCool: { value: css('--z') },
    uBright: { value: css('--cyan') },
    uSparkC: { value: css('--w') },
    uHot: { value: css('--x') },
    uAlpha: { value: 1 },
  };
  const fieldMat = new ShaderMaterial({
    vertexShader: fieldVertex,
    fragmentShader: fieldFragment,
    uniforms: u,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  const field = new Points(fieldGeometry(small ? 9000 : 20000), fieldMat);
  field.frustumCulled = false;
  group.add(field);

  const dustU = {
    uTime: u.uTime,
    uSize: { value: 30 },
    uColor: { value: css('--graphite') },
    uAlpha: { value: 0.5 },
  };
  const dustMat = new ShaderMaterial({
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    uniforms: dustU,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const dust = new Points(dustGeometry(small ? 500 : 1100), dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  // Layout state, eased every frame.
  let wide = true;
  let sideX = 2.7;
  let sideScale = 1;
  let stops: Stop[] = [];
  const measure = () => {
    stops = [...document.querySelectorAll<HTMLElement>('[data-scene]')].map((el) => ({
      top: el.getBoundingClientRect().top + window.scrollY,
      scene: Number(el.dataset.scene) || 0,
      side: el.dataset.focus === 'side',
    }));
  };
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wide = w > 860;
    // Half the visible width at the field's depth, so the side pose clears the hero copy.
    const half = Math.tan((camera.fov * Math.PI) / 360) * 10 * camera.aspect;
    sideX = half * 0.5;
    sideScale = Math.min(1, (half * 0.5) / 3.4);
    u.uSize.value = dpr * (wide ? 34 : 26) * Math.min(1.25, h / 800 + 0.2);
    dustU.uSize.value = dpr * 30;
    measure();
  };

  const still = reducedMotion();
  const ndc = new Vector2(0, 0);
  const ray = new Ray();
  const tmp = new Vector3();
  const look = { x: 0, y: 0 };
  const pose = { x: 2.6, y: 0, scale: 1, alpha: 1, rot: 0 };
  let hoverTarget = 0;
  let raf = 0;
  let last = performance.now();

  const target = () => {
    const probe = window.scrollY + window.innerHeight * 0.45;
    let s: Stop = { top: 0, scene: 0, side: true };
    for (const stop of stops) if (stop.top <= probe) s = stop;
    return s;
  };

  const updateRay = () => {
    camera.updateMatrixWorld();
    ray.origin.setFromMatrixPosition(camera.matrixWorld);
    tmp.set(ndc.x, ndc.y, 0.5).unproject(camera);
    ray.direction.copy(tmp).sub(ray.origin).normalize();
    u.uRayO.value.copy(ray.origin);
    u.uRayD.value.copy(ray.direction);
  };

  const step = (dt: number) => {
    const s = target();
    const k = (rate: number) => 1 - Math.exp(-dt * rate);
    u.uMorph.value += (s.scene - u.uMorph.value) * k(1.6);
    const side = s.side && wide;
    pose.x += ((side ? sideX : 0) - pose.x) * k(2.2);
    // Narrow screens: the field floats above the hero copy instead of beside it.
    const top = !wide && s.side;
    pose.y += ((top ? 1.95 : 0) - pose.y) * k(2.2);
    pose.scale += ((side ? sideScale : top ? 0.66 : wide ? 1.2 : 0.95) - pose.scale) * k(2.2);
    pose.alpha += ((s.side ? 1 : wide ? 0.42 : 0.34) - pose.alpha) * k(2.2);
    pose.rot += dt * 0.09;
    look.x += (ndc.x - look.x) * k(2.5);
    look.y += (ndc.y - look.y) * k(2.5);
    u.uHover.value += (hoverTarget - u.uHover.value) * k(5);
    if (u.uShockT.value >= 0) u.uShockT.value += dt;
    if (u.uShockT.value > 3) u.uShockT.value = -1;
  };

  const render = () => {
    group.position.set(pose.x, pose.y, 0);
    group.scale.setScalar(pose.scale);
    group.rotation.set(0.32 + look.y * 0.18, pose.rot + look.x * 0.35, 0.08);
    camera.position.set(look.x * 0.5, look.y * 0.35, 10);
    camera.lookAt(0, 0, 0);
    dust.position.set(-look.x * 0.6, -look.y * 0.4, 0);
    u.uAlpha.value = pose.alpha;
    updateRay();
    renderer.render(scene, camera);
  };

  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    u.uTime.value += dt;
    step(dt);
    render();
    if (!document.hidden) raf = requestAnimationFrame(frame);
  };
  const resume = () => {
    if (raf || still || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const ctl = new AbortController();
  const opts = { signal: ctl.signal, passive: true } as const;
  resize();
  // Start in the pose of wherever the page was loaded, rather than morphing in from the top.
  const s0 = target();
  u.uMorph.value = s0.scene;
  pose.x = s0.side && wide ? sideX : 0;
  pose.scale = s0.side ? (wide ? sideScale : 0.66) : 1;
  pose.y = s0.side && !wide ? 1.95 : 0;
  pose.alpha = s0.side ? 1 : 0.5;
  u.uTime.value = 4;

  window.addEventListener('resize', () => (resize(), still && render()), opts);
  window.addEventListener('load', measure, opts);
  document.fonts?.ready.then(measure);
  new ResizeObserver(measure).observe(document.body);

  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      raf = 0;
      canvas.classList.remove('ready');
    },
    { signal: ctl.signal },
  );
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      canvas.classList.add('ready');
      if (still) render();
      else resume();
    },
    { signal: ctl.signal },
  );

  window.addEventListener(
    'pagehide',
    () => {
      ctl.abort();
      cancelAnimationFrame(raf);
      field.geometry.dispose();
      dust.geometry.dispose();
      fieldMat.dispose();
      dustMat.dispose();
      renderer.dispose();
    },
    { once: true },
  );

  if (still) {
    render();
    canvas.classList.add('ready');
    return;
  }

  const setPointer = (e: PointerEvent) => {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  };
  window.addEventListener(
    'pointermove',
    (e) => {
      setPointer(e);
      if (e.pointerType === 'mouse') hoverTarget = 1;
    },
    opts,
  );
  window.addEventListener(
    'pointerdown',
    (e) => {
      setPointer(e);
      if (e.pointerType !== 'mouse') hoverTarget = 1;
      const el = e.target as Element | null;
      if (el?.closest('a, button, input, textarea, select, summary, video, iframe, label')) return;
      updateRay();
      // The shock starts where the pointer ray passes closest to the field's centre.
      ray.closestPointToPoint(group.position, u.uShockO.value);
      u.uShockT.value = 0;
    },
    opts,
  );
  const release = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') hoverTarget = 0;
  };
  window.addEventListener('pointerup', release, opts);
  window.addEventListener('pointercancel', release, opts);
  document.documentElement.addEventListener('pointerleave', () => (hoverTarget = 0), opts);
  window.addEventListener('blur', () => (hoverTarget = 0), opts);
  document.addEventListener('visibilitychange', resume, opts);

  raf = requestAnimationFrame(frame);
  requestAnimationFrame(() => canvas.classList.add('ready'));
}
