/**
 * Site background, in two parts that hand over as you scroll.
 *
 * Hero: a 3D pick-and-place robot arm you can play with. The arm follows the pointer
 * (inverse kinematics, damped joints), holding the mouse button squeezes the gripper, and
 * everything is solid: cubes have mass, friction and bounce, the arm's links and fingers
 * push them, a held cube shoves others aside, and cubes stack and topple. R resets them.
 *
 * Below the hero: the robot sinks away and flowing contour lines (pattern-bg.ts) take over,
 * reacting to the pointer and to clicks.
 *
 * Under reduced motion it draws still frames. Without WebGL the CSS gradient on <html>
 * shows instead.
 */
import {
  ACESFilmicToneMapping,
  Color,
  Group,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Plane,
  Ray,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Mesh,
} from 'three';
import { reducedMotion } from './motion';
import { Arm } from './robot-arm';
import { Cubes } from './robot-sim';
import { PatternBg } from './pattern-bg';
import { buildEnvironment, buildTipLight } from './robot-scene';

const css = (name: string) =>
  new Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim()).getHex();

type Stop = { top: number; side: boolean };
type Pose = { x: number; y: number; scale: number };

export function startBackdrop(canvas: HTMLCanvasElement) {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return; // No WebGL: the CSS gradient stays.
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new Scene();
  const camera = new PerspectiveCamera(42, 1, 0.1, 80);
  const rig = new Group();
  scene.add(rig);

  const colors = {
    blue: css('--z'),
    cyan: css('--cyan'),
    violet: css('--w'),
    red: css('--x'),
    green: css('--y'),
  };
  const { env } = buildEnvironment({ line: colors.blue, key: 0xdfe8ff, rim: colors.violet });
  const arm = new Arm({ body: 0x4a5b7a, accent: colors.cyan, finger: 0xcdd6e6 });
  const cubes = new Cubes(
    [colors.red, colors.green, colors.blue, colors.violet, colors.cyan],
    arm,
    rig,
  );
  const pattern = new PatternBg(colors.blue, colors.cyan, colors.violet);
  scene.add(pattern.mesh);
  const tipLight = buildTipLight(colors.cyan);
  rig.add(env, arm.group, cubes.group, tipLight);

  // Layout state, eased every frame.
  let wide = true;
  let stops: Stop[] = [];
  const pose: Pose = { x: 0, y: 0, scale: 1 };
  let poseTarget: Pose = { x: 0, y: 0, scale: 1 };
  // 0 while the hero is on screen, 1 once the page has scrolled on to the content below.
  let away = 0;

  const measure = () => {
    stops = [...document.querySelectorAll<HTMLElement>('[data-scene]')].map((el) => ({
      top: el.getBoundingClientRect().top + window.scrollY,
      side: el.dataset.focus === 'side',
    }));
  };
  const current = () => {
    const probe = window.scrollY + window.innerHeight * 0.45;
    let s: Stop = { top: 0, side: true };
    for (const stop of stops) if (stop.top <= probe) s = stop;
    return s;
  };
  const layout = () => {
    // Half the visible width at the plane the pointer moves in.
    const half = Math.tan((camera.fov * Math.PI) / 360) * 10.5 * camera.aspect;
    poseTarget = wide
      ? { x: half * 0.46, y: 0, scale: Math.min(1, Math.max(0.5, (half * 0.5) / 3.1)) }
      : { x: 0, y: 2.1, scale: 0.6 };
  };
  const snapPose = () => Object.assign(pose, poseTarget);
  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    pattern.resize(w, h);
    wide = w > 860;
    layout();
    measure();
  };

  const still = reducedMotion();
  const ndc = new Vector2(0, 0);
  const plane = new Plane(new Vector3(0, 0, 1), 0);
  const ray = new Ray();
  const hit = new Vector3();
  const target = new Vector3(2, 1.2, 0.3);
  const look = { x: 0, y: 0 };
  let pointerAt = -1e9; // when the pointer last moved, in seconds of scene time
  let held = false;
  let gripUntil = 0; // a quick click still closes the gripper for a moment
  let raf = 0;
  let last = performance.now();
  let time = 0;

  const aimAtPointer = () => {
    camera.updateMatrixWorld();
    rig.updateMatrixWorld();
    ray.origin.setFromMatrixPosition(camera.matrixWorld);
    hit.set(ndc.x, ndc.y, 0.5).unproject(camera);
    ray.direction.copy(hit).sub(ray.origin).normalize();
    plane.constant = -rig.position.z;
    if (!ray.intersectPlane(plane, hit)) return;
    rig.worldToLocal(hit);
    target.set(hit.x, Math.min(Math.max(hit.y, 0.15), 4.6), hit.z);
  };
  // With no pointer activity the arm sweeps over its cubes on its own.
  const wander = () => {
    const t = time * 0.55;
    target.set(
      Math.sin(t) * 2.7,
      1.1 + 0.8 * (1 + Math.sin(t * 1.7)),
      0.2 + Math.sin(t * 0.8) * 0.5,
    );
  };

  /** How far the page has scrolled past the hero, 0 to 1. */
  const awayGoal = () => {
    const heroEnd = stops[1]?.top ?? window.innerHeight;
    const t = Math.min(1, Math.max(0, (window.scrollY - heroEnd * 0.2) / (heroEnd * 0.55)));
    return t * t * (3 - 2 * t);
  };

  const step = (dt: number) => {
    const s = current();
    const ease = 1 - Math.exp(-dt * 2.4);
    pose.x += (poseTarget.x - pose.x) * ease;
    pose.y += (poseTarget.y - pose.y) * ease;
    pose.scale += (poseTarget.scale - pose.scale) * ease;
    away += (awayGoal() - away) * (1 - Math.exp(-dt * 4));
    const footer = s.side && s.top > 0;
    const amount = away * (footer ? 0.95 : 0.7);
    pattern.update(time, ndc, amount, window.scrollY / window.innerHeight, 1 + (1 - away) * 0.9);
    const lookEase = 1 - Math.exp(-dt * 2.5);
    look.x += (ndc.x - look.x) * lookEase;
    look.y += (ndc.y - look.y) * lookEase;
    // The robot scene sinks away as the pattern takes over.
    rig.visible = away < 0.985;
    rig.position.set(pose.x, pose.y - away * 8, 0);
    rig.rotation.x = -away * 0.45;
    rig.scale.setScalar(pose.scale);
    camera.position.set(look.x * 0.6, 3.4 + look.y * 0.3, 10.5);
    camera.lookAt(0, 1.4, 0);
    if (!rig.visible) return;
    if (time - pointerAt < 2.5) aimAtPointer();
    else wander();
    const closed = held || time < gripUntil;
    arm.update(dt, target, closed, cubes.holdSize);
    cubes.update(dt, arm, closed);
    tipLight.position.copy(arm.tip);
  };

  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    step(dt);
    renderer.render(scene, camera);
    if (!document.hidden) raf = requestAnimationFrame(frame);
  };
  const resume = () => {
    if (raf || still || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  // Reduced motion: let the scene settle for a moment off-screen, then draw it once.
  const renderOnce = () => {
    layout();
    snapPose();
    away = awayGoal();
    for (let i = 0; i < 90; i++) {
      time += 1 / 60;
      step(1 / 60);
    }
    renderer.render(scene, camera);
  };

  const ctl = new AbortController();
  const opts = { signal: ctl.signal, passive: true } as const;
  resize();
  snapPose();
  away = awayGoal();

  window.addEventListener('resize', () => (resize(), still && renderOnce()), opts);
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
      if (still) renderOnce();
      else resume();
    },
    { signal: ctl.signal },
  );
  window.addEventListener(
    'pagehide',
    () => {
      ctl.abort();
      cancelAnimationFrame(raf);
      scene.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        const mat = m.material as Material | Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      renderer.dispose();
    },
    { once: true },
  );

  if (still) {
    renderOnce();
    canvas.classList.add('ready');
    // No animation, but the picture still follows the scroll between the two backgrounds.
    let queued = false;
    window.addEventListener(
      'scroll',
      () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          renderOnce();
        });
      },
      opts,
    );
    return;
  }

  const setPointer = (e: PointerEvent) => {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    pointerAt = time;
  };
  window.addEventListener('pointermove', setPointer, opts);
  window.addEventListener(
    'pointerdown',
    (e) => {
      setPointer(e);
      const el = e.target as Element | null;
      if (el?.closest('a, button, input, textarea, select, summary, video, iframe, label')) return;
      if (away > 0.3) pattern.ripple(ndc);
      if (away > 0.5) return;
      held = true;
      gripUntil = time + 0.45;
      document.documentElement.classList.add('grabbing');
    },
    opts,
  );
  const release = () => {
    held = false;
    document.documentElement.classList.remove('grabbing');
  };
  window.addEventListener('pointerup', release, opts);
  window.addEventListener('pointercancel', release, opts);
  window.addEventListener('blur', release, opts);
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key.toLowerCase() !== 'r' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!(e.target as Element).closest('input, textarea, select')) cubes.reset();
    },
    { signal: ctl.signal },
  );
  document.addEventListener('visibilitychange', resume, opts);

  raf = requestAnimationFrame(frame);
  requestAnimationFrame(() => canvas.classList.add('ready'));
}
