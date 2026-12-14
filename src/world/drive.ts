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

const ACCEL = 14, BOOST = 24, DRAG = 1.9, GRIP = 5.5, TURN = 2.6, GRAVITY = 7.5;
export const HOVER = 0.55;

export function createCraft(x: number, z: number, heading: number, world: World): Craft {
  const y = Math.max(world.heightAt(x, z), world.sea) + HOVER;
  return { x, z, y, heading, vx: 0, vz: 0, vy: 0, bank: 0, pitch: 0, odometer: 0 };
}

export function forwardSpeed(c: Craft): number {
  return c.vx * Math.sin(c.heading) + c.vz * Math.cos(c.heading);
}

export function stepCraft(c: Craft, input: DriveInput, world: World, dt: number): void {
  const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
  const speed = forwardSpeed(c);

  // Turn: always possible, sharper at speed, reversed when backing up.
  const turnScale = 0.45 + 0.55 * Math.min(1, Math.abs(speed) / 5);
  const dir = speed < -0.3 ? -1 : 1;
  c.heading -= input.steer * TURN * turnScale * dir * dt;

  // Thrust along the nose; backing up is slower.
  const thrust = (input.boost ? BOOST : ACCEL) * (input.throttle < 0 ? 0.55 : 1) * input.throttle;
  c.vx += fx * thrust * dt;
  c.vz += fz * thrust * dt;

  // Gravity along the slope.
  const e = 0.4;
  const h = world.heightAt(c.x, c.z);
  const gx = (world.heightAt(c.x + e, c.z) - world.heightAt(c.x - e, c.z)) / (2 * e);
  const gz = (world.heightAt(c.x, c.z + e) - world.heightAt(c.x, c.z - e)) / (2 * e);
  const overSea = h < world.sea;
  if (!overSea) { c.vx -= gx * GRAVITY * dt; c.vz -= gz * GRAVITY * dt; }

  // Drag, and grip that turns sideways slide back into forward motion.
  const drag = Math.exp(-DRAG * dt);
  c.vx *= drag; c.vz *= drag;
  const nfx = Math.sin(c.heading), nfz = Math.cos(c.heading);
  const along = c.vx * nfx + c.vz * nfz;
  const sx = c.vx - nfx * along, sz = c.vz - nfz * along;
  const grip = 1 - Math.exp(-GRIP * dt);
  c.vx -= sx * grip; c.vz -= sz * grip;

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
  const moved = Math.hypot(c.vx, c.vz) * dt;
  c.odometer += moved;

  // Float: a spring toward a hover height over the ground or the sea.
  const ground = Math.max(world.heightAt(c.x, c.z), world.sea);
  const target = ground + HOVER;
  c.vy += ((target - c.y) * 60 - c.vy * 11) * dt;
  c.y += c.vy * dt;
  if (c.y < ground + 0.18) { c.y = ground + 0.18; c.vy = Math.max(0, c.vy); }

  // Lean into turns and tilt with the slope, eased so it never snaps.
  const s = forwardSpeed(c);
  const bankTarget = -input.steer * Math.min(1, Math.abs(s) / 6) * 0.38;
  const pitchTarget = overSea ? 0 : Math.atan(gx * nfx + gz * nfz) * 0.8 - input.throttle * 0.05;
  const ease = 1 - Math.exp(-6 * dt);
  c.bank += (bankTarget - c.bank) * ease;
  c.pitch += (pitchTarget - c.pitch) * ease;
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
  const throttle = Math.abs(diff) > 1.4 ? 0.15 : Math.min(1, dist / 6);
  return { throttle, steer, boost: false };
}
