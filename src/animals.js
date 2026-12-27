import * as THREE from 'three';
import { isSolid, WATER_LEVEL, clamp, randInt, choice } from './constants.js';

// Voxel-style low-poly creature builder
export function makeVoxelCreature(parts, bodyColor, accentColor = '#ffffff') {
  const group = new THREE.Group();
  const legMeshes = [];
  let head = null;

  const addBox = (w, h, d, x, y, z, color, tag = null) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshLambertMaterial({ color, flatShading: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (tag === 'leg') legMeshes.push(mesh);
    if (tag === 'head') head = mesh;
    return mesh;
  };

  for (const p of parts) {
    addBox(p.w, p.h, p.d, p.x, p.y, p.z, p.color || bodyColor, p.tag);
  }
  return { group, legMeshes, head };
}

export class Creature {
  constructor(world, x, y, z, config) {
    this.world = world;
    this.config = config; // { name, hostile, health, speed, damage, drops, color, ... }
    this.pos = new THREE.Vector3(x, y, z);
    this.vel = new THREE.Vector3();
    this.yaw = Math.random() * Math.PI * 2;
    this.health = config.health;
    this.maxHealth = config.health;
    this.onGround = false;
    this.dead = false;
    this.wanderTimer = 0;
    this.wanderAngle = this.yaw;
    this.animTime = Math.random() * 10;
    this.attackCooldown = 0;
    this.hurtFlash = 0;

    const built = buildCreatureMesh(config);
    this.group = built.group;
    this.legs = built.legs;
    this.head = built.head;
    this.group.position.copy(this.pos);
    world.scene.add(this.group);
  }

  get box() { return { r: this.config.radius || 0.45, h: this.config.height || 1.0 }; }

  collidesAt(x, y, z) {
    const r = this.box.r, h = this.box.h;
    for (let by = Math.floor(y); by <= Math.floor(y + h - 0.01); by++) {
      for (let bz = Math.floor(z - r); bz <= Math.floor(z + r); bz++) {
        for (let bx = Math.floor(x - r); bx <= Math.floor(x + r); bx++) {
          if (isSolid(this.world.getBlock(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  moveTowards(dx, dz, speed, dt) {
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    const vx = (dx / len) * speed;
    const vz = (dz / len) * speed;
    this.yaw = Math.atan2(-vx, -vz);
    const nx = this.pos.x + vx * dt;
    if (!this.collidesAt(nx, this.pos.y, this.pos.z) && nx > 2 && nx < this.world.size - 2) this.pos.x = nx;
    const nz = this.pos.z + vz * dt;
    if (!this.collidesAt(this.pos.x, this.pos.y, nz) && nz > 2 && nz < this.world.size - 2) this.pos.z = nz;
  }

  physics(dt) {
    this.vel.y -= 26 * dt;
    const ny = this.pos.y + this.vel.y * dt;
    if (!this.collidesAt(this.pos.x, ny, this.pos.z)) {
      this.pos.y = ny;
      this.onGround = false;
    } else {
      if (this.vel.y < 0) {
        this.pos.y = Math.floor(ny) + 1.001;
        this.onGround = true;
      }
      this.vel.y = 0;
    }
    if (this.pos.y < 1) { this.dead = true; }
  }

  update(dt, game) {
    if (this.dead) return;
    this.animTime += dt;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);

    const player = game.player;
    const dist = this.pos.distanceTo(player.pos);

    if (this.config.hostile) {
      // Only aggressive at night or in caves, or if provoked
      const aggressive = game.isNight() || this.pos.y < WATER_LEVEL || this.provoked;
      if (aggressive && !game.player.dead && dist < 16 && game.mode === 'survival') {
        this.moveTowards(player.pos.x - this.pos.x, player.pos.z - this.pos.z, this.config.speed, dt);
        if (dist < 1.6 && this.attackCooldown <= 0) {
          player.damage(this.config.damage, `slain by ${this.config.name}`);
          this.attackCooldown = 1.3;
          game.audio.play('hurt');
          const kb = new THREE.Vector3(player.pos.x - this.pos.x, 0, player.pos.z - this.pos.z).normalize().multiplyScalar(5);
          player.vel.add(kb);
        }
      } else {
        this.wander(dt);
      }
    } else {
      // Passive animals flee when hit
      if (this.provoked && dist < 10 && !game.player.dead) {
        this.moveTowards(this.pos.x - player.pos.x, this.pos.z - player.pos.z, this.config.speed * 1.4, dt);
      } else {
        this.wander(dt);
      }
    }

    this.physics(dt);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;

    // Leg animation
    const moving = Math.abs(this.vel.y) > 0.1 || this.isMoving;
    const swing = moving ? Math.sin(this.animTime * 9) * 0.5 : 0;
    this.legs.forEach((leg, i) => { leg.rotation.x = (i % 2 === 0 ? swing : -swing); });

    // Hurt flash
    this.group.traverse(o => {
      if (o.isMesh && o.material && o.material.emissive) {
        o.material.emissive.setHex(this.hurtFlash > 0 ? 0x881111 : 0x000000);
      }
    });
  }

  wander(dt) {
    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) {
      this.wanderTimer = 2 + Math.random() * 4;
      this.wanderAngle = Math.random() * Math.PI * 2;
      this.isMoving = Math.random() < 0.7;
    }
    if (this.isMoving) {
      const dx = -Math.sin(this.wanderAngle), dz = -Math.cos(this.wanderAngle);
      this.moveTowards(dx, dz, this.config.speed * 0.5, dt);
    } else {
      this.isMoving = false;
    }
  }

  damage(amount, game, knockDir = null) {
    if (this.dead) return;
    this.health -= amount;
    this.hurtFlash = 0.25;
    this.provoked = true;
    game.audio.play('hit');
    if (knockDir) this.pos.addScaledVector(knockDir, 0.25);
    if (this.health <= 0) this.die(game);
  }

  die(game) {
    if (this.dead) return;
    this.dead = true;
    this.world.scene.remove(this.group);
    this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    // Drops
    for (const drop of (this.config.drops || [])) {
      if (Math.random() < (drop.chance ?? 1)) {
        const count = randInt(drop.min ?? 1, drop.max ?? drop.min ?? 1);
        game.dropItem(drop.id, count, this.pos);
      }
    }
  }

  serialize() {
    return { type: this.config.key, pos: [this.pos.x, this.pos.y, this.pos.z], health: this.health, yaw: this.yaw };
  }

  destroy() {
    this.world.scene.remove(this.group);
    this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }
}

function buildCreatureMesh(cfg) {
  const c = cfg.color;
  const dark = cfg.accent || '#3a2c20';
  let parts;
  switch (cfg.key) {
    case 'cow':
      parts = [
        { w: 0.9, h: 0.75, d: 1.3, x: 0, y: 0.95, z: 0, color: c },
        { w: 0.55, h: 0.55, d: 0.5, x: 0, y: 1.25, z: -0.8, color: c, tag: 'head' },
        { w: 0.12, h: 0.14, d: 0.12, x: -0.32, y: 1.55, z: -0.8, color: '#e8e0cf' },
        { w: 0.12, h: 0.14, d: 0.12, x: 0.32, y: 1.55, z: -0.8, color: '#e8e0cf' },
        { w: 0.18, h: 0.45, d: 0.18, x: -0.3, y: 0.25, z: -0.45, color: dark, tag: 'leg' },
        { w: 0.18, h: 0.45, d: 0.18, x: 0.3, y: 0.25, z: -0.45, color: dark, tag: 'leg' },
        { w: 0.18, h: 0.45, d: 0.18, x: -0.3, y: 0.25, z: 0.45, color: dark, tag: 'leg' },
        { w: 0.18, h: 0.45, d: 0.18, x: 0.3, y: 0.25, z: 0.45, color: dark, tag: 'leg' },
      ];
      break;
    case 'sheep':
      parts = [
        { w: 0.85, h: 0.8, d: 1.1, x: 0, y: 0.9, z: 0, color: c },
        { w: 0.45, h: 0.45, d: 0.45, x: 0, y: 1.05, z: -0.7, color: '#d8c4a8', tag: 'head' },
        { w: 0.16, h: 0.42, d: 0.16, x: -0.26, y: 0.22, z: -0.35, color: '#c8a884', tag: 'leg' },
        { w: 0.16, h: 0.42, d: 0.16, x: 0.26, y: 0.22, z: -0.35, color: '#c8a884', tag: 'leg' },
        { w: 0.16, h: 0.42, d: 0.16, x: -0.26, y: 0.22, z: 0.35, color: '#c8a884', tag: 'leg' },
        { w: 0.16, h: 0.42, d: 0.16, x: 0.26, y: 0.22, z: 0.35, color: '#c8a884', tag: 'leg' },
      ];
      break;
    case 'pig':
      parts = [
        { w: 0.8, h: 0.65, d: 1.05, x: 0, y: 0.7, z: 0, color: c },
        { w: 0.5, h: 0.45, d: 0.45, x: 0, y: 0.85, z: -0.65, color: c, tag: 'head' },
        { w: 0.22, h: 0.14, d: 0.1, x: 0, y: 0.78, z: -0.9, color: '#c87a86' },
        { w: 0.16, h: 0.35, d: 0.16, x: -0.25, y: 0.2, z: -0.35, color: c, tag: 'leg' },
        { w: 0.16, h: 0.35, d: 0.16, x: 0.25, y: 0.2, z: -0.35, color: c, tag: 'leg' },
        { w: 0.16, h: 0.35, d: 0.16, x: -0.25, y: 0.2, z: 0.35, color: c, tag: 'leg' },
        { w: 0.16, h: 0.35, d: 0.16, x: 0.25, y: 0.2, z: 0.35, color: c, tag: 'leg' },
      ];
      break;
    case 'chicken':
      parts = [
        { w: 0.45, h: 0.42, d: 0.55, x: 0, y: 0.45, z: 0, color: c },
        { w: 0.3, h: 0.3, d: 0.28, x: 0, y: 0.75, z: -0.28, color: c, tag: 'head' },
        { w: 0.12, h: 0.08, d: 0.12, x: 0, y: 0.68, z: -0.46, color: '#f0b840' },
        { w: 0.14, h: 0.08, d: 0.2, x: 0, y: 0.93, z: -0.32, color: '#e04a3a' },
        { w: 0.08, h: 0.22, d: 0.08, x: -0.12, y: 0.12, z: 0.05, color: '#e8a830', tag: 'leg' },
        { w: 0.08, h: 0.22, d: 0.08, x: 0.12, y: 0.12, z: 0.05, color: '#e8a830', tag: 'leg' },
      ];
      break;
    default:
      parts = [
        { w: 0.8, h: 0.9, d: 0.8, x: 0, y: 0.5, z: 0, color: c },
        { w: 0.6, h: 0.5, d: 0.6, x: 0, y: 1.15, z: 0, color: cfg.accent || c, tag: 'head' },
        { w: 0.2, h: 0.45, d: 0.2, x: -0.25, y: 0.2, z: 0, color: dark, tag: 'leg' },
        { w: 0.2, h: 0.45, d: 0.2, x: 0.25, y: 0.2, z: 0, color: dark, tag: 'leg' },
      ];
  }
  const built = makeVoxelCreature(parts, c);
  return { group: built.group, legs: built.legMeshes, head: built.head };
}

export const ANIMAL_CONFIGS = {
  cow: { key: 'cow', name: 'Cow', hostile: false, health: 10, speed: 2.0, damage: 0, color: '#7a5a44', accent: '#4a3528', height: 1.5, radius: 0.45, drops: [{ id: 'raw_meat', min: 1, max: 3 }] },
  sheep:{ key: 'sheep', name: 'Sheep', hostile: false, health: 8, speed: 2.1, damage: 0, color: '#ecece6', accent: '#c8a884', height: 1.3, radius: 0.4, drops: [{ id: 'raw_meat', min: 1, max: 2 }] },
  pig: { key: 'pig', name: 'Pig', hostile: false, health: 10, speed: 2.2, damage: 0, color: '#e0a0a8', accent: '#b87a82', height: 1.1, radius: 0.4, drops: [{ id: 'raw_meat', min: 1, max: 3 }] },
  chicken:{ key: 'chicken', name: 'Chicken', hostile: false, health: 4, speed: 2.4, damage: 0, color: '#f2f0e8', accent: '#e8a830', height: 0.95, radius: 0.28, drops: [{ id: 'raw_meat', min: 1, max: 1, chance: 0.6 }] },
};

export class AnimalManager {
  constructor(world, scene) {
    this.world = world;
    this.scene = scene;
    this.creatures = [];
  }

  spawnInitial() {
    const keys = Object.keys(ANIMAL_CONFIGS);
    let spawned = 0;
    for (let i = 0; i < 80 && spawned < 12; i++) {
      const key = choice(keys);
      const x = 6 + Math.floor(Math.random() * (this.world.size - 12));
      const z = 6 + Math.floor(Math.random() * (this.world.size - 12));
      const h = this.world.getHeight(x, z);
      if (h <= WATER_LEVEL + 1 || this.world.getBlock(x, h, z) !== 1) continue;
      if (this.world.getBlock(x, h + 1, z) !== 0) continue;
      this.spawn(key, x + 0.5, h + 1.05, z + 0.5);
      spawned++;
    }
  }

  spawn(key, x, y, z) {
    const cfg = ANIMAL_CONFIGS[key];
    if (!cfg) return null;
    const c = new Creature(this.world, x, y, z, cfg);
    this.creatures.push(c);
    return c;
  }

  update(dt, game) {
    for (let i = this.creatures.length - 1; i >= 0; i--) {
      const c = this.creatures[i];
      c.update(dt, game);
      if (c.dead) this.creatures.splice(i, 1);
    }
  }

  getNearby(pos, range = 3.2) {
    return this.creatures.filter(c => !c.dead && c.pos.distanceTo(pos) < range);
  }

  clear() {
    this.creatures.forEach(c => c.destroy());
    this.creatures = [];
  }

  serialize() { return this.creatures.map(c => c.serialize()); }
  deserialize(list) {
    this.clear();
    if (!Array.isArray(list)) return;
    for (const d of list) {
      if (d.pos && ANIMAL_CONFIGS[d.type]) this.spawn(d.type, d.pos[0], d.pos[1], d.pos[2]);
    }
  }
}
