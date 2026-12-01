/**
 * A pick-and-place robot arm for the site background: a yaw turntable, a shoulder, an
 * elbow and a wrist that keeps the gripper pointing down. Inverse kinematics is analytic
 * (a planar two-link solve in the plane the turntable chooses), and every joint follows
 * its target through a damped spring, so the arm overshoots and settles like a real one.
 */
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from 'three';

export const L1 = 2.3; // upper arm
export const L2 = 2.0; // forearm
export const L3 = 0.95; // wrist and gripper
export const H0 = 0.95; // shoulder height above the floor
/** The arm's base sits this far behind the plane the pointer moves in. */
export const ARM_Z = -2.2;
export const TIP_MIN_Y = 0.15;
export const OPEN_SPREAD = 0.42;
const MAX_JOINT_SPEED = 4.5; // radians per second
export const FINGER_HALF = 0.035;

type Joint = { angle: number; vel: number; target: number };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type ArmColors = { body: number; accent: number; finger: number };

export class Arm {
  readonly group = new Group();
  /** Fingertip position in the rig's coordinates, refreshed by update(). */
  readonly tip = new Vector3();
  private joints: Joint[] = [0, 1, 2, 3].map(() => ({ angle: 0, vel: 0, target: 0 }));
  /** Distance of each finger from the centre line; a spring moves it toward its goal. */
  private grip = { spread: OPEN_SPREAD, vel: 0 };
  private turret = new Group();
  private upper = new Group();
  private fore = new Group();
  private wrist = new Group();
  private fingers: Mesh[] = [];

  constructor(colors: ArmColors) {
    const body = new MeshStandardMaterial({ color: colors.body, metalness: 0.45, roughness: 0.42 });
    const accent = new MeshStandardMaterial({
      color: colors.accent,
      emissive: colors.accent,
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });
    const finger = new MeshStandardMaterial({
      color: colors.finger,
      metalness: 0.5,
      roughness: 0.3,
    });
    this.buildBase(body, accent);
    this.buildLinks(body, accent);
    this.buildGripper(body, finger);
    this.group.position.z = ARM_Z;
    this.group.traverse((o) => {
      if (o instanceof Mesh) o.castShadow = true;
    });
    this.joints[1].angle = this.joints[1].target = 1.1;
    this.joints[2].angle = this.joints[2].target = -1.7;
    this.joints[3].angle = this.joints[3].target = -Math.PI / 2 - 1.1 + 1.7;
    this.pose();
  }

  private buildBase(body: MeshStandardMaterial, accent: MeshStandardMaterial) {
    const plate = new Mesh(new CylinderGeometry(0.95, 1.05, 0.3, 40), body);
    plate.position.y = 0.15;
    const ring = new Mesh(new TorusGeometry(0.78, 0.035, 12, 56), accent);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.32;
    this.group.add(plate, ring, this.turret);
    this.turret.position.y = 0.3;
    const column = new Mesh(new CylinderGeometry(0.52, 0.62, H0 - 0.3, 32), body);
    column.position.y = (H0 - 0.3) / 2;
    this.turret.add(column, this.upper);
    this.upper.position.y = H0 - 0.3;
  }

  private buildLinks(body: MeshStandardMaterial, accent: MeshStandardMaterial) {
    const joint = (r: number, len: number, mat: MeshStandardMaterial) => {
      const g = new CylinderGeometry(r, r, len, 28);
      g.rotateX(Math.PI / 2);
      return new Mesh(g, mat);
    };
    const upperBox = new Mesh(new BoxGeometry(L1, 0.36, 0.3), body);
    upperBox.position.x = L1 / 2;
    this.upper.add(joint(0.4, 0.62, body), upperBox, this.fore);
    this.fore.position.x = L1;
    const foreBox = new Mesh(new BoxGeometry(L2, 0.3, 0.26), body);
    foreBox.position.x = L2 / 2;
    const cap = joint(0.2, 0.7, accent);
    this.fore.add(joint(0.32, 0.56, body), cap, foreBox, this.wrist);
    this.wrist.position.x = L2;
  }

