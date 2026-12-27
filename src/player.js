import * as THREE from 'three';
import {
  PLAYER_HEIGHT, GRAVITY, JUMP_VELOCITY, isSolid, isLiquid, clamp
} from './constants.js';
import { moveWithCollision, collides } from './physics.js';

export class Player {
  constructor(world) {
    this.world = world;
    const spawn = world.findSpawn();
    this.pos = new THREE.Vector3(spawn.x, spawn.y, spawn.z); // feet position
    this.vel = new THREE.Vector3();
    this.yaw = 0.6;
    this.pitch = -0.15;
    this.onGround = false;
    this.flying = false;
    this.health = 20;
    this.maxHealth = 20;
    this.hunger = 20;
    this.maxHunger = 20;
    this.saturation = 5;
    this.exhaustion = 0;
    this.hurtTimer = 0;
    this.invuln = 0;
    this.fallStartY = spawn.y;
    this.stepDist = 0;
    this.dead = false;
    this.sprint = false;
    this.lastSpaceTap = 0;
  }

  get eyePosition() {
    return new THREE.Vector3(this.pos.x, this.pos.y + PLAYER_HEIGHT - 0.15, this.pos.z);
  }

  get direction() {
    const dir = new THREE.Vector3();
    const cp = Math.cos(this.pitch);
    dir.x = -Math.sin(this.yaw) * cp;
    dir.y = Math.sin(this.pitch);
    dir.z = -Math.cos(this.yaw) * cp;
    return dir.normalize();
  }

  applyLook(dx, dy) {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
  }

  update(dt, controls, game) {
    if (this.dead) return;
    const creative = game.mode === 'creative';
    const keys = controls.keys;

    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.invuln = Math.max(0, this.invuln - dt);

    // Direction vectors
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3();
    if (keys.has('KeyW') || keys.has('ArrowUp')) wish.add(forward);
    if (keys.has('KeyS') || keys.has('ArrowDown')) wish.sub(forward);
    if (keys.has('KeyD') || keys.has('ArrowRight')) wish.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) wish.sub(right);
    if (wish.lengthSq() > 0) wish.normalize();

    this.sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && wish.lengthSq() > 0 && !this.flying;

    if (this.flying && creative) {
      const speed = this.sprint ? 15 : 9;
      this.vel.x = wish.x * speed;
      this.vel.z = wish.z * speed;
      let vy = 0;
      if (keys.has('Space')) vy += speed;
      if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('ControlLeft')) vy -= speed;
      this.vel.y = vy;
      this.pos.addScaledVector(this.vel, dt);
      this.pos.x = clamp(this.pos.x, 2, this.world.size - 2);
      this.pos.z = clamp(this.pos.z, 2, this.world.size - 2);
      this.pos.y = clamp(this.pos.y, 2, this.world.height + 25);
      this.vel.multiplyScalar(0.85);
      this.onGround = false;
      return;
    }

    const speed = this.sprint ? 7.4 : 4.8;
    const accel = this.onGround ? 28 : 9;
    const targetX = wish.x * speed;
    const targetZ = wish.z * speed;
    this.vel.x += (targetX - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (targetZ - this.vel.z) * Math.min(1, accel * dt);

    if (keys.has('Space') && this.onGround) {
      this.vel.y = JUMP_VELOCITY;
      this.onGround = false;
      this.fallStartY = this.pos.y;
      game.audio.play('jump');
    }

    this.vel.y -= GRAVITY * dt;
    this.vel.y = Math.max(this.vel.y, -32);

    const inWater = isLiquid(this.world.getBlock(this.pos.x, this.pos.y + 0.5, this.pos.z));
    if (inWater) {
      this.vel.y *= 0.85;
      if (keys.has('Space')) this.vel.y = 3.2;
      this.vel.x *= 0.8;
      this.vel.z *= 0.8;
    }

    const wasAirborne = !this.onGround;
    if (!wasAirborne) this.fallStartY = this.pos.y;
    this.onGround = moveWithCollision(this.world, this.pos, this.vel, dt);

    // Fall damage (survival)
    if (!creative && !inWater && this.onGround && wasAirborne) {
      const fall = this.fallStartY - this.pos.y;
      if (fall > 3.5) this.applyFallDamage(fall);
    }
    if (this.onGround) this.fallStartY = this.pos.y;

    // Footsteps + hunger exhaustion
    const horiz = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && horiz > 0.5) {
      this.stepDist += horiz * dt;
      if (this.stepDist > (this.sprint ? 1.8 : 2.1)) {
        this.stepDist = 0;
        game.audio.play('step');
      }
      if (!creative) {
        game.survival.exhaust(this.sprint ? 0.08 : 0.03);
      }
    }

    // Drown check
    const headInWater = isLiquid(this.world.getBlock(this.pos.x, this.pos.y + PLAYER_HEIGHT - 0.2, this.pos.z));
    if (!creative && headInWater) {
      game.survival.drown(dt);
    }
  }

  applyFallDamage(distance) {
    const dmg = Math.floor(distance - 3.2);
    if (dmg > 0) this.damage(dmg, 'fell from a high place');
  }

  damage(amount, reason = 'was defeated') {
    if (this.dead || this.invuln > 0) return;
    this.health = Math.max(0, this.health - amount);
    this.hurtTimer = 0.4;
    this.invuln = 0.5;
    if (this.health <= 0) this.dead = true;
    if (this.dead) this.onDeath(reason);
  }

  onDeath(reason) {
    if (this._deathCallback) this._deathCallback(reason);
  }

  heal(amount) {
    this.health = clamp(this.health + amount, 0, this.maxHealth);
  }

  eat(def) {
    if (this.hunger >= this.maxHunger && !def.heal) return false;
    this.hunger = clamp(this.hunger + (def.food || 0), 0, this.maxHunger);
    if (def.heal) this.heal(def.heal);
    return true;
  }

  respawn(world) {
    const spawn = world.findSpawn();
    this.pos.set(spawn.x, spawn.y, spawn.z);
    this.vel.set(0, 0, 0);
    this.health = this.maxHealth;
    this.hunger = this.maxHunger;
    this.dead = false;
    this.flying = false;
    this.invuln = 2;
  }

  serialize() {
    return {
      pos: [this.pos.x, this.pos.y, this.pos.z],
      yaw: this.yaw,
      pitch: this.pitch,
      health: this.health,
      hunger: this.hunger,
      flying: this.flying
    };
  }

  deserialize(d) {
    if (!d) return;
    if (Array.isArray(d.pos)) this.pos.set(d.pos[0], d.pos[1], d.pos[2]);
    this.yaw = d.yaw ?? this.yaw;
    this.pitch = d.pitch ?? this.pitch;
    this.health = d.health ?? this.health;
    this.hunger = d.hunger ?? this.hunger;
    this.flying = !!d.flying;
  }
}
