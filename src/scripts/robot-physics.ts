/**
 * Rigid-body physics for the robot scene, in the rig's own units (cannon-es).
 * The arm's parts are kinematic bodies: the arm decides where they go, and they shove
 * anything in the way. Cubes are dynamic bodies with mass, friction and bounce.
 */
import {
  Body,
  Box,
  ContactMaterial,
  GSSolver,
  Material,
  Quaternion as CQuat,
  Vec3,
  World,
} from 'cannon-es';
import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { ARM_Z, FINGER_HALF, H0, L1, L2, type Arm } from './robot-arm';

/** Collision groups: a cube held by the gripper skips ARM so it can sit between the fingers. */
export const GROUP = { CUBE: 1, ARM: 2, ENV: 4 };
export const GRAVITY = 22;
const MAX_ARM_SPEED = 60;
export const material = new Material('robot');

export function createWorld() {
  const world = new World({ gravity: new Vec3(0, -GRAVITY, 0) });
  world.allowSleep = true;
  (world.solver as GSSolver).iterations = 20;
  world.addContactMaterial(
    new ContactMaterial(material, material, {
      friction: 0.6,
      restitution: 0.18,
      contactEquationStiffness: 4e7,
      contactEquationRelaxation: 3,
    }),
  );
  const fixed = (half: Vec3, at: Vec3, group = GROUP.ENV) => {
    const b = new Body({ mass: 0, material, shape: new Box(half), position: at });
    b.collisionFilterGroup = group;
    b.collisionFilterMask = GROUP.CUBE;
    world.addBody(b);
    return b;
  };
  fixed(new Vec3(40, 2, 40), new Vec3(0, -2, 0)); // floor, thick so nothing tunnels through
  // Walls keep knocked cubes near the stage instead of rolling off forever.
  fixed(new Vec3(1, 6, 40), new Vec3(-7.2, 5, 0));
  fixed(new Vec3(1, 6, 40), new Vec3(7.2, 5, 0));
  fixed(new Vec3(40, 6, 1), new Vec3(0, 5, -5));
  fixed(new Vec3(40, 6, 1), new Vec3(0, 5, 3.4));
  // The arm's base: a plate and a column, solid but never moving.
  fixed(new Vec3(0.95, 0.15, 0.95), new Vec3(0, 0.15, ARM_Z), GROUP.ARM);
  fixed(new Vec3(0.55, H0 / 2, 0.55), new Vec3(0, H0 / 2, ARM_Z), GROUP.ARM);
  return world;
}

type Part = { body: Body; object: Object3D; offset: Vector3 };

const m4 = new Matrix4();
const inv = new Matrix4();
const mt = new Matrix4();
const pos = new Vector3();
const quat = new Quaternion();
const scl = new Vector3();

/** Solid bodies that follow the arm's meshes, with velocities set so they push cubes properly. */
export class ArmBodies {
  readonly parts: Part[] = [];
  /** The palm, which a gripped cube is locked to. */
  readonly palm: Body;
  private first = true;

  constructor(
    world: World,
    arm: Arm,
    private rig: Object3D,
  ) {
    const { upper, fore, wrist, fingers } = arm.parts;
    const add = (object: Object3D, offset: Vector3, half: Vec3) => {
      // Never asleep: a sleeping body ignores its velocity, so it would stop pushing cubes.
      const body = new Body({
        mass: 0,
        type: Body.KINEMATIC,
        material,
        shape: new Box(half),
        allowSleep: false,
      });
      body.collisionFilterGroup = GROUP.ARM;
      body.collisionFilterMask = GROUP.CUBE;
      world.addBody(body);
      this.parts.push({ body, object, offset });
      return body;
    };
    add(upper, new Vector3(L1 / 2, 0, 0), new Vec3(L1 / 2, 0.18, 0.15));
    add(fore, new Vector3(L2 / 2, 0, 0), new Vec3(L2 / 2, 0.15, 0.13));
    this.palm = add(wrist, new Vector3(0.3, 0, 0), new Vec3(0.25, 0.15, 0.31));
    for (const f of fingers) add(f, new Vector3(), new Vec3(0.21, 0.06, FINGER_HALF));
  }

  /** Move every body toward its mesh's pose over the coming `dt` seconds. */
  sync(dt: number) {
    this.rig.updateMatrixWorld(true);
    inv.copy(this.rig.matrixWorld).invert();
    for (const { body, object, offset } of this.parts) {
      m4.copy(inv).multiply(object.matrixWorld);
      m4.multiply(mt.makeTranslation(offset.x, offset.y, offset.z));
      m4.decompose(pos, quat, scl);
      if (this.first) {
        body.position.set(pos.x, pos.y, pos.z);
        body.quaternion.set(quat.x, quat.y, quat.z, quat.w);
        continue;
      }
      this.drive(body, pos, quat, Math.max(dt, 1 / 240));
    }
    this.first = false;
  }

  private drive(body: Body, p: Vector3, q: Quaternion, dt: number) {
    const v = new Vec3(
      (p.x - body.position.x) / dt,
      (p.y - body.position.y) / dt,
      (p.z - body.position.z) / dt,
    );
    const speed = v.length();
    if (speed > MAX_ARM_SPEED) v.scale(MAX_ARM_SPEED / speed, v);
    body.velocity.copy(v);
    // Angular velocity from the shortest rotation that takes the body to the target pose.
    const delta = new CQuat(q.x, q.y, q.z, q.w).mult(body.quaternion.inverse());
    const flip = delta.w < 0 ? -1 : 1;
    const sinHalf = Math.hypot(delta.x, delta.y, delta.z);
    if (sinHalf < 1e-6) return body.angularVelocity.set(0, 0, 0);
    const k = (2 * Math.atan2(sinHalf, delta.w * flip)) / (sinHalf * dt);
    body.angularVelocity.set(delta.x * flip * k, delta.y * flip * k, delta.z * flip * k);
  }
}
