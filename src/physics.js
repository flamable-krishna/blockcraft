import { PLAYER_RADIUS, PLAYER_HEIGHT, isSolid, clamp } from './constants.js';

// Axis-aligned bounding box collision against voxel world
export function collides(world, x, y, z, radius = PLAYER_RADIUS, height = PLAYER_HEIGHT) {
  const minX = Math.floor(x - radius);
  const maxX = Math.floor(x + radius);
  const minY = Math.floor(y);
  const maxY = Math.floor(y + height - 0.001);
  const minZ = Math.floor(z - radius);
  const maxZ = Math.floor(z + radius);
  for (let by = minY; by <= maxY; by++) {
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let bx = minX; bx <= maxX; bx++) {
        if (isSolid(world.getBlock(bx, by, bz))) return true;
      }
    }
  }
  return false;
}

export function moveWithCollision(world, pos, vel, dt, radius = PLAYER_RADIUS, height = PLAYER_HEIGHT) {
  let onGround = false;
  // X
  const nx = pos.x + vel.x * dt;
  if (!collides(world, nx, pos.y, pos.z, radius, height)) pos.x = nx;
  else vel.x = 0;

  // Z
  const nz = pos.z + vel.z * dt;
  if (!collides(world, pos.x, pos.y, nz, radius, height)) pos.z = nz;
  else vel.z = 0;

  // Y
  const ny = pos.y + vel.y * dt;
  if (!collides(world, pos.x, ny, pos.z, radius, height)) {
    pos.y = ny;
  } else {
    if (vel.y < 0) {
      onGround = true;
      // step to surface
      pos.y = Math.floor(ny) + 1.001;
    } else if (vel.y > 0) {
      pos.y = Math.ceil(ny + height) - height - 0.002;
    }
    vel.y = 0;
  }

  // ground probe
  if (!onGround && collides(world, pos.x, pos.y - 0.06, pos.z, radius, height)) onGround = true;

  // World bounds clamp
  pos.x = clamp(pos.x, radius + 1.5, world.size - radius - 1.5);
  pos.z = clamp(pos.z, radius + 1.5, world.size - radius - 1.5);
  pos.y = clamp(pos.y, 1, world.height + 40);
  return onGround;
}

// Voxel DDA raycast. Returns { x, y, z, nx, ny, nz, dist, block } or null
export function raycastVoxel(world, origin, dir, maxDist = 5) {
  let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;
  const tDeltaX = dir.x !== 0 ? Math.abs(1 / dir.x) : Infinity;
  const tDeltaY = dir.y !== 0 ? Math.abs(1 / dir.y) : Infinity;
  const tDeltaZ = dir.z !== 0 ? Math.abs(1 / dir.z) : Infinity;
  let tMaxX = dir.x !== 0 ? ((dir.x > 0 ? (x + 1 - origin.x) : (origin.x - x)) * tDeltaX) : Infinity;
  let tMaxY = dir.y !== 0 ? ((dir.y > 0 ? (y + 1 - origin.y) : (origin.y - y)) * tDeltaY) : Infinity;
  let tMaxZ = dir.z !== 0 ? ((dir.z > 0 ? (z + 1 - origin.z) : (origin.z - z)) * tDeltaZ) : Infinity;
  let nx = 0, ny = 0, nz = 0, dist = 0;

  for (let i = 0; i < 128 && dist <= maxDist; i++) {
    const b = world.getBlock(x, y, z);
    if (b !== 0 && b !== 7) { // skip air and water
      return { x, y, z, nx, ny, nz, dist, block: b };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      dist = tMaxX; tMaxX += tDeltaX; x += stepX; nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      dist = tMaxY; tMaxY += tDeltaY; y += stepY; nx = 0; ny = -stepY; nz = 0;
    } else {
      dist = tMaxZ; tMaxZ += tDeltaZ; z += stepZ; nx = 0; ny = 0; nz = -stepZ;
    }
  }
  return null;
}
