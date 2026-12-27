// BLOCKCRAFT - Shared constants and definitions

export const WORLD_SIZE = 64; // limited world (width/depth). User requested limited world.
export const WORLD_HEIGHT = 64;
export const CHUNK_SIZE = 16;
export const WATER_LEVEL = 18;
export const BASE_HEIGHT = 20;
export const GRAVITY = 28;
export const JUMP_VELOCITY = 9.5;
export const PLAYER_HEIGHT = 1.7;
export const PLAYER_RADIUS = 0.3;
export const MAX_REACH = 5;

export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WOOD: 5,
  LEAVES: 6,
  WATER: 7,
  COAL_ORE: 8,
  IRON_ORE: 9,
  PLANKS: 10,
  COBBLE: 11,
  CRAFTING_TABLE: 12,
  GLASS: 13,
  BRICK: 14,
  CACTUS: 15,
  BEDROCK: 16,
  SNOW: 17,
  FURNACE: 18,
  CHEST: 19,
  DOOR: 20,
  FARMLAND: 21,
  WHEAT: 22,
  TORCH: 23,
};

export const BLOCK_DEFS = {
  [BLOCK.GRASS]:          { id: BLOCK.GRASS, name: 'Grass Block',    solid: true,  transparent: false, breakTime: 0.75, drop: BLOCK.DIRT,  placeable: true,  color: '#6aaa3a', top: '#78c84a', side: '#7a5a3a', bottom: '#6b4f35' },
  [BLOCK.DIRT]:           { id: BLOCK.DIRT, name: 'Dirt',           solid: true,  transparent: false, breakTime: 0.7,  drop: BLOCK.DIRT,  placeable: true,  color: '#7a5a3a' },
  [BLOCK.STONE]:          { id: BLOCK.STONE, name: 'Stone',          solid: true,  transparent: false, breakTime: 2.2,  drop: BLOCK.COBBLE,placeable: true,  color: '#808080', tool: 'pickaxe' },
  [BLOCK.SAND]:           { id: BLOCK.SAND, name: 'Sand',           solid: true,  transparent: false, breakTime: 0.65, drop: BLOCK.SAND,  placeable: true,  color: '#dbc67b' },
  [BLOCK.WOOD]:           { id: BLOCK.WOOD, name: 'Wood Log',       solid: true,  transparent: false, breakTime: 1.4,  drop: BLOCK.WOOD,  placeable: true,  color: '#7a5832', top: '#b08a5a', side: '#7a5832' },
  [BLOCK.LEAVES]:         { id: BLOCK.LEAVES, name: 'Leaves',         solid: true,  transparent: true,  breakTime: 0.35, drop: null,        placeable: true,  color: '#5a9a3a' },
  [BLOCK.WATER]:          { id: BLOCK.WATER, name: 'Water',          solid: false, transparent: true,  breakTime: 99,   drop: null,        placeable: false, color: '#3f7fd0', liquid: true },
  [BLOCK.COAL_ORE]:       { id: BLOCK.COAL_ORE, name: 'Coal Ore',     solid: true,  transparent: false, breakTime: 2.8,  drop: BLOCK.COAL_ORE, placeable: true, color: '#6e6e6e', tool: 'pickaxe' },
  [BLOCK.IRON_ORE]:       { id: BLOCK.IRON_ORE, name: 'Iron Ore',     solid: true,  transparent: false, breakTime: 3.2,  drop: BLOCK.IRON_ORE, placeable: true, color: '#8a7a6a', tool: 'pickaxe' },
  [BLOCK.PLANKS]:         { id: BLOCK.PLANKS, name: 'Wood Planks',    solid: true,  transparent: false, breakTime: 1.2,  drop: BLOCK.PLANKS, placeable: true, color: '#b88f56' },
  [BLOCK.COBBLE]:         { id: BLOCK.COBBLE, name: 'Cobblestone',    solid: true,  transparent: false, breakTime: 2.4,  drop: BLOCK.COBBLE, placeable: true, color: '#6f6f6f', tool: 'pickaxe' },
  [BLOCK.CRAFTING_TABLE]: { id: BLOCK.CRAFTING_TABLE, name: 'Crafting Table', solid: true, transparent: false, breakTime: 1.6, drop: BLOCK.CRAFTING_TABLE, placeable: true, color: '#9a6a3a', top: '#c28a52' },
  [BLOCK.GLASS]:          { id: BLOCK.GLASS, name: 'Glass',          solid: true,  transparent: true,  breakTime: 0.4,  drop: null,        placeable: true,  color: '#c7e6f2' },
  [BLOCK.BRICK]:          { id: BLOCK.BRICK, name: 'Bricks',         solid: true,  transparent: false, breakTime: 2.0,  drop: BLOCK.BRICK, placeable: true,  color: '#9a5a4a' },
  [BLOCK.CACTUS]:         { id: BLOCK.CACTUS, name: 'Cactus',        solid: true,  transparent: false, breakTime: 0.6,  drop: BLOCK.CACTUS,placeable: true,  color: '#5f9a4a' },
  [BLOCK.BEDROCK]:        { id: BLOCK.BEDROCK, name: 'Bedrock',      solid: true,  transparent: false, breakTime: Infinity, drop: null,     placeable: false, color: '#3a3a3a' },
  [BLOCK.SNOW]:           { id: BLOCK.SNOW, name: 'Snow',           solid: true,  transparent: false, breakTime: 0.5,  drop: BLOCK.SNOW,  placeable: true,  color: '#eef3f7' },
  [BLOCK.FURNACE]:        { id: BLOCK.FURNACE, name: 'Furnace',      solid: true,  transparent: false, breakTime: 2.5,  drop: BLOCK.FURNACE, placeable: true, color: '#6a6a6a', tool: 'pickaxe', interact: true },
  [BLOCK.CHEST]:          { id: BLOCK.CHEST, name: 'Chest',          solid: true,  transparent: false, breakTime: 1.8,  drop: BLOCK.CHEST, placeable: true, color: '#a06c34', interact: true },
  [BLOCK.DOOR]:           { id: BLOCK.DOOR, name: 'Oak Door',        solid: true,  transparent: false, breakTime: 1.2,  drop: BLOCK.DOOR, placeable: true, color: '#9a6a3a', interact: true },
  [BLOCK.FARMLAND]:       { id: BLOCK.FARMLAND, name: 'Farmland',    solid: true,  transparent: false, breakTime: 0.6,  drop: BLOCK.DIRT, placeable: false, color: '#5a3f28' },
  [BLOCK.WHEAT]:          { id: BLOCK.WHEAT, name: 'Wheat Crop',     solid: false, transparent: true,  breakTime: 0.2,  drop: null,        placeable: false, color: '#d4b452' },
  [BLOCK.TORCH]:          { id: BLOCK.TORCH, name: 'Torch',          solid: false, transparent: true,  breakTime: 0.1,  drop: BLOCK.TORCH, placeable: true, color: '#ffcc55', light: true },
};

