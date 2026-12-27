import * as THREE from 'three';
import {
  BLOCK, BLOCK_DEFS, CHUNK_SIZE, WORLD_SIZE, WORLD_HEIGHT, WATER_LEVEL, MAX_REACH,
  getItemDef, isSolid, isLiquid, clamp, lerp
} from './constants.js';
import { World } from './world.js';
import { Chunk } from './chunk.js';
import { createTextureManager } from './textures.js';
import { Player } from './player.js';
import { Controls } from './controls.js';
import { raycastVoxel } from './physics.js';
import { Inventory } from './inventory.js';
import { CraftingSystem } from './crafting.js';
import { SurvivalSystem } from './survival.js';
import { AnimalManager, ANIMAL_CONFIGS, Creature as CreatureClass } from './animals.js';
import { AudioSystem } from './audio.js';
import { SaveSystem } from './save.js';
import { NetworkClient } from './network.js';
import { Interface } from './interface.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.settings = SaveSystem.getSettings();
    this.state = 'menu'; // menu, playing, paused, inventory, dead, loading
    this.mode = 'survival';
    this.worldName = 'My World';
    this.seed = 'blockcraft';
    this.dayTime = 0.22; // 0..1 (0.25 = noon, 0.75 = midnight)
    this.clouds = [];
    this.drops = [];
    this.enemies = [];
    this.applyingNetwork = false;
    this.breakProgress = 0;
    this.breakTarget = null;
    this.breakCooldown = 0;
    this.placeCooldown = 0;
    this.attackCooldown = 0;
    this.fpsFrames = 0;
    this.fpsTime = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87b5e8);
    this.scene.fog = new THREE.Fog(0x87b5e8, 28, 82);

    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 220);
    this.camera.rotation.order = 'YXZ';

    this.textureManager = createTextureManager();
    this.audio = new AudioSystem();
    this.audio.setMusicVolume(this.settings.musicVol);
    this.audio.setSfxVolume(this.settings.sfxVol);

    this._setupLightsAndSky();
    this._setupHighlight();

    this.controls = new Controls(canvas, this);
    this.controls.sensitivity = this.settings.sensitivity;
    this.network = new NetworkClient(this);
    this.interface = new Interface(this);

    this.world = null;
    this.player = null;
    this.inventory = null;
    this.crafting = null;
    this.survival = null;
    this.animals = null;

    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    document.addEventListener('fullscreenchange', this.onResize);

    this.lastFrame = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  requestFullscreen() {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        return document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {}
    return Promise.resolve();
  }

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else this.requestFullscreen();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _setupLightsAndSky() {
    this.hemi = new THREE.HemisphereLight(0xbcdcff, 0x6b5a42, 0.85);
    this.scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.1);
    this.sunLight.position.set(30, 60, 20);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 40;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(6, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe8a0, fog: false })
    );
    this.scene.add(this.sunMesh);
    this.moonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 4.5, 4.5),
      new THREE.MeshBasicMaterial({ color: 0xd8e8ff, fog: false })
    );
    this.scene.add(this.moonMesh);

    // Stars
    const starPos = [];
    for (let i = 0; i < 320; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.85 + 0.1);
      const r = 120;
      starPos.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, transparent: true, opacity: 0, fog: false }));
    this.scene.add(this.stars);

    // Blocky clouds
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, fog: false });
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const w = 6 + Math.random() * 10;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, 3 + Math.random() * 4), cloudMat);
      g.add(m);
      g.position.set(Math.random() * 120 - 30, 52 + Math.random() * 10, Math.random() * 120 - 30);
      this.scene.add(g);
      this.clouds.push(g);
    }
  }

  _setupHighlight() {
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006));
    this.highlightBox = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.85 }));
    this.highlightBox.visible = false;
    this.scene.add(this.highlightBox);

    this.crackBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.01, 1.01, 1.01),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false })
    );
    this.crackBox.visible = false;
    this.scene.add(this.crackBox);
  }

  // ---------- World lifecycle ----------
  startWorld(opts) {
    this.audio.init();
    this.interface.showLoading(true, 'Generating terrain...');
    // Let loading UI paint
    setTimeout(() => this._buildWorld(opts), 40);
  }

  _buildWorld(opts) {
    this.disposeWorld();
    this.worldName = opts.name || 'My World';
    this.seed = opts.seed || String(Math.floor(Math.random() * 1e9));
    this.mode = opts.mode || 'survival';
    this.dayTime = opts.dayTime ?? 0.22;

    this.world = new World(this.seed, WORLD_SIZE, WORLD_HEIGHT);
    this.world.scene = this.scene;
    this.world.textureManager = this.textureManager;

    const saved = opts.savedData || null;
    if (saved) {
      if (saved.modifications) {
        this.world.modifications = new Map(saved.modifications);
        this.world.applyModifications();
      }
      this.dayTime = saved.dayTime ?? this.dayTime;
    }

    this.player = new Player(this.world);
    this.player.onDeath = (reason) => this.onDeath(reason);
    if (saved?.player) this.player.deserialize(saved.player);

    this.inventory = new Inventory();
    if (saved?.inventory) this.inventory.deserialize(saved.inventory);
    else this.inventory.giveStarterKit(this.mode === 'creative');

    this.crafting = new CraftingSystem(this.inventory);
    this.survival = new SurvivalSystem(this);
    this.animals = new AnimalManager(this.world, this.scene);
    if (saved?.animals) this.animals.deserialize(saved.animals);
    else this.animals.spawnInitial();
    this._spawnEnemies(saved?.enemies);

    // Build all chunks (4x4 for limited world)
    const chunksX = Math.ceil(this.world.size / CHUNK_SIZE);
    for (let cz = 0; cz < chunksX; cz++) {
      for (let cx = 0; cx < chunksX; cx++) {
        const chunk = new Chunk(cx, cz, this.world, this.scene, this.textureManager);
        chunk.build();
        this.world.chunks.set(`${cx},${cz}`, chunk);
      }
    }

    this.interface.onWorldStarted(opts);
    this.updateSettingsVisuals();
    this.applyRenderDistance();

    if (opts.multiplayer) {
      this.network.onChat = (text, sys) => this.interface.addChat(text, sys);
      this.network.onStatus = (s) => this.interface.setMultiplayerStatus(s);
      this.network.connect({
        url: opts.serverUrl,
        name: opts.playerName || 'Player',
        worldName: this.worldName,
        seed: this.seed,
        mode: this.mode,
        pos: [this.player.pos.x, this.player.pos.y, this.player.pos.z],
        yaw: this.player.yaw,
        pitch: this.player.pitch
      });
    } else {
      this.interface.setMultiplayerStatus('Offline');
      this.onNetworkChange(false);
    }

    this.interface.showLoading(false);
    this.state = 'playing';
    this.controls.lock();
  }

  disposeWorld() {
    this.network.disconnect();
    if (this.world) {
      this.world.chunks.forEach(c => c.destroy());
      this.world.chunks.clear();
    }
    if (this.animals) this.animals.clear();
    this.enemies.forEach(e => e.destroy());
    this.enemies = [];
    this.drops.forEach(d => { this.scene.remove(d.mesh); d.mesh.geometry.dispose(); d.mesh.material.dispose(); });
    this.drops = [];
  }

  _spawnEnemies(list) {
    const configs = {
      gloom: { key: 'gloom', name: 'Gloom Stalker', hostile: true, health: 14, speed: 2.8, damage: 3, color: '#3b2f52', accent: '#a86ad8', height: 1.8, radius: 0.4, drops: [{ id: 'raw_meat', min: 1, max: 2 }] },
      ember: { key: 'ember', name: 'Ember Wisp', hostile: true, health: 10, speed: 3.2, damage: 2, color: '#d86a2a', accent: '#ffcf5a', height: 1.2, radius: 0.35, drops: [{ id: 'apple', min: 1, max: 1, chance: 0.3 }] },
      golem: { key: 'golem', name: 'Moss Golem', hostile: true, health: 22, speed: 1.9, damage: 4, color: '#6a7868', accent: '#5a9a4a', height: 2.1, radius: 0.55, drops: [{ id: 11, min: 1, max: 3 }] }
    };
    this.enemyConfigs = configs;
    if (Array.isArray(list)) {
      for (const d of list) {
        if (d.pos && configs[d.type]) this.enemies.push(new CreatureClass(this.world, d.pos[0], d.pos[1], d.pos[2], configs[d.type]));
      }
    } else {
      let spawned = 0;
      for (let i = 0; i < 60 && spawned < 5; i++) {
        const x = 8 + Math.floor(Math.random() * (this.world.size - 16));
        const z = 8 + Math.floor(Math.random() * (this.world.size - 16));
        const h = this.world.getHeight(x, z);
        if (h <= WATER_LEVEL + 1 || this.world.getBlock(x, h, z) !== 1) continue;
        if (this.world.getBlock(x, h + 1, z) !== 0) continue;
        const key = ['gloom', 'ember', 'golem'][spawned % 3];
        this.enemies.push(new CreatureClass(this.world, x + 0.5, h + 1.05, z + 0.5, configs[key]));
        spawned++;
      }
    }
  }

  // ---------- Main loop ----------
  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.interface.setFps(Math.round(this.fpsFrames / this.fpsTime));
      this.fpsFrames = 0; this.fpsTime = 0;
    }

    if (this.state === 'playing' && this.world) {
      const m = this.controls.consumeMouse();
      if (this.controls.pointerLocked) this.player.applyLook(m.dx, m.dy);
      this.player.update(dt, this.controls, this);
      this.survival.update(dt);
      this.animals.update(dt, this);
      this.enemies.forEach(e => e.update(dt, this));
      this.enemies = this.enemies.filter(e => !e.dead);
      this._updateDrops(dt);
      this._updateDayNight(dt);
      this._rebuildDirtyChunks();
      this._updateInteraction(dt);
      this.network.update(dt);
      this.audio.updateAmbient(dt, this.isNight());
      this.interface.updateHud();
    } else if (this.world) {
      this._updateDayNight(dt * 0.15);
    }

    if (this.world) {
      const eye = this.player.eyePosition;
      this.camera.position.copy(eye);
      this.camera.rotation.set(this.player.pitch, this.player.yaw, 0, 'YXZ');
    }

    this.renderer.render(this.scene, this.camera);
  }

  _rebuildDirtyChunks() {
    let rebuilt = 0;
    for (const c of this.world.chunks.values()) {
      if (c.dirty && rebuilt < 3) { c.build(); rebuilt++; }
    }
  }

  _updateDayNight(dt) {
    if (this.settings.dayNight) {
      this.dayTime = (this.dayTime + dt / 420) % 1; // 7-minute full cycle
    }
    const angle = this.dayTime * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle);
    const center = WORLD_SIZE / 2;
    this.sunMesh.position.set(center + sunX * 90, 20 + sunY * 90, center - 20);
    this.moonMesh.position.set(center - sunX * 90, 20 - sunY * 90, center + 20);

    const dayAmount = clamp((sunY + 0.18) / 0.5, 0, 1);
    const sunset = clamp(1 - Math.abs(sunY) * 4, 0, 1) * (sunY > -0.2 ? 1 : 0);

    const daySky = new THREE.Color(0x87b5e8);
    const nightSky = new THREE.Color(0x0b1326);
    const duskSky = new THREE.Color(0xe89060);
    const sky = nightSky.clone().lerp(daySky, dayAmount).lerp(duskSky, sunset * 0.55);
    this.scene.background.copy(sky);
    this.scene.fog.color.copy(sky);
    this.stars.material.opacity = clamp(1 - dayAmount * 1.5, 0, 0.9);

    this.sunLight.intensity = 0.12 + dayAmount * 1.05;
    this.sunLight.position.set(center + sunX * 50, 20 + Math.max(0.1, sunY) * 60, center + 20);
    this.sunLight.target.position.set(center, 15, center);
    this.hemi.intensity = 0.25 + dayAmount * 0.7;
    this.sunLight.color.setHex(sunset > 0.3 ? 0xffc08a : 0xfff4d6);

    for (const c of this.clouds) {
      c.position.x += dt * 0.6;
      if (c.position.x > WORLD_SIZE + 45) c.position.x = -45;
    }
  }

  isNight() { return this.dayTime > 0.55 && this.dayTime < 0.95; }

  applyRenderDistance() {
    if (!this.world) return;
    const p = this.player.pos;
    const rd = this.settings.renderDistance;
    for (const [key, c] of this.world.chunks) {
      const dx = Math.abs(c.cx * CHUNK_SIZE + 8 - p.x) / CHUNK_SIZE;
      const dz = Math.abs(c.cz * CHUNK_SIZE + 8 - p.z) / CHUNK_SIZE;
      c.group.visible = Math.max(dx, dz) <= rd;
    }
  }

  // ---------- Mining / Placing / Combat ----------
  _updateInteraction(dt) {
    this.breakCooldown = Math.max(0, this.breakCooldown - dt);
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    const origin = this.player.eyePosition;
    const dir = this.player.direction;
    const hit = raycastVoxel(this.world, origin, dir, MAX_REACH);

    this.highlightBox.visible = !!hit;
    if (hit) this.highlightBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    this.crackBox.visible = false;
    this.interface.setTargetLabel(hit ? BLOCK_DEFS[hit.block]?.name || '' : '');

    if (this.controls.pointerLocked && this.controls.mouseDown.left) {
      // Check creature hit first
      const creature = this._raycastCreature(origin, dir, MAX_REACH);
      if (creature) {
        if (this.attackCooldown <= 0) {
          this.attackCooldown = 0.45;
          const held = this.inventory.getHeldDef();
          const dmg = held?.type === 'tool' && held.toolType === 'sword' ? held.damage : 2;
          creature.damage(dmg, this, dir);
          this.inventory.consumeHeld(0, true);
        }
      } else if (hit) {
        this._mineBlock(hit, dt);
      } else {
        this.breakProgress = 0;
      }
    } else {
      this.breakProgress = 0;
      this.breakTarget = null;
    }

    if (this.controls.pointerLocked && this.controls.mouseDown.right && this.placeCooldown <= 0) {
      this.placeCooldown = 0.2;
      this._rightClick(hit);
    }
  }

  _mineBlock(hit, dt) {
    const def = BLOCK_DEFS[hit.block];
    if (!def || def.breakTime === Infinity) return;
    if (this.mode === 'creative') {
      if (this.breakCooldown <= 0) {
        this.breakCooldown = 0.16;
        this._breakBlock(hit);
      }
      return;
    }
    const key = `${hit.x},${hit.y},${hit.z}`;
    if (this.breakTarget !== key) { this.breakTarget = key; this.breakProgress = 0; }

    const held = this.inventory.getHeldDef();
    let mult = 1;
    if (held?.type === 'tool') {
      if (held.toolType === def.tool) mult = held.power;
      else if (def.tool === 'pickaxe' && held.toolType === 'shovel') mult = 0.5;
    }
    if (isLiquid(hit.block)) return;
    const time = Math.max(0.08, def.breakTime / mult);
    this.breakProgress += dt / time;

    if (this.breakProgress >= 1) {
      this._breakBlock(hit);
      this.breakProgress = 0;
      this.breakTarget = null;
    } else {
      this.audio.play('mine');
    }
    this.highlightBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    this.crackBox.visible = true;
    this.crackBox.position.copy(this.highlightBox.position);
    this.crackBox.material.opacity = this.breakProgress * 0.45;
  }

  _breakBlock(hit) {
    const def = BLOCK_DEFS[hit.block];
    if (!def || def.breakTime === Infinity) return;
    this.world.setBlock(hit.x, hit.y, hit.z, BLOCK.AIR, true);
    this.audio.play('break');
    this.network.sendBlockChange(hit.x, hit.y, hit.z, BLOCK.AIR);
    if (this.mode === 'survival' && def.drop !== null && def.drop !== undefined) {
      this.dropItem(def.drop, 1, new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5));
    }
    // Leaves occasionally drop apples
    if (hit.block === BLOCK.LEAVES && Math.random() < 0.12) {
      this.dropItem('apple', 1, new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5));
    }
  }

  _rightClick(hit) {
    const heldStack = this.inventory.getHeld();
    const held = this.inventory.getHeldDef();
    if (!held) return;

    // Food eating
    if (held.type === 'food') {
      if (this.mode === 'survival' && this.player.eat(held)) {
        this.inventory.consumeHeld(1);
        this.audio.play('eat');
      }
      return;
    }

    // Crafting table opens inventory
    if (hit && hit.block === BLOCK.CRAFTING_TABLE && !this.controls.keys.has('ShiftLeft')) {
      this.openInventory();
      return;
    }

    if (held.type !== 'block' || !held.placeable) return;

    // Determine target placement cell
    let x, y, z;
    if (hit) {
      x = hit.x + hit.nx; y = hit.y + hit.ny; z = hit.z + hit.nz;
    } else return;

    if (!this.world.inBounds(x, y, z)) return;
    const existing = this.world.getBlock(x, y, z);
    if (existing !== BLOCK.AIR && !isLiquid(existing)) return;
    const bdef = BLOCK_DEFS[held.blockId];
    if (!bdef) return;

    // Check collision with player
    if (bdef.solid) {
      const p = this.player.pos;
      const r = 0.3, h = 1.7;
      if (x + 1 > p.x - r && x < p.x + r && z + 1 > p.z - r && z < p.z + r && y + 1 > p.y && y < p.y + h) return;
      // creature collision
      const all = [...this.animals.creatures, ...this.enemies];
      for (const c of all) {
        if (c.dead) continue;
        if (x + 1 > c.pos.x - 0.4 && x < c.pos.x + 0.4 && z + 1 > c.pos.z - 0.4 && z < c.pos.z + 0.4 && y + 1 > c.pos.y && y < c.pos.y + c.box.h) return;
      }
    }

    this.world.setBlock(x, y, z, held.blockId, true);
    this.network.sendBlockChange(x, y, z, held.blockId);
    this.audio.play('place');
    if (this.mode === 'survival') this.inventory.consumeHeld(1);
  }

  _raycastCreature(origin, dir, maxDist) {
    const all = [...this.animals.creatures, ...this.enemies];
    let best = null, bestD = maxDist;
    for (const c of all) {
      if (c.dead) continue;
      const center = new THREE.Vector3(c.pos.x, c.pos.y + c.box.h * 0.55, c.pos.z);
      const to = center.clone().sub(origin);
      const proj = to.dot(dir);
      if (proj < 0 || proj > bestD) continue;
      const perp = to.clone().addScaledVector(dir, -proj).length();
      if (perp < (c.box.r + 0.25)) { best = c; bestD = proj; }
    }
    return best;
  }

  // ---------- Dropped items ----------
  dropItem(id, count, pos, vel = null) {
    const def = getItemDef(id);
    if (!def) return;
    const color = new THREE.Color(def.color || '#ffffff');
    const geo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const mat = new THREE.MeshLambertMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.castShadow = true;
    const angle = Math.random() * Math.PI * 2;
    this.scene.add(mesh);
    this.drops.push({
      id, count, mesh,
      vel: vel || new THREE.Vector3(Math.cos(angle) * 1.5, 2.8, Math.sin(angle) * 1.5),
      age: 0
    });
  }

  _updateDrops(dt) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      d.vel.y -= 20 * dt;
      const ny = d.mesh.position.y + d.vel.y * dt;
      const below = this.world.getBlock(d.mesh.position.x, ny - 0.15, d.mesh.position.z);
      if (isSolid(below)) {
        d.mesh.position.y = Math.floor(ny - 0.15) + 1.15;
        d.vel.set(0, 0, 0);
      } else {
        d.mesh.position.y = ny;
        d.mesh.position.addScaledVector(d.vel, dt);
      }
      d.mesh.rotation.y += dt * 2;
      d.mesh.position.y += Math.sin(d.age * 3) * 0.002;

      const dist = d.mesh.position.distanceTo(new THREE.Vector3(this.player.pos.x, this.player.pos.y + 0.8, this.player.pos.z));
      if (d.age > 0.5 && dist < 2.0) {
        const added = this.inventory.add(d.id, d.count);
        if (added > 0) {
          d.count -= added;
          this.audio.play('pickup');
        }
        if (d.count <= 0) {
          this.scene.remove(d.mesh);
          d.mesh.geometry.dispose();
          d.mesh.material.dispose();
          this.drops.splice(i, 1);
        }
      } else if (d.age > 180) {
        this.scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        d.mesh.material.dispose();
        this.drops.splice(i, 1);
      }
    }
  }

  // ---------- Controls / State transitions ----------
  onKeyDown(code, e) {
    if (code === 'Escape') {
      if (this.state === 'inventory') this.closeInventory();
      else if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
      return;
    }
    if (code === 'KeyE' && (this.state === 'playing' || this.state === 'inventory')) {
      if (this.state === 'playing') this.openInventory();
      else this.closeInventory();
      return;
    }
    if (this.state !== 'playing') return;
    if (code.startsWith('Digit')) {
      const n = Number(code.slice(5));
      if (n >= 1 && n <= 9) { this.inventory.select(n - 1); this.audio.play('click'); }
    }
    if (code === 'KeyF' && this.mode === 'creative') {
      this.player.flying = !this.player.flying;
      this.player.vel.set(0, 0, 0);
      this.interface.toast(this.player.flying ? 'Flying enabled' : 'Flying disabled');
    }
    if (code === 'KeyT' && this.network.connected) {
      this.interface.openChat();
      e.preventDefault();
    }
    // Double-tap space to toggle fly in creative
    if (code === 'Space' && this.mode === 'creative') {
      const t = performance.now();
      if (t - this.player.lastSpaceTap < 280) {
        this.player.flying = !this.player.flying;
        this.player.lastSpaceTap = 0;
      } else this.player.lastSpaceTap = t;
    }
  }

  onPointerUnlock() {
    if (this.state === 'playing') this.pause();
  }
  onPointerLock() {
    if (this.interface.chatOpen) return;
    if (this.state === 'paused') {
      this.state = 'playing';
      this.interface.hidePause();
    }
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.controls.unlock();
    this.interface.showPause();
  }
  resume() {
    if (this.state !== 'paused' && this.state !== 'inventory') return;
    this.interface.hidePause();
    this.interface.hideInventory();
    this.state = 'playing';
    this.controls.lock();
  }
  openInventory() {
    if (this.state !== 'playing') return;
    this.state = 'inventory';
    this.controls.unlock();
    this.interface.showInventory();
  }
  closeInventory() {
    this.interface.hideInventory();
    this.state = 'playing';
    this.controls.lock();
  }

  onDeath(reason) {
    this.state = 'dead';
    this.controls.unlock();
    this.audio.play('hurt');
    this.interface.showDeath(reason);
  }
  respawn() {
    this.player.respawn(this.world);
    this.survival.reset();
    this.interface.hideDeath();
    this.state = 'playing';
    this.controls.lock();
  }

  quitToMenu() {
    if (!this.network.connected) this.saveCurrentWorld();
    this.disposeWorld();
    this.world = null;
    this.state = 'menu';
    this.interface.showMenu();
  }

  saveCurrentWorld() {
    if (!this.world || this.network.connected) return false;
    const data = {
      name: this.worldName,
      seed: this.seed,
      mode: this.mode,
      dayTime: this.dayTime,
      player: this.player.serialize(),
      inventory: this.inventory.serialize(),
      modifications: [...this.world.modifications.entries()],
      animals: this.animals.serialize(),
      enemies: this.enemies.map(e => e.serialize())
    };
    return SaveSystem.saveWorld(data);
  }

  onNetworkChange(connected) {
    this.interface.setMultiplayer(connected);
  }
  onNetworkError(msg) {
    this.interface.toast('Multiplayer: ' + msg + ' (playing offline)');
  }
  updatePlayerCount() {
    this.interface.setPlayerCount(this.network.players.size + (this.network.connected ? 1 : 0));
  }

  updateSettingsVisuals() {
    this.interface.syncSettings();
  }
}
