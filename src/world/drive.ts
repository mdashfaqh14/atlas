/**
 * How the survey craft moves. A hover craft, not a car: it can turn on the spot,
 * slides a little, slows going uphill and speeds up going down, and floats over
 * the sea up to the edge of the map. Pure maths so it can be tested without a GPU.
 */

export interface DriveInput {
  /** -1 back, 1 forward. */
  throttle: number;
  /** -1 left, 1 right. */
  steer: number;
  boost: boolean;
}

export interface Craft {
  x: number; z: number; y: number;
  /** Facing angle in radians. Forward is (sin h, cos h) in x and z. */
  heading: number;
  /** Velocity in x and z. */
  vx: number; vz: number;
  vy: number;
  bank: number;
  pitch: number;
  /** Eased controls, so keys feel like a stick and nothing snaps. */
  throttle: number; steer: number; boost: number;
  /** Sideways speed while sliding, for dust and camera swing. */
  slip: number;
  /** Distance travelled, for dropping trail marks. */
  odometer: number;
}

export interface Obstacle { x: number; z: number; r: number }

export interface World {
  heightAt(x: number, z: number): number;
  limit: number;
  sea: number;
  obstacles: Obstacle[];
}

// Tuned for a short island: about 14 units a second flat out, 23 on boost,
// so the far shore is five or six seconds away rather than twelve.
const ACCEL = 20, BOOST = 34, DRAG = 1.45, TURN = 2.9, GRAVITY = 4.2;
/** Grip when driving straight, and when sliding through a fast hard turn. */
const GRIP = 5, DRIFT_GRIP = 1.1;
export const HOVER = 0.55;
export const TOP_SPEED = ACCEL / DRAG;
export const BOOST_SPEED = BOOST / DRAG;

export function createCraft(x: number, z: number, heading: number, world: World): Craft {
  const y = Math.max(world.heightAt(x, z), world.sea) + HOVER;
  return { x, z, y, heading, vx: 0, vz: 0, vy: 0, bank: 0, pitch: 0, throttle: 0, steer: 0, boost: 0, slip: 0, odometer: 0 };
}

export function forwardSpeed(c: Craft): number {
  return c.vx * Math.sin(c.heading) + c.vz * Math.cos(c.heading);
}

