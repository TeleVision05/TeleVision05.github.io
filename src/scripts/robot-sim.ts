/**
 * Colored cubes with real rigid-body physics. Size sets mass (a bigger cube is heavier),
 * so knocking over a big cube hits harder than a small one. The gripper picks a cube up by
 * locking it to the palm; a cube held that way still collides with everything else, so it
 * shoves other cubes aside, and a cube dropped onto another lands, stacks or topples.
 */
import { Body, Box, LockConstraint, Quaternion as CQuat, Vec3, type Constraint } from 'cannon-es';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { Arm } from './robot-arm';
import { ArmBodies, GROUP, createWorld, material } from './robot-physics';

const DENSITY = 8;
/** x, z, edge length. Big cubes weigh more. */
const START: [number, number, number][] = [
  [-2.4, 0.08, 0.5],
  [-1.3, 0.18, 0.42],
  [0, 0.04, 0.6],
  [1.5, 0.14, 0.46],
  [2.5, 0.06, 0.54],
];

export class Cubes {
  readonly group = new Group();
  private world = createWorld();
  private bodies: Body[] = [];
  private meshes: Mesh[] = [];
  private armBodies: ArmBodies;
  private held = -1;
  private lock: Constraint | null = null;

  constructor(colors: number[], arm: Arm, rig: Object3D) {
    START.forEach(([, , size], i) => {
      const color = colors[i % colors.length];
      const mesh = new Mesh(
        new BoxGeometry(size, size, size),
        new MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.22,
          roughness: 0.45,
          metalness: 0.15,
        }),
      );
      mesh.castShadow = mesh.receiveShadow = true;
      const body = new Body({
        mass: DENSITY * size ** 3,
        material,
        shape: new Box(new Vec3(size / 2, size / 2, size / 2)),
        linearDamping: 0.02,
        angularDamping: 0.2,
        allowSleep: true,
        sleepSpeedLimit: 0.2,
        sleepTimeLimit: 0.6,
      });
      body.collisionFilterGroup = GROUP.CUBE;
      body.collisionFilterMask = GROUP.CUBE | GROUP.ARM | GROUP.ENV;
      this.world.addBody(body);
      this.bodies.push(body);
      this.meshes.push(mesh);
      this.group.add(mesh);
    });
    this.armBodies = new ArmBodies(this.world, arm, rig);
    this.reset();
  }

  /** Edge length of the cube in the gripper, or null. */
  get holdSize() {
    return this.held >= 0 ? START[this.held][2] : null;
  }

  /** Put every cube back, dropping in from above. */
  reset() {
    this.release();
    this.bodies.forEach((b, i) => {
      const [x, z, size] = START[i];
      b.position.set(x, size / 2 + 1.6 + i * 0.7, z);
      b.quaternion.set(0, 0, 0, 1);
      b.velocity.setZero();
      b.angularVelocity.setZero();
      b.wakeUp();
    });
    this.sync();
  }

  update(dt: number, arm: Arm, closed: boolean) {
    this.armBodies.sync(dt);
    if (closed && this.held < 0) this.grab(arm);
    else if (!closed && this.held >= 0) this.release();
    this.world.step(1 / 120, Math.min(dt, 0.05), 6);
    this.bodies.forEach((b, i) => {
      if (b.position.y < -4) this.respawn(i);
    });
    this.sync();
  }

  /** Lock the nearest cube between the fingertips to the palm. */
  private grab(arm: Arm) {
    const tip = arm.tip;
    let best = -1;
    let bestD = 0.75;
    this.bodies.forEach((b, i) => {
      // z counts for less: the pointer moves in one plane, and cubes sit a little in front of it.
      const d = Math.hypot(
        b.position.x - tip.x,
        (b.position.z - tip.z) * 0.5,
        b.position.y - tip.y - 0.12,
      );
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best < 0) return;
    const b = this.bodies[best];
    const size = START[best][2];
    // Seat the cube between the fingers, turned to match the gripper, then lock it there.
    b.position.set(tip.x, tip.y + size / 2 - 0.12, tip.z);
    b.quaternion.copy(new CQuat().setFromAxisAngle(new Vec3(0, 1, 0), arm.yaw) as CQuat);
    b.velocity.setZero();
    b.angularVelocity.setZero();
    b.collisionFilterMask = GROUP.CUBE | GROUP.ENV; // it sits inside the arm's fingers
    b.allowSleep = false; // a sleeping body would ignore the arm carrying it
    b.wakeUp();
    this.lock = new LockConstraint(this.armBodies.palm, b);
    this.world.addConstraint(this.lock);
    this.held = best;
  }

  private release() {
    if (this.held < 0) return;
    if (this.lock) this.world.removeConstraint(this.lock);
    this.lock = null;
    const b = this.bodies[this.held];
    b.collisionFilterMask = GROUP.CUBE | GROUP.ARM | GROUP.ENV;
    b.allowSleep = true;
    b.wakeUp();
    this.held = -1;
  }

  private respawn(i: number) {
    if (this.held === i) this.release();
    const [x, z, size] = START[i];
    const b = this.bodies[i];
    b.position.set(x, size / 2 + 2, z);
    b.velocity.setZero();
    b.angularVelocity.setZero();
    b.wakeUp();
  }

  private sync() {
    this.bodies.forEach((b, i) => {
      this.meshes[i].position.set(b.position.x, b.position.y, b.position.z);
      this.meshes[i].quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    });
  }
}
