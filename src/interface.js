import { BLOCK_DEFS, getItemDef, RECIPES, escapeHtml } from './constants.js';
import { SaveSystem } from './save.js';

function makeIcon(def) {
  if (!def) return '';
  if (def.type === 'tool' || def.type === 'food' || def.type === 'item') {
    return `<span class="slot-icon item-tool" style="color:${def.color || '#fff'}">${def.icon || '●'}</span>`;
  }
  const c = def.color || '#888';
  const top = def.top || c;
  const side = def.side || c;
  const bottom = def.bottom || c;
  return `<span class="slot-icon" style="background:linear-gradient(180deg, ${top} 0 30%, ${side} 30% 82%, ${bottom} 82% 100%)"></span>`;
}

export class Interface {
  constructor(game) {
    this.game = game;
    this.el = (id) => document.getElementById(id);
    this.heldCursor = null; // { stack, source: 'inv'|'craft', index }
    this.selectedInvSlot = -1;
    this.chatOpen = false;
    this.toastTimer = null;
    this._bindMenus();
    this._bindSettings();
    this._bindInventory();
    this._bindChat();
    this.refreshMenu();
  }

  // ---------- Screen helpers ----------
  showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    if (id) this.el(id).classList.add('active');
  }
  showMenu() {
    this.showScreen('main-menu');
    this.el('hud').classList.add('hidden');
    this.el('pause-menu').classList.add('hidden');
    this.el('inventory-overlay').classList.add('hidden');
    this.el('death-screen').classList.add('hidden');
    this.el('settings-overlay').classList.add('hidden');
    this.el('chat-panel').classList.add('hidden');
    this.refreshMenu();
  }
  refreshMenu() {
    const worlds = SaveSystem.listWorlds();
    const btn = this.el('btn-continue');
    btn.disabled = worlds.length === 0;
    btn.textContent = worlds.length ? `Continue: ${worlds[0].name}` : 'Continue World';
  }

  showLoading(show, text = 'Generating World') {
    this.el('loading-screen').classList.toggle('hidden', !show);
    if (text) this.el('loading-status').textContent = text;
    this.el('loading-bar-fill').style.width = show ? '45%' : '100%';
  }

  onWorldStarted(opts) {
    this.showScreen(null);
    this.el('hud').classList.remove('hidden');
    this.el('pause-menu').classList.add('hidden');
    this.el('inventory-overlay').classList.add('hidden');
    this.el('death-screen').classList.add('hidden');
    this.el('hud-world-name').textContent = opts.name;
    const badge = this.el('hud-mode');
    badge.textContent = opts.mode;
    badge.classList.toggle('creative', opts.mode === 'creative');
    this.el('health-wrap').classList.toggle('hidden', opts.mode === 'creative');
    this.el('hunger-wrap').classList.toggle('hidden', opts.mode === 'creative');
    this.el('chat-panel').classList.toggle('hidden', !opts.multiplayer);
    this.el('mp-players').classList.toggle('hidden', !opts.multiplayer);
    this.el('fps-counter').classList.toggle('hidden', !this.game.settings.showFps);
    this.el('debug-info').classList.toggle('hidden', !this.game.settings.showFps);
    this.el('chat-log').innerHTML = '';
    this._hotbarSig = null;
    this.renderHotbar();
    this.renderInventory();
    this.renderRecipes();
    this.setPlayerCount(1);
    this.toast(opts.multiplayer ? 'Multiplayer world — press T to chat' : 'Offline world — press E for inventory');
  }

  // ---------- Menu bindings ----------
  _bindMenus() {
    const g = this.game;
    this.el('btn-play').onclick = () => { g.audio.init(); g.audio.play('click'); g.requestFullscreen(); this.showScreen('world-screen'); };
    this.el('btn-continue').onclick = () => {
      const w = SaveSystem.listWorlds()[0];
      if (!w) return;
      const data = SaveSystem.loadWorld(w.name);
      g.audio.init();
      g.requestFullscreen();
      this.startSaved(data);
    };
    this.el('btn-load-world').onclick = () => { this.renderWorldsList(); this.showScreen('worlds-screen'); };
    this.el('btn-settings').onclick = () => this.showScreen('settings-screen');
    this.el('btn-howto').onclick = () => this.showScreen('howto-screen');

    document.querySelectorAll('.back-btn').forEach(btn => {
      btn.onclick = () => { this.showScreen(btn.dataset.back || 'main-menu'); g.audio.play('click'); };
    });

    // Mode cards
    document.querySelectorAll('.mode-card').forEach(card => {
      card.onclick = () => {
        document.querySelectorAll('.mode-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        card.querySelector('input').checked = true;
        g.audio.play('click');
      };
    });

    // Multiplayer toggle
    this.el('world-multiplayer').onchange = (e) => {
      this.el('mp-options').classList.toggle('hidden', !e.target.checked);
    };

    this.el('btn-create-world').onclick = () => {
      g.audio.init(); g.audio.play('click'); g.requestFullscreen();
      const name = (this.el('world-name').value || 'My World').trim().slice(0, 24) || 'My World';
      const seed = (this.el('world-seed').value || '').trim() || String(Math.floor(Math.random() * 1e9));
      const mode = document.querySelector('input[name="gamemode"]:checked').value;
      const multiplayer = this.el('world-multiplayer').checked;
      if (multiplayer && !this.el('mp-player-name').value.trim()) {
        this.el('mp-player-name').value = 'Player';
      }
      g.startWorld({
        name, seed, mode, multiplayer,
        serverUrl: /^wss?:\/\//i.test(this.el('mp-server').value.trim()) ? this.el('mp-server').value.trim() : '',
        playerName: (this.el('mp-player-name').value || 'Player').trim()
      });
    };

    // Pause
    this.el('btn-resume').onclick = () => g.resume();
    this.el('btn-save').onclick = () => {
      if (g.network.connected) { this.toast('Saving is handled by the multiplayer server'); return; }
      const ok = g.saveCurrentWorld();
      this.el('save-toast').textContent = ok ? 'World saved!' : 'Save failed (storage full?)';
      this.refreshMenu();
    };
    this.el('btn-pause-settings').onclick = () => {
      this.el('pause-menu').classList.add('hidden');
      this.el('settings-overlay').classList.remove('hidden');
      this.syncSettings();
    };
    this.el('btn-close-settings-overlay').onclick = () => {
      this.el('settings-overlay').classList.add('hidden');
      this.el('pause-menu').classList.remove('hidden');
    };
    this.el('btn-fullscreen').onclick = () => {
      g.toggleFullscreen();
      setTimeout(() => { this.el('btn-fullscreen').textContent = document.fullscreenElement ? 'Exit Full Screen' : 'Full Screen'; }, 100);
    };
    this.el('btn-quit').onclick = () => { g.quitToMenu(); };

    // Death
    this.el('btn-respawn').onclick = () => g.respawn();
    this.el('btn-death-quit').onclick = () => g.quitToMenu();
  }

  renderWorldsList() {
    const list = SaveSystem.listWorlds();
    const box = this.el('worlds-list');
    if (!list.length) {
      box.innerHTML = '<div class="empty-worlds">No saved worlds yet. Create one to start playing!</div>';
      return;
    }
    box.innerHTML = list.map(w => {
      const date = new Date(w.savedAt).toLocaleString();
      return `<div class="world-row">
        <div class="world-row-info">
          <strong>${escapeHtml(w.name)}</strong>
          <small>${escapeHtml(w.mode)} &bull; seed: ${escapeHtml(w.seed)} &bull; saved ${date}</small>
        </div>
        <button class="btn primary small" data-load="${escapeHtml(w.name)}">Play</button>
        <button class="btn danger small" data-del="${escapeHtml(w.name)}">Delete</button>
      </div>`;
    }).join('');
    box.querySelectorAll('[data-load]').forEach(b => {
      b.onclick = () => {
        const data = SaveSystem.loadWorld(b.dataset.load);
        this.game.audio.init();
        this.game.requestFullscreen();
        this.startSaved(data);
      };
    });
    box.querySelectorAll('[data-del]').forEach(b => {
      b.onclick = () => {
        SaveSystem.deleteWorld(b.dataset.del);
        this.renderWorldsList();
        this.refreshMenu();
      };
    });
  }

  startSaved(data) {
    if (!data) { this.toast('Could not load world'); return; }
    this.game.startWorld({ name: data.name, seed: data.seed, mode: data.mode, multiplayer: false, savedData: data });
  }

  // ---------- Settings ----------
  _bindSettings() {
    const g = this.game;
    // Mirror settings for in-game overlay
    const src = document.querySelector('#settings-screen .settings-list');
    const clone = src.cloneNode(true);
    clone.querySelectorAll('[id]').forEach(el => { el.removeAttribute('id'); });
    this.el('settings-list-ingame').appendChild(clone);

    const bind = (root) => {
      const q = (name) => root.querySelector(`[data-setting="${name}"]`);
      const inputs = ['renderDistance', 'sensitivity', 'musicVol', 'sfxVol', 'showFps', 'dayNight'].map(q);
      if (inputs.some(x => !x)) return;
      const save = () => {
        g.settings.renderDistance = Number(q('renderDistance').value);
        g.settings.sensitivity = Number(q('sensitivity').value);
        g.settings.musicVol = Number(q('musicVol').value) / 100;
        g.settings.sfxVol = Number(q('sfxVol').value) / 100;
        g.settings.showFps = q('showFps').checked;
        g.settings.dayNight = q('dayNight').checked;
        SaveSystem.saveSettings(g.settings);
        g.controls.sensitivity = g.settings.sensitivity;
        g.audio.setMusicVolume(g.settings.musicVol);
        g.audio.setSfxVolume(g.settings.sfxVol);
        this.el('fps-counter').classList.toggle('hidden', !g.settings.showFps);
        this.el('debug-info').classList.toggle('hidden', !g.settings.showFps);
        g.applyRenderDistance();
        this.syncSettings();
      };
      inputs.forEach(el => { el.oninput = save; el.onchange = save; });
    };
    bind(this.el('settings-screen'));
    bind(this.el('settings-list-ingame'));
    this.syncSettings();
  }

  syncSettings() {
    const s = this.game.settings;
    const values = {
      renderDistance: String(s.renderDistance),
      sensitivity: String(s.sensitivity),
      musicVol: String(Math.round(s.musicVol * 100)),
      sfxVol: String(Math.round(s.sfxVol * 100))
    };
    const labels = {
      renderDistance: String(s.renderDistance),
      sensitivity: Number(s.sensitivity).toFixed(1),
      musicVol: Math.round(s.musicVol * 100) + '%',
      sfxVol: Math.round(s.sfxVol * 100) + '%'
    };
    for (const root of [this.el('settings-screen'), this.el('settings-list-ingame')]) {
      if (!root) continue;
      for (const [k, v] of Object.entries(values)) {
        const input = root.querySelector(`[data-setting="${k}"]`);
        if (input) input.value = v;
        const label = root.querySelector(`[data-label="${k}"]`);
        if (label) label.textContent = labels[k];
      }
      const fps = root.querySelector('[data-setting="showFps"]');
      const dn = root.querySelector('[data-setting="dayNight"]');
      if (fps) fps.checked = !!s.showFps;
      if (dn) dn.checked = !!s.dayNight;
    }
  }

  // ---------- Pause / Death / Inventory overlays ----------
  showPause() {
    this.el('pause-menu').classList.remove('hidden');
    this.el('save-toast').textContent = '';
  }
  hidePause() { this.el('pause-menu').classList.add('hidden'); }
  showDeath(reason) {
    this.el('death-screen').classList.remove('hidden');
    this.el('death-reason').textContent = reason ? `You ${reason}.` : 'You ran out of health.';
  }
  hideDeath() { this.el('death-screen').classList.add('hidden'); }

  showInventory() {
    this.el('inventory-overlay').classList.remove('hidden');
    this.renderInventory();
    this.renderRecipes();
  }
  hideInventory() {
    this.el('inventory-overlay').classList.add('hidden');
    this._clearCursor();
  }

  // ---------- HUD ----------
  renderHotbar() {
    const inv = this.game.inventory;
    const box = this.el('hotbar');
    const sig = inv.slots.slice(0, 9).map(s => s ? `${s.id}x${s.count}${s.durability ?? ''}` : '-').join('|') + '#' + inv.selected;
    if (sig === this._hotbarSig) return;
    this._hotbarSig = sig;
    box.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const s = inv.slots[i];
      const def = s ? getItemDef(s.id) : null;
      const slot = document.createElement('div');
      slot.className = 'hotbar-slot' + (i === inv.selected ? ' selected' : '');
      slot.innerHTML = `<span class="slot-num">${i + 1}</span>
        ${def ? makeIcon(def) : ''}
        ${s && s.count > 1 ? `<span class="slot-count">${s.count}</span>` : ''}
        ${def ? `<span class="slot-name-tooltip">${escapeHtml(def.name)}</span>` : ''}`;
      slot.onclick = () => { inv.select(i); this._hotbarSig = null; this.renderHotbar(); };
      box.appendChild(slot);
    }
  }

  updateHud() {
    const g = this.game;
    const inv = g.inventory;
    this.renderHotbar();
    const p = g.player;
    this.el('health-bar').style.width = (p.health / p.maxHealth * 100) + '%';
    this.el('health-value').textContent = Math.ceil(p.health);
    this.el('hunger-bar').style.width = (p.hunger / p.maxHunger * 100) + '%';
    this.el('hunger-value').textContent = Math.ceil(p.hunger);

    const night = g.isNight();
    const t = g.dayTime;
    let label = 'Day', icon = '☀';
    if (t > 0.45 && t <= 0.55) { label = 'Sunset'; icon = '🌇'; }
    else if (t > 0.55 && t < 0.95) { label = 'Night'; icon = '🌙'; }
    else if (t >= 0.95 || t < 0.05) { label = 'Sunrise'; icon = '🌅'; }
    this.el('time-icon').textContent = icon;
    this.el('time-label').textContent = label;

    if (g.settings.showFps) {
      this.el('debug-pos').textContent = `XYZ: ${p.pos.x.toFixed(1)}, ${p.pos.y.toFixed(1)}, ${p.pos.z.toFixed(1)}`;
      this.el('debug-biome').textContent = `Biome: ${g.world.getBiome(p.pos.x, p.pos.z)} | ${g.mode}`;
    }
  }

  setFps(fps) { this.el('fps-value').textContent = fps; }
  setTargetLabel(name) {
    const el = this.el('block-highlight-label');
    el.textContent = name || '';
    el.classList.toggle('show', !!name);
  }
  setPlayerCount(n) { this.el('mp-count').textContent = n; }
  setMultiplayer(connected) {
    this.el('mp-players').classList.toggle('hidden', !connected);
    if (connected) this.el('chat-panel').classList.remove('hidden');
  }
  setMultiplayerStatus(s) { this.el('mp-status').textContent = s; }
  addChat(text, system = false) {
    const log = this.el('chat-log');
    const line = document.createElement('div');
    line.className = 'chat-line' + (system ? ' system' : '');
    const idx = text.indexOf(': ');
    if (idx > 0 && !system) {
      line.innerHTML = `<span class="chat-name">${escapeHtml(text.slice(0, idx))}</span>${escapeHtml(text.slice(idx))}`;
    } else {
      line.innerHTML = `<span class="chat-name">${system ? '[BlockCraft] ' : ''}</span>${escapeHtml(text)}`;
    }
    log.appendChild(line);
    while (log.children.length > 8) log.removeChild(log.firstChild);
  }
  toast(text) {
    this.el('save-toast').textContent = text;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.el('save-toast').textContent = ''; }, 3200);
  }

  // ---------- Chat ----------
  _bindChat() {
    const input = this.el('chat-input');
    input.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = input.value.trim();
        if (text) this.game.network.sendChat(text);
        input.value = '';
        this.closeChat();
      } else if (e.key === 'Escape') {
        input.value = '';
        this.closeChat();
      }
    };
  }
  openChat() {
    if (this.game.state !== 'playing' || !this.game.network.connected) return;
    this.chatOpen = true;
    this.game.controls.unlock();
    this.game.state = 'paused';
    this.el('chat-input-wrap').classList.remove('hidden');
    this.el('chat-input').focus();
  }
  closeChat() {
    this.chatOpen = false;
    this.el('chat-input-wrap').classList.add('hidden');
    this.el('chat-input').blur();
    if (this.game.state === 'paused') {
      this.game.state = 'playing';
      this.game.controls.lock();
    }
  }

  // ---------- Inventory & Crafting ----------
  _bindInventory() {
    this.el('btn-close-inv').onclick = () => this.game.closeInventory();
    this.el('btn-drop-item').onclick = () => {
      const s = this.game.inventory.dropSelected();
      if (s) {
        const p = this.game.player;
        const dir = p.direction;
        this.game.dropItem(s.id, s.count, p.eyePosition.clone().addScaledVector(dir, 1), dir.clone().multiplyScalar(4));
        this.renderInventory();
      }
    };

    const invGrid = this.el('inv-grid');
    const hotGrid = this.el('inv-hotbar');
    invGrid.innerHTML = '';
    hotGrid.innerHTML = '';
    for (let i = 9; i < 36; i++) this._makeInvSlot(invGrid, i, 'inv');
    for (let i = 0; i < 9; i++) this._makeInvSlot(hotGrid, i, 'inv');

    this.el('craft-grid').innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const slot = document.createElement('div');
      slot.className = 'craft-slot';
      slot.dataset.craftIndex = i;
      this._wireSlot(slot, 'craft', i);
      this.el('craft-grid').appendChild(slot);
    }
    const out = this.el('craft-output');
    out.onclick = () => {
      const res = this.game.crafting.craftFromGrid(stack => {
        const added = this.game.inventory.add(stack.id, stack.count);
        if (added < stack.count) {
          const p = this.game.player;
          this.game.dropItem(stack.id, stack.count - added, p.eyePosition.clone().addScaledVector(p.direction, 1), p.direction.clone().multiplyScalar(3));
        }
      });
      if (res) this.game.audio.play('craft');
      this.renderInventory();
    };
  }

  _makeInvSlot(container, index, type) {
    const div = document.createElement('div');
    div.className = 'inv-slot';
    div.dataset.index = index;
    this._wireSlot(div, type, index);
    container.appendChild(div);
  }

  _wireSlot(el, type, index) {
    el.onclick = () => this._slotClick(type, index, false);
    el.oncontextmenu = (e) => { e.preventDefault(); this._slotClick(type, index, true); };
    el.draggable = true;
    el.ondragstart = (e) => {
      const stack = this._getStack(type, index);
      if (!stack) { e.preventDefault(); return; }
      this._setStack(type, index, null);
      this._setCursor({ stack, source: type, index });
      e.dataTransfer.effectAllowed = 'move';
    };
    el.ondragover = (e) => e.preventDefault();
    el.ondrop = (e) => {
      e.preventDefault();
      if (this.heldCursor) this._placeCursor(type, index);
    };
    el.ondragend = () => {
      const cur = this.heldCursor;
      if (cur && this._getStack(cur.source, cur.index) === null) {
        this._setStack(cur.source, cur.index, cur.stack);
      }
      this._clearCursor();
    };
  }

  _getStack(type, index) {
    return type === 'craft' ? this.game.crafting.grid[index] : this.game.inventory.slots[index];
  }
  _setStack(type, index, stack) {
    if (type === 'craft') this.game.crafting.grid[index] = stack;
    else this.game.inventory.slots[index] = stack;
  }

  _slotClick(type, index, rightClick) {
    const cur = this.heldCursor;
    const stack = this._getStack(type, index);
    if (!cur) {
      if (!stack) return;
      if (rightClick) {
        // split half into cursor
        const half = Math.ceil(stack.count / 2);
        const rest = stack.count - half;
        this._setCursor({ stack: { ...stack, count: half }, source: type, index });
        if (rest <= 0) this._setStack(type, index, null);
        else stack.count = rest;
      } else {
        this._setCursor({ stack, source: type, index });
        this._setStack(type, index, null);
      }
    } else {
      if (rightClick && !stack) {
        const one = { ...cur.stack, count: 1 };
        this._setStack(type, index, one);
        cur.stack.count -= 1;
        if (cur.stack.count <= 0) this._clearCursor();
      } else {
        this._placeCursor(type, index);
      }
    }
    this.renderInventory();
  }

  _placeCursor(type, index) {
    const cur = this.heldCursor;
    if (!cur) return;
    const target = this._getStack(type, index);
    const def = getItemDef(cur.stack.id);
    if (!target) {
      this._setStack(type, index, cur.stack);
      this._clearCursor();
    } else if (target.id === cur.stack.id && def && def.stack > 1 && target.count < def.stack) {
      const move = Math.min(def.stack - target.count, cur.stack.count);
      target.count += move;
      cur.stack.count -= move;
      if (cur.stack.count <= 0) this._clearCursor();
    } else {
      // swap
      this._setStack(type, index, cur.stack);
      this._setCursor({ stack: target, source: type, index });
    }
    this.renderInventory();
  }

  _setCursor(data) {
    this.heldCursor = data;
    const el = document.createElement('div');
    el.id = 'held-item';
    el.innerHTML = makeIcon(getItemDef(data.stack.id));
    this._clearCursorEl();
    document.body.appendChild(el);
    this._cursorEl = el;
    const move = (e) => { if (this._cursorEl) { this._cursorEl.style.left = e.clientX + 'px'; this._cursorEl.style.top = e.clientY + 'px'; } };
    window.addEventListener('mousemove', move);
    this._cursorMove = move;
    this.renderInventory();
  }
  _clearCursorEl() {
    if (this._cursorEl) { this._cursorEl.remove(); this._cursorEl = null; }
    if (this._cursorMove) { window.removeEventListener('mousemove', this._cursorMove); this._cursorMove = null; }
  }
  _clearCursor() { this.heldCursor = null; this._clearCursorEl(); this.renderInventory(); }

  renderInventory() {
    const inv = this.game.inventory;
    const craft = this.game.crafting;
    const all = [...document.querySelectorAll('#inv-grid .inv-slot, #inv-hotbar .inv-slot')];
    for (const el of all) {
      const i = Number(el.dataset.index);
      const s = inv.slots[i];
      const def = s ? getItemDef(s.id) : null;
      el.innerHTML = `${def ? makeIcon(def) : ''}${s && s.count > 1 ? `<span class="slot-count">${s.count}</span>` : ''}`;
      el.classList.toggle('selected-slot', i === inv.selected);
    }
    document.querySelectorAll('#craft-grid .craft-slot').forEach(el => {
      const i = Number(el.dataset.craftIndex);
      const s = craft.grid[i];
      const def = s ? getItemDef(s.id) : null;
      el.innerHTML = `${def ? makeIcon(def) : ''}${s && s.count > 1 ? `<span class="slot-count">${s.count}</span>` : ''}`;
    });
    const preview = craft.getOutputPreview();
    const out = this.el('craft-output');
    if (preview) {
      const def = getItemDef(preview.stack.id);
      out.innerHTML = `${makeIcon(def)}${preview.stack.count > 1 ? `<span class="slot-count">${preview.stack.count}</span>` : ''}`;
    } else out.innerHTML = '';
    this.renderRecipes();
    this.renderHotbar();
  }

  renderRecipes() {
    const inv = this.game.inventory;
    const box = this.el('recipe-list');
    box.innerHTML = RECIPES.map(r => {
      const def = getItemDef(r.out.id);
      const ok = inv.has(r.needs);
      const cost = r.needs.map(n => `${n.count}× ${getItemDef(n.id)?.name || n.id}`).join(', ');
      return `<div class="recipe-item ${ok ? 'craftable' : 'not-craftable'}" data-recipe="${r.id}">
        <span class="recipe-icon ${def.type !== 'block' ? 'tool-icon' : ''}" style="${def.type === 'block' ? `background:${def.color}` : `color:${def.color}`}">${def.type !== 'block' ? def.icon : ''}</span>
        <span class="recipe-name">${escapeHtml(r.name)}</span>
        <span class="recipe-cost">${escapeHtml(cost)}</span>
      </div>`;
    }).join('');
    box.querySelectorAll('[data-recipe]').forEach(el => {
      el.onclick = () => {
        const res = this.game.crafting.craft(el.dataset.recipe);
        if (res) {
          this.game.audio.play('craft');
          this.renderInventory();
          this.updateHud();
        }
      };
    });
  }
}
