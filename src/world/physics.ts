/**
 * The island as a physics world (cannon-es). The craft is a rigid body held up
 * by four sprung hover pads, so it has weight, bounces over bumps, leans in
 * turns, catches air off ramps and can be knocked about. The sea counts as a
 * floor, since it is a hover craft. No GPU needed, so it can be tested in Node.
 */
import * as CANNON from 'cannon-es';
import type { Craft, DriveInput } from './drive';

export interface PhysicsIsland {
  heightAt(x: number, z: number): number;
  half: number;
  limit: number;
}

export interface Solid { x: number; z: number; r: number; h: number; y: number }

export interface PhysicsCraft {
  world: CANNON.World;
  chassis: CANNON.Body;
  vehicle: CANNON.RaycastVehicle;
  /** Step the world and copy the result into the plain craft state. */
  step(input: DriveInput, dt: number): void;
  /** Put the craft back on its feet at a spot. */
  reset(x: number, z: number, heading: number, lift?: number): void;
  /** A small hop, if the pads are touching something. */
  hop(): boolean;
  grounded(): boolean;
  /** How hard the craft hit something on the last step, 0 when nothing. */
  impact: number;
  /** Seconds since the pads last touched anything. */
  air: number;
  /** Set when the craft has just landed after this many seconds in the air. */
  landedAfter: number;
  craft: Craft;
}

const SEA_FLOOR = -0.05;
export const PAD_REST = 0.5;

/** Materials, so props can be slippery or grippy against the ground. */
export const groundMat = new CANNON.Material('ground');
export const propMat = new CANNON.Material('prop');
const chassisMat = new CANNON.Material('chassis');

