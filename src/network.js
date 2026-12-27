import * as THREE from 'three';

// Multiplayer client: WebSocket sync + remote player avatars
export class NetworkClient {
  constructor(game) {
    this.game = game;
    this.ws = null;
    this.connected = false;
    this.id = null;
    this.players = new Map(); // id -> { name, pos, yaw, pitch, color, group, label, targetPos }
    this.sendTimer = 0;
    this.onChat = null;
    this.onStatus = null;
  }

  connect({ url, name, worldName, seed, mode, pos, yaw, pitch }) {
    this.disconnect();
    let target = url;
    const isDefault = !target || target === 'ws://localhost:8080' || target === 'auto';
    if (isDefault) {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const custom = window.BLOCKCRAFT_WS_URL;
      if (custom) target = custom;
      else if (location.hostname && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        target = `${proto}//${location.host}/ws`;
      } else {
        target = `${proto}//${location.hostname || 'localhost'}:8080`;
      }
    }
    this.onStatus?.('Connecting...');
    try {
      this.ws = new WebSocket(target);
    } catch (e) {
      this.onStatus?.('Invalid server address');
      return false;
    }
    this.pendingJoin = { name, worldName, seed, mode, pos, yaw, pitch };
    this.ws.onopen = () => {
      const j = this.pendingJoin;
      this.send({ type: 'join', name: j.name, worldName: j.worldName, seed: j.seed, mode: j.mode, pos: j.pos, yaw: j.yaw, pitch: j.pitch });
    };
    this.ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      this.handle(msg);
    };
    this.ws.onerror = () => { this.onStatus?.('Could not reach server'); };
    this.ws.onclose = () => {
      this.connected = false;
      this.clearPlayers();
      this.onStatus?.('Disconnected');
      this.game.onNetworkChange(false);
    };
    return true;
  }

  send(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  handle(msg) {
    const game = this.game;
    switch (msg.type) {
      case 'welcome': {
        this.connected = true;
        this.id = msg.id;
        this.onStatus?.('Connected');
        // Apply authoritative world edits
        this.game.applyingNetwork = true;
        for (const [x, y, z, id] of (msg.edits || [])) {
          game.world.setBlock(x, y, z, id, false);
        }
        this.game.applyingNetwork = false;
        game.world.chunks.forEach(c => { c.dirty = true; });
        for (const p of msg.players) {
          if (p.id !== this.id) this.addPlayer(p);
        }
        this.onChat?.(`Connected to world "${game.worldName}" (${this.players.size + 1}/20 players)`, true);
        game.onNetworkChange(true);
        break;
      }
      case 'error':
        this.onStatus?.(msg.message || 'Server error');
        game.onNetworkError(msg.message || 'Could not join server');
        break;
      case 'player_join':
        if (msg.player.id !== this.id) {
          this.addPlayer(msg.player);
          this.onChat?.(`${msg.player.name} joined`, true);
        }
        break;
      case 'player_leave':
        this.removePlayer(msg.id);
        break;
      case 'player_move': {
        const p = this.players.get(msg.id);
        if (p) {
          p.targetPos = msg.pos;
          p.yaw = msg.yaw;
          p.pitch = msg.pitch;
          p.flying = msg.flying;
        }
        break;
      }
      case 'block_change':
        if (msg.by !== this.id) {
          this.game.applyingNetwork = true;
          game.world.setBlock(msg.x, msg.y, msg.z, msg.id, false);
          this.game.applyingNetwork = false;
        }
        break;
      case 'chat':
        this.onChat?.(`${msg.name}: ${msg.text}`, !!msg.system);
        break;
    }
  }

  sendBlockChange(x, y, z, id) {
    if (this.connected) this.send({ type: 'block_change', x, y, z, id });
  }

  sendChat(text) {
    if (this.connected) this.send({ type: 'chat', text });
  }

  makeAvatar(player) {
    const group = new THREE.Group();
    const color = player.color || '#4a90d9';
    const skin = '#e0b88c';
    const parts = [
      [0.55, 0.7, 0.3, 0, 1.25, 0, color],   // torso
      [0.42, 0.42, 0.42, 0, 1.82, 0, skin],  // head
      [0.22, 0.65, 0.22, -0.38, 0.35, 0, '#3b4a6b'], // left leg
      [0.22, 0.65, 0.22, 0.38, 0.35, 0, '#3b4a6b'],  // right leg
      [0.2, 0.65, 0.2, -0.38, 1.22, 0, color], // left arm
      [0.2, 0.65, 0.2, 0.38, 1.22, 0, color],  // right arm
      [0.08, 0.08, 0.05, -0.1, 1.86, -0.22, '#222'],
      [0.08, 0.08, 0.05, 0.1, 1.86, -0.22, '#222'],
    ];
    const mats = [];
    for (const [w, h, d, x, y, z, col] of parts) {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mat = new THREE.MeshLambertMaterial({ color: col });
      mats.push(mat);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      group.add(m);
    }
    // Name tag sprite
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(0, 8, 256, 48);
    ctx.font = 'bold 28px monospace';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(player.name.slice(0, 16), 128, 33);
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.scale.set(1.6, 0.4, 1);
    sprite.position.set(0, 2.35, 0);
    group.add(sprite);
    return { group, mats, sprite };
  }

  addPlayer(player) {
    if (this.players.has(player.id)) return;
    const avatar = this.makeAvatar(player);
    this.game.scene.add(avatar.group);
    this.players.set(player.id, {
      ...player,
      targetPos: player.pos,
      group: avatar.group,
      mats: avatar.mats,
      sprite: avatar.sprite
    });
    this.game.updatePlayerCount();
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.game.scene.remove(p.group);
    p.group.traverse(o => {
      if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
      if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); }
    });
    this.players.delete(id);
    this.game.updatePlayerCount();
  }

  clearPlayers() {
    for (const id of [...this.players.keys()]) this.removePlayer(id);
  }

  update(dt) {
    if (!this.connected) return;
    const p = this.game.player;
    this.sendTimer -= dt;
    if (this.sendTimer <= 0) {
      this.sendTimer = 0.1;
      this.send({
        type: 'player_move',
        pos: [p.pos.x, p.pos.y, p.pos.z],
        yaw: p.yaw,
        pitch: p.pitch,
        flying: p.flying
      });
    }
    for (const rp of this.players.values()) {
      if (rp.targetPos) {
        rp.group.position.lerp(new THREE.Vector3(rp.targetPos[0], rp.targetPos[1], rp.targetPos[2]), Math.min(1, dt * 10));
      }
      rp.group.rotation.y = rp.yaw;
    }
  }

  disconnect() {
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.clearPlayers();
  }
}
