import { getItemDef } from './constants.js';

export class Inventory {
  constructor() {
    this.slots = new Array(36).fill(null); // 0..8 hotbar, 9..35 backpack
    this.selected = 0;
  }

  cloneStack(s) {
    return s ? { ...s } : null;
  }

  getItem(id, count = 1, durability = null) {
    const def = getItemDef(id);
    if (!def) return null;
    const stack = { id, count: Math.min(count, def.stack) };
    if (def.type === 'tool') stack.durability = durability ?? def.durability;
    return stack;
  }

  add(id, count = 1, durability = null) {
    const def = getItemDef(id);
    if (!def) return 0;
    let remaining = count;
    // stack into existing
    if (def.stack > 1) {
      for (let i = 0; i < 36 && remaining > 0; i++) {
        const s = this.slots[i];
        if (s && s.id === id && s.count < def.stack) {
          const take = Math.min(def.stack - s.count, remaining);
          s.count += take;
          remaining -= take;
        }
      }
    }
    // empty slots
    for (let i = 0; i < 36 && remaining > 0; i++) {
      if (!this.slots[i]) {
        const take = Math.min(def.stack, remaining);
        this.slots[i] = this.getItem(id, take, durability);
        remaining -= take;
      }
    }
    return count - remaining;
  }

  countOf(id) {
    let n = 0;
    for (const s of this.slots) if (s && s.id === id) n += s.count;
    return n;
  }

  has(ingredients) {
    return ingredients.every(ing => this.countOf(ing.id) >= ing.count);
  }

  removeItems(ingredients) {
    if (!this.has(ingredients)) return false;
    for (const ing of ingredients) {
      let need = ing.count;
      for (let i = 0; i < 36 && need > 0; i++) {
        const s = this.slots[i];
        if (s && s.id === ing.id) {
          const take = Math.min(s.count, need);
          s.count -= take;
          need -= take;
          if (s.count <= 0) this.slots[i] = null;
        }
      }
    }
    return true;
  }

  getHeld() { return this.slots[this.selected]; }
  getHeldDef() { const s = this.getHeld(); return s ? getItemDef(s.id) : null; }

  consumeHeld(n = 1, damageTool = false) {
    const s = this.slots[this.selected];
    if (!s) return;
    const def = getItemDef(s.id);
    if (damageTool && def?.type === 'tool') {
      s.durability = (s.durability ?? def.durability) - 1;
      if (s.durability <= 0) this.slots[this.selected] = null;
      return;
    }
    s.count -= n;
    if (s.count <= 0) this.slots[this.selected] = null;
  }

  swap(a, b) {
    if (a < 0 || b < 0 || a >= 36 || b >= 36 || a === b) return;
    const sa = this.slots[a], sb = this.slots[b];
    if (sa && sb && sa.id === sb.id && getItemDef(sa.id).stack > 1) {
      const max = getItemDef(sa.id).stack;
      const move = Math.min(max - sb.count, sa.count);
      if (move > 0) {
        sb.count += move;
        sa.count -= move;
        if (sa.count <= 0) this.slots[a] = null;
        return;
      }
    }
    this.slots[a] = sb;
    this.slots[b] = sa;
  }

  splitFrom(a, b) {
    // right-click: split half from a into b
    const sa = this.slots[a];
    if (!sa) return;
    if (!this.slots[b]) {
      const half = Math.ceil(sa.count / 2);
      const rest = sa.count - half;
      this.slots[b] = { ...sa, count: half };
      sa.count = rest;
      if (sa.count <= 0) this.slots[a] = null;
    } else if (this.slots[b].id === sa.id && getItemDef(sa.id).stack > 1) {
      const max = getItemDef(sa.id).stack;
      const move = Math.min(1, max - this.slots[b].count, sa.count);
      if (move > 0) {
        this.slots[b].count += move;
        sa.count -= move;
        if (sa.count <= 0) this.slots[a] = null;
      }
    } else {
      this.swap(a, b);
    }
  }

  select(i) {
    this.selected = ((i % 9) + 9) % 9;
  }

  dropSelected() {
    const s = this.slots[this.selected];
    if (!s) return null;
    this.slots[this.selected] = null;
    return s;
  }

  giveStarterKit(creative = false) {
    if (creative) {
      const items = [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15, 17];
      items.forEach((id, i) => { this.slots[i] = this.getItem(id, 64); });
      this.slots[9] = this.getItem('wood_pickaxe', 1);
      this.slots[10] = this.getItem('wood_axe', 1);
      this.slots[11] = this.getItem('apple', 16);
      return;
    }
    // Survival starter: a couple apples to avoid instant starvation
    this.slots[0] = this.getItem('wood_pickaxe', 1);
    this.slots[1] = this.getItem('apple', 3);
  }

  serialize() {
    return { slots: this.slots.map(s => s ? { ...s } : null), selected: this.selected };
  }

  deserialize(d) {
    if (!d) return;
    if (Array.isArray(d.slots)) {
      this.slots = new Array(36).fill(null);
      for (let i = 0; i < Math.min(36, d.slots.length); i++) {
        const s = d.slots[i];
        this.slots[i] = s && getItemDef(s.id) ? { ...s } : null;
      }
    }
    this.selected = d.selected ?? 0;
  }
}