export const ITEM_DEFS = {
  // blocks map to block defs automatically
  stick:        { id: 'stick', name: 'Stick', type: 'item', stack: 64, icon: '/', color: '#9a7a4a' },
  wood_pickaxe: { id: 'wood_pickaxe', name: 'Wood Pickaxe', type: 'tool', toolType: 'pickaxe', tier: 1, power: 1.8, durability: 60, stack: 1, icon: '⛏', color: '#a67c52' },
  stone_pickaxe:{ id: 'stone_pickaxe', name: 'Stone Pickaxe', type: 'tool', toolType: 'pickaxe', tier: 2, power: 2.4, durability: 132, stack: 1, icon: '⛏', color: '#8a8a8a' },
  iron_pickaxe: { id: 'iron_pickaxe', name: 'Iron Pickaxe', type: 'tool', toolType: 'pickaxe', tier: 3, power: 3.0, durability: 250, stack: 1, icon: '⛏', color: '#d6d6d6' },
  wood_axe:     { id: 'wood_axe', name: 'Wood Axe', type: 'tool', toolType: 'axe', tier: 1, power: 1.8, durability: 60, stack: 1, icon: '🪓', color: '#a67c52' },
  stone_axe:    { id: 'stone_axe', name: 'Stone Axe', type: 'tool', toolType: 'axe', tier: 2, power: 2.3, durability: 132, stack: 1, icon: '🪓', color: '#8a8a8a' },
  wood_shovel:  { id: 'wood_shovel', name: 'Wood Shovel', type: 'tool', toolType: 'shovel', tier: 1, power: 1.8, durability: 60, stack: 1, icon: ' shovel', color: '#a67c52' },
  stone_shovel: { id: 'stone_shovel', name: 'Stone Shovel', type: 'tool', toolType: 'shovel', tier: 2, power: 2.3, durability: 132, stack: 1, icon: 'shovel', color: '#8a8a8a' },
  wood_sword:   { id: 'wood_sword', name: 'Wood Sword', type: 'tool', toolType: 'sword', tier: 1, power: 1.5, damage: 4, durability: 60, stack: 1, icon: '🗡', color: '#a67c52' },
  stone_sword:  { id: 'stone_sword', name: 'Stone Sword', type: 'tool', toolType: 'sword', tier: 2, power: 1.8, damage: 6, durability: 132, stack: 1, icon: '🗡', color: '#8a8a8a' },
  apple:        { id: 'apple', name: 'Apple', type: 'food', stack: 16, food: 4, heal: 1, icon: '🍎', color: '#d94a3a' },
  raw_meat:     { id: 'raw_meat', name: 'Raw Meat', type: 'food', stack: 16, food: 3, heal: 0, icon: '🥩', color: '#c86a5a' },
  cooked_meat:  { id: 'cooked_meat', name: 'Cooked Meat', type: 'food', stack: 16, food: 7, heal: 2, icon: '🍖', color: '#a85a3a' },
};