  private buildGripper(body: MeshStandardMaterial, finger: MeshStandardMaterial) {
    const hub = new Mesh(new CylinderGeometry(0.2, 0.2, 0.4, 20).rotateX(Math.PI / 2), body);
    const palm = new Mesh(new BoxGeometry(0.5, 0.3, 0.62), body);
    palm.position.x = 0.3;
    this.wrist.add(hub, palm);
    for (const side of [-1, 1]) {
      const f = new Mesh(new BoxGeometry(0.42, 0.12, FINGER_HALF * 2), finger);
      f.position.x = L3 - 0.21;
      f.userData.side = side;
      this.wrist.add(f);
      this.fingers.push(f);
    }
  }

  get yaw() {
    return this.joints[0].angle;
  }

  /** The moving parts, so the physics world can give each one a solid body. */
  get parts() {
    return { upper: this.upper, fore: this.fore, wrist: this.wrist, fingers: this.fingers };
  }

  /**
   * Ask the arm to reach a point (rig coordinates) and open or close the gripper.
   * `holdSize` is the width of the cube in the gripper, so the fingers stop at its sides.
   */
  update(dt: number, target: Vector3, closed: boolean, holdSize: number | null = null) {
    this.solve(target);
    const h = Math.min(dt, 0.033);
    for (const j of this.joints) {
      const goal = j === this.joints[0] ? j.angle + wrap(j.target - j.angle) : j.target;
      j.vel += ((goal - j.angle) * 95 - j.vel * 14) * h;
      // Joints have a top speed, so the arm never outruns its physics bodies.
      j.vel = Math.max(-MAX_JOINT_SPEED, Math.min(MAX_JOINT_SPEED, j.vel));
      j.angle += j.vel * h;
    }
    const goal = !closed ? OPEN_SPREAD : holdSize ? holdSize / 2 + FINGER_HALF + 0.004 : 0.12;
    this.grip.vel += ((goal - this.grip.spread) * 160 - this.grip.vel * 20) * h;
    this.grip.spread += this.grip.vel * h;
    this.pose();
  }

  /** Planar two-link inverse kinematics with the gripper held pointing straight down. */
  private solve(target: Vector3) {
    const dx = target.x;
    const dz = target.z - ARM_Z;
    const y = Math.max(TIP_MIN_Y, target.y);
    const r0 = Math.max(0.9, Math.hypot(dx, dz));
    const wx = r0;
    const wy = y + L3 - H0;
    const d = Math.hypot(wx, wy);
    const dMax = L1 + L2 - 0.02;
    const dMin = Math.abs(L1 - L2) + 0.15;
    const k = Math.min(dMax, Math.max(dMin, d)) / d;
    const x = wx * k;
    const v = wy * k;
    const cos = (x * x + v * v - L1 * L1 - L2 * L2) / (2 * L1 * L2);
    const a2 = -Math.acos(Math.min(1, Math.max(-1, cos)));
    const a1 = Math.atan2(v, x) - Math.atan2(L2 * Math.sin(a2), L1 + L2 * Math.cos(a2));
    this.joints[0].target = Math.atan2(-dz, dx);
    this.joints[1].target = a1;
    this.joints[2].target = a2;
    this.joints[3].target = -Math.PI / 2 - a1 - a2;
  }

  /** Apply joint angles to the meshes and refresh the fingertip position. */
  private pose() {
    const [yaw, a1, a2, a3] = this.joints.map((j) => j.angle);
    this.turret.rotation.y = yaw;
    this.upper.rotation.z = a1;
    this.fore.rotation.z = a2;
    this.wrist.rotation.z = a3;
    const spread = Math.max(0.1, this.grip.spread);
    for (const f of this.fingers) f.position.z = f.userData.side * spread;
    const t1 = a1 + a2;
    const t2 = t1 + a3;
    const px = L1 * Math.cos(a1) + L2 * Math.cos(t1) + L3 * Math.cos(t2);
    const py = H0 + L1 * Math.sin(a1) + L2 * Math.sin(t1) + L3 * Math.sin(t2);
    this.tip.set(Math.cos(yaw) * px, py, ARM_Z - Math.sin(yaw) * px);
  }
}