const approach = (cur: number, want: number, rate: number, dt: number) => cur + (want - cur) * (1 - Math.exp(-rate * dt));
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function stepCraft(c: Craft, input: DriveInput, world: World, dt: number): void {
  // Controls ease in quickly and let go a little faster, like a thumb on a stick.
  c.throttle = approach(c.throttle, input.throttle, input.throttle === 0 ? 6 : 8, dt);
  c.steer = approach(c.steer, input.steer, input.steer === 0 ? 12 : 9, dt);
  c.boost = approach(c.boost, input.boost && input.throttle > 0 ? 1 : 0, 4, dt);

  const speed = forwardSpeed(c);
  const abs = Math.abs(speed);

  // Turn: possible on the spot, sharpest at middle speeds, a touch wider flat out.
  const turnScale = (0.6 + 0.4 * Math.min(1, abs / 5)) * (1 - 0.22 * smooth(10, 24, abs));
  const dir = speed < -0.3 ? -1 : 1;
  c.heading -= c.steer * TURN * turnScale * dir * dt;

  // Thrust along the nose; backing up is slower.
  const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
  const thrust = (ACCEL + (BOOST - ACCEL) * c.boost) * (c.throttle < 0 ? 0.6 : 1) * c.throttle;
  c.vx += fx * thrust * dt;
  c.vz += fz * thrust * dt;

  // Gravity along the slope: hills slow you, but never stop you dead.
  const e = 0.4;
  const h = world.heightAt(c.x, c.z);
  const gx = (world.heightAt(c.x + e, c.z) - world.heightAt(c.x - e, c.z)) / (2 * e);
  const gz = (world.heightAt(c.x, c.z + e) - world.heightAt(c.x, c.z - e)) / (2 * e);
  const overSea = h < world.sea;
  if (!overSea) { c.vx -= gx * GRAVITY * dt; c.vz -= gz * GRAVITY * dt; }

  // Drag, and grip that turns sideways slide back into forward motion.
  // A hard turn at speed loosens the grip, so the craft drifts through it.
  const drag = Math.exp(-DRAG * dt);
  c.vx *= drag; c.vz *= drag;
  const along = c.vx * fx + c.vz * fz;
  const sx = c.vx - fx * along, sz = c.vz - fz * along;
  const sliding = Math.abs(c.steer) * smooth(6, 14, abs) * (0.75 + 0.25 * c.boost);
  const grip = 1 - Math.exp(-(GRIP - (GRIP - DRIFT_GRIP) * sliding) * dt);
  c.vx -= sx * grip; c.vz -= sz * grip;
  // Which side the slide goes to: positive is to the craft's right.
  c.slip = sx * -fz + sz * fx;

  // Move, then push out of landmarks and keep inside the map.
  c.x += c.vx * dt; c.z += c.vz * dt;
  for (const o of world.obstacles) {
    const dx = c.x - o.x, dz = c.z - o.z;
    const d = Math.hypot(dx, dz), min = o.r + 0.5;
    if (d < min && d > 1e-4) {
      const nx = dx / d, nz = dz / d;
      c.x = o.x + nx * min; c.z = o.z + nz * min;
      const vn = c.vx * nx + c.vz * nz;
      if (vn < 0) { c.vx -= nx * vn * 1.4; c.vz -= nz * vn * 1.4; }
    }
  }
  const r = Math.hypot(c.x, c.z);
  if (r > world.limit) {
    const nx = c.x / r, nz = c.z / r;
    c.x = nx * world.limit; c.z = nz * world.limit;
    const vn = c.vx * nx + c.vz * nz;
    if (vn > 0) { c.vx -= nx * vn * 1.5; c.vz -= nz * vn * 1.5; }
  }
  c.odometer += Math.hypot(c.vx, c.vz) * dt;

  // Float: a spring toward a hover height over the ground or the sea, a touch
  // lower at speed so it reads as pressing into the air.
  const ground = Math.max(world.heightAt(c.x, c.z), world.sea);
  const target = ground + HOVER - 0.08 * smooth(4, 20, abs);
  c.vy += ((target - c.y) * 70 - c.vy * 12) * dt;
  c.y += c.vy * dt;
  if (c.y < ground + 0.18) { c.y = ground + 0.18; c.vy = Math.max(0, c.vy); }

  // Lean into turns and slides, tilt with the slope, dip the nose under thrust.
  const s = forwardSpeed(c);
  const bankTarget = -c.steer * Math.min(1, Math.abs(s) / 6) * 0.42 + c.slip * 0.03;
  const pitchTarget = (overSea ? 0 : Math.atan(gx * fx + gz * fz) * 0.8)
    - c.throttle * (0.07 + 0.06 * c.boost) + Math.max(0, -c.throttle) * 0.02;
  const ease = 1 - Math.exp(-7 * dt);
  c.bank += (Math.max(-0.6, Math.min(0.6, bankTarget)) - c.bank) * ease;
  c.pitch += (pitchTarget - c.pitch) * ease;
}

/**
 * Steering toward a direction on screen, for the touch stick: the stick says
 * where to go, not which way to turn. amount is how far the stick is pushed.
 */
export function steerToHeading(c: Craft, want: number, amount: number): DriveInput {
  let diff = want - c.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const steer = Math.max(-1, Math.min(1, -diff * 2.4));
  const facing = Math.max(0, Math.cos(diff));
  const throttle = Math.abs(diff) > 2.3 ? 0.1 : amount * (0.25 + 0.75 * facing);
  return { throttle, steer, boost: amount > 0.94 && Math.abs(diff) < 0.5 };
}

/** Steering toward a point, for click or tap to travel. Returns null once there. */
export function steerToward(c: Craft, tx: number, tz: number): DriveInput | null {
  const dx = tx - c.x, dz = tz - c.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1.6) return null;
  const want = Math.atan2(dx, dz);
  let diff = want - c.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const steer = Math.max(-1, Math.min(1, -diff * 2.2));
  const throttle = Math.abs(diff) > 1.4 ? 0.15 : Math.min(1, dist / 8);
  return { throttle, steer, boost: false };
}