export const RECIPES = [
  { id: 'planks', name: 'Wood Planks', out: { id: BLOCK.PLANKS, count: 4 }, needs: [{ id: BLOCK.WOOD, count: 1 }] },
  { id: 'sticks', name: 'Sticks', out: { id: 'stick', count: 4 }, needs: [{ id: BLOCK.PLANKS, count: 2 }] },
  { id: 'crafting_table', name: 'Crafting Table', out: { id: BLOCK.CRAFTING_TABLE, count: 1 }, needs: [{ id: BLOCK.PLANKS, count: 4 }] },
  { id: 'wood_pickaxe', name: 'Wood Pickaxe', out: { id: 'wood_pickaxe', count: 1 }, needs: [{ id: BLOCK.PLANKS, count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'stone_pickaxe', name: 'Stone Pickaxe', out: { id: 'stone_pickaxe', count: 1 }, needs: [{ id: BLOCK.COBBLE, count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'iron_pickaxe', name: 'Iron Pickaxe', out: { id: 'iron_pickaxe', count: 1 }, needs: [{ id: BLOCK.IRON_ORE, count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'wood_axe', name: 'Wood Axe', out: { id: 'wood_axe', count: 1 }, needs: [{ id: BLOCK.PLANKS, count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'stone_axe', name: 'Stone Axe', out: { id: 'stone_axe', count: 1 }, needs: [{ id: BLOCK.COBBLE, count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'wood_shovel', name: 'Wood Shovel', out: { id: 'wood_shovel', count: 1 }, needs: [{ id: BLOCK.PLANKS, count: 1 }, { id: 'stick', count: 2 }] },
  { id: 'stone_shovel', name: 'Stone Shovel', out: { id: 'stone_shovel', count: 1 }, needs: [{ id: BLOCK.COBBLE, count: 1 }, { id: 'stick', count: 2 }] },
  { id: 'wood_sword', name: 'Wood Sword', out: { id: 'wood_sword', count: 1 }, needs: [{ id: BLOCK.PLANKS, count: 2 }, { id: 'stick', count: 1 }] },
  { id: 'stone_sword', name: 'Stone Sword', out: { id: 'stone_sword', count: 1 }, needs: [{ id: BLOCK.COBBLE, count: 2 }, { id: 'stick', count: 1 }] },
  { id: 'bricks', name: 'Bricks', out: { id: BLOCK.BRICK, count: 4 }, needs: [{ id: BLOCK.COBBLE, count: 2 }, { id: BLOCK.DIRT, count: 2 }] },
  { id: 'glass', name: 'Glass', out: { id: BLOCK.GLASS, count: 2 }, needs: [{ id: BLOCK.SAND, count: 2 }] },
];

export function getItemDef(id) {
  if (typeof id === 'number') {
    const b = BLOCK_DEFS[id];
    if (!b) return null;
    return { id, name: b.name, type: 'block', stack: 64, placeable: b.placeable, blockId: id, color: b.color, top: b.top, side: b.side, bottom: b.bottom };
  }
  return ITEM_DEFS[id] || null;
}

export function isSolid(blockId) {
  const def = BLOCK_DEFS[blockId];
  return !!def && def.solid && !def.liquid;
}

export function isLiquid(blockId) {
  const def = BLOCK_DEFS[blockId];
  return !!def && !!def.liquid;
}

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
export function choice(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function makeRng(seedStr) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr || 'blockcraft');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