export function createPhysics(island: PhysicsIsland, solids: Solid[], start: { x: number; z: number; heading: number }): PhysicsCraft {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -16, 0) });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = true;
  (world.solver as CANNON.GSSolver).iterations = 8;
  world.addContactMaterial(new CANNON.ContactMaterial(groundMat, propMat, { friction: 0.35, restitution: 0.15 }));
  world.addContactMaterial(new CANNON.ContactMaterial(propMat, propMat, { friction: 0.3, restitution: 0.2 }));
  world.addContactMaterial(new CANNON.ContactMaterial(chassisMat, propMat, { friction: 0.05, restitution: 0.3 }));
  world.addContactMaterial(new CANNON.ContactMaterial(chassisMat, groundMat, { friction: 0.02, restitution: 0.1 }));

  // Ground: the height map, with the sea flattened into a floor.
  const es = 1;
  const n = Math.round((island.half * 2) / es) + 1;
  const data: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    for (let j = 0; j < n; j++) row.push(Math.max(SEA_FLOOR, island.heightAt(-island.half + i * es, island.half - j * es)));
    data.push(row);
  }
  const ground = new CANNON.Body({ mass: 0, material: groundMat });
  ground.addShape(new CANNON.Heightfield(data, { elementSize: es }));
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  ground.position.set(-island.half, 0, island.half);
  world.addBody(ground);

  // Landmarks and tree trunks: fixed posts.
  for (const s of solids) {
    const b = new CANNON.Body({ mass: 0, material: groundMat });
    b.addShape(new CANNON.Cylinder(s.r, s.r, s.h, 10));
    b.position.set(s.x, s.y + s.h / 2, s.z);
    world.addBody(b);
  }

  // The craft: a box body on four pads.
  const chassis = new CANNON.Body({ mass: 40, material: chassisMat, angularDamping: 0.45, linearDamping: 0.05 });
  chassis.addShape(new CANNON.Box(new CANNON.Vec3(0.5, 0.16, 0.72)), new CANNON.Vec3(0, 0.02, 0));
  chassis.allowSleep = false;
  world.addBody(chassis);

  const vehicle = new CANNON.RaycastVehicle({ chassisBody: chassis, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 });
  const pad = {
    radius: 0.22,
    directionLocal: new CANNON.Vec3(0, -1, 0),
    axleLocal: new CANNON.Vec3(-1, 0, 0),
    suspensionStiffness: 38,
    suspensionRestLength: PAD_REST,
    frictionSlip: 2.2,
    dampingRelaxation: 2.6,
    dampingCompression: 4.2,
    maxSuspensionForce: 100000,
    rollInfluence: 0.03,
    maxSuspensionTravel: 0.4,
    customSlidingRotationalSpeed: -30,
    useCustomSlidingRotationalSpeed: true,
    chassisConnectionPointLocal: new CANNON.Vec3(),
  };
  // front left, front right, back left, back right
  for (const [x, z] of [[0.46, 0.55], [-0.46, 0.55], [0.46, -0.55], [-0.46, -0.55]]) {
    pad.chassisConnectionPointLocal = new CANNON.Vec3(x, -0.05, z);
    vehicle.addWheel({ ...pad });
  }
  vehicle.addToWorld(world);

  const craft: Craft = {
    x: start.x, z: start.z, y: 0, heading: start.heading, vx: 0, vz: 0, vy: 0, bank: 0, pitch: 0,
    throttle: 0, steer: 0, boost: 0, slip: 0, odometer: 0,
  };

  const approach = (cur: number, want: number, rate: number, dt: number) => cur + (want - cur) * (1 - Math.exp(-rate * dt));
  const fwd = new CANNON.Vec3(), up = new CANNON.Vec3(), right = new CANNON.Vec3();
  const tmp = new CANNON.Vec3();
  let lastV = new CANNON.Vec3();
  let flippedFor = 0;

  function reset(x: number, z: number, heading: number, lift = 0) {
    const y = Math.max(SEA_FLOOR, island.heightAt(x, z)) + 0.9 + lift;
    chassis.position.set(x, y, z);
    chassis.quaternion.setFromEuler(0, heading, 0);
    chassis.velocity.setZero();
    chassis.angularVelocity.setZero();
    lastV.setZero();
  }
  reset(start.x, start.z, start.heading);

  const grounded = () => vehicle.wheelInfos.some((w) => w.isInContact);

  const pc: PhysicsCraft = {
    world, chassis, vehicle, craft, impact: 0, air: 0, landedAfter: 0, grounded, reset,
    hop() {
      if (!grounded()) return false;
      chassis.applyImpulse(new CANNON.Vec3(0, chassis.mass * 6.5, 0));
      return true;
    },
    step(input, dt) {
      const c = craft;
      c.throttle = approach(c.throttle, input.throttle, input.throttle === 0 ? 6 : 8, dt);
      c.steer = approach(c.steer, input.steer, input.steer === 0 ? 12 : 9, dt);
      c.boost = approach(c.boost, input.boost && input.throttle > 0 ? 1 : 0, 4, dt);

      chassis.quaternion.vmult(tmp.set(0, 0, 1), fwd);
      chassis.quaternion.vmult(tmp.set(0, 1, 0), up);
      chassis.quaternion.vmult(tmp.set(1, 0, 0), right);
      const v = chassis.velocity;
      const speed = v.x * fwd.x + v.y * fwd.y + v.z * fwd.z;
      const abs = Math.abs(speed);

      // Engine on all four pads. Less push once near top speed, so it levels off.
      const top = 14 + 9 * c.boost;
      const room = Math.max(0, 1 - Math.max(0, speed * Math.sign(c.throttle || 1)) / top);
      // Thrust comes from the engines at the back, through the centre of the body,
      // so it pushes the craft along without lifting the nose.
      const force = (900 + 700 * c.boost) * c.throttle * (c.throttle < 0 ? 0.6 : 1) * (0.2 + 0.8 * room);
      const onGround = grounded() ? 1 : 0.25;
      chassis.applyForce(new CANNON.Vec3(fwd.x * force * onGround, 0, fwd.z * force * onGround));

      // Steer the front pads; the back pads steer a little the other way, so it turns tight.
      const lock = 0.55 * (1 - 0.45 * Math.min(1, abs / 18));
      const s = -c.steer * lock;
      vehicle.setSteeringValue(s, 0); vehicle.setSteeringValue(s, 1);
      vehicle.setSteeringValue(-s * 0.35, 2); vehicle.setSteeringValue(-s * 0.35, 3);

      // Loosen the back grip in hard fast turns, so it drifts.
      const drift = Math.abs(c.steer) * Math.min(1, Math.max(0, (abs - 6) / 8)) * (0.7 + 0.3 * c.boost);
      for (let i = 0; i < 4; i++) vehicle.wheelInfos[i].frictionSlip = i < 2 ? 2.4 : 2.4 - 1.5 * drift;

      // Let go of the stick and it settles rather than sliding forever.
      const brake = input.throttle === 0 ? 1.2 : 0;
      for (let i = 0; i < 4; i++) vehicle.setBrake(brake, i);

      // A gentle hand keeps it upright in the air, like a gyro.
      if (!grounded()) {
        chassis.angularVelocity.x *= 0.985; chassis.angularVelocity.z *= 0.985;
        // Steering in the air turns it a little, which feels good on jumps.
        chassis.angularVelocity.y += -c.steer * 2.5 * dt;
      }
      // Keep inside the map: a soft wall past the limit.
      const r = Math.hypot(chassis.position.x, chassis.position.z);
      if (r > island.limit) {
        const nx = chassis.position.x / r, nz = chassis.position.z / r;
        const push = (r - island.limit) * 1600 + 200;
        chassis.applyForce(new CANNON.Vec3(-nx * push, 0, -nz * push));
        const vn = v.x * nx + v.z * nz;
        if (vn > 0) { v.x -= nx * vn * 0.3; v.z -= nz * vn * 0.3; }
      }

      lastV = v.clone();
      world.step(1 / 60, dt, 4);
      const dv = Math.hypot(v.x - lastV.x, v.y - lastV.y, v.z - lastV.z);
      pc.impact = dv > 4 ? Math.min(1, (dv - 4) / 10) : 0;

      // Time in the air, for jump challenges.
      pc.landedAfter = 0;
      if (grounded()) { if (pc.air > 0.25) pc.landedAfter = pc.air; pc.air = 0; } else pc.air += dt;

      // Upside down or on its side for a moment: flip back onto its pads.
      if (up.y < 0.3) flippedFor += dt; else flippedFor = 0;
      if (flippedFor > 1.4) { flippedFor = 0; reset(chassis.position.x, chassis.position.z, Math.atan2(fwd.x, fwd.z)); }
      if (chassis.position.y < -6) reset(0, 4.5, 0);

      // Copy into the plain craft state the rest of the island reads.
      const p = chassis.position;
      c.x = p.x; c.y = p.y; c.z = p.z;
      c.vx = v.x; c.vz = v.z; c.vy = v.y;
      c.heading = Math.atan2(fwd.x, fwd.z);
      const fh = Math.hypot(fwd.x, fwd.z) || 1;
      c.pitch = -Math.atan2(fwd.y, fh);
      c.bank = Math.atan2(-right.y, up.y);
      c.slip = v.x * Math.cos(c.heading) - v.z * Math.sin(c.heading);
      c.odometer += Math.hypot(v.x, v.z) * dt;
    },
  };
  pc.step({ throttle: 0, steer: 0, boost: false }, 0);
  return pc;
}
