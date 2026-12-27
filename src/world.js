import { BLOCK, BLOCK_DEFS, WORLD_SIZE, WORLD_HEIGHT, WATER_LEVEL, BASE_HEIGHT, isSolid } from './constants.js';
import { ValueNoise2D } from './noise.js';

export class World {
  constructor(seed = 'blockcraft', size = WORLD_SIZE, height = WORLD_HEIGHT) {
    this.seed = String(seed);
    this.size = size;
    this.height = height;
    this.data = new Uint8Array(size * height * size);
    this.modifications = new Map(); // "x,y,z" -> blockId (overrides generation)
    this.noise = new ValueNoise2D(this.seed + ':terrain');
    this.biomeNoise = new ValueNoise2D(this.seed + ':biome');
    this.moistureNoise = new ValueNoise2D(this.seed + ':moisture');
    this.caveNoise = new ValueNoise2D(this.seed + ':caves');
    this.riverNoise = new ValueNoise2D(this.seed + ':river');
    this.heightMap = new Int16Array(size * size);
    this.biomeMap = new Uint8Array(size * size);
    this.chunks = new Map(); // "cx,cz" -> Chunk
    this.textureManager = null;
    this.generate();
  }

  inBounds(x, y, z) {
    return x >= 0 && x < this.size && z >= 0 && z < this.size && y >= 0 && y < this.height;
  }

  index(x, y, z) {
    return (y * this.size + z) * this.size + x;
  }

  getBlock(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (!this.inBounds(x, y, z)) return BLOCK.AIR;
    return this.data[this.index(x, y, z)];
  }

  setBlock(x, y, z, id, recordMod = true) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (!this.inBounds(x, y, z)) return false;
    const key = `${x},${y},${z}`;
    if (recordMod) this.modifications.set(key, id);
    const idx = this.index(x, y, z);
    if (this.data[idx] === id) return true;
    this.data[idx] = id;
    this.markDirtyForBlock(x, z);
    return true;
  }

  markDirtyForBlock(x, z) {
    const cx = Math.floor(x / 16), cz = Math.floor(z / 16);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const c = this.chunks.get(`${cx + dx},${cz + dz}`);
        if (c) c.dirty = true;
      }
    }
  }

  applyModifications() {
    for (const [key, id] of this.modifications) {
      const [x, y, z] = key.split(',').map(Number);
      if (this.inBounds(x, y, z)) this.data[this.index(x, y, z)] = id;
    }
  }

  generate() {
    const S = this.size, H = this.height;
    this.data.fill(BLOCK.AIR);

    // 1. Height + biome map
    for (let z = 0; z < S; z++) {
      for (let x = 0; x < S; x++) {
        const nx = x / 42, nz = z / 42;
        const temp = this.biomeNoise.fbm(nx * 0.7 + 13.3, nz * 0.7 + 5.1, 3);
        const moist = this.moistureNoise.fbm(nx * 0.8 - 7.2, nz * 0.8 + 11.7, 3);
        const hills = this.noise.fbm(nx, nz, 4);
        const mountain = this.noise.fbm(nx * 0.55 + 40, nz * 0.55 - 20, 3);

        let biome = 0; // 0 plains, 1 forest, 2 desert, 3 mountains, 4 snowy
        if (mountain > 0.68) biome = 4;
        else if (mountain > 0.59) biome = 3;
        else if (temp > 0.58 && moist < 0.45) biome = 2;
        else if (moist > 0.48) biome = 1;
        this.biomeMap[z * S + x] = biome;

        let h = BASE_HEIGHT + (hills - 0.5) * 8;
        if (biome === 3) h += (mountain - 0.59) * 65;
        if (biome === 4) h += (mountain - 0.59) * 80;
        if (biome === 2) h -= 1.5;

        // Carve a winding river using noise ridge
        const rv = this.riverNoise.fbm(x / 34 + 3, z / 34 - 9, 3);
        const riverDist = Math.abs(rv - 0.5);
        if (riverDist < 0.045) {
          h -= (0.045 - riverDist) / 0.045 * 9;
        }

        // Lake / ocean basin on south-east corner
        const dx = (x - (S * 0.78)) / (S * 0.24);
        const dz = (z - (S * 0.78)) / (S * 0.24);
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d < 1.15) h -= (1.15 - d) * 10;

        h = Math.max(3, Math.min(H - 12, Math.floor(h)));
        this.heightMap[z * S + x] = h;

        // Fill column
        for (let y = 0; y <= h; y++) {
          let id;
          if (y === 0) id = BLOCK.BEDROCK;
          else if (y === h) {
            if (biome === 2) id = BLOCK.SAND;
            else if (biome === 4 || (biome === 3 && h > 34)) id = BLOCK.SNOW;
            else if (h <= WATER_LEVEL + 1) id = BLOCK.SAND;
            else id = BLOCK.GRASS;
          } else if (y > h - 4) {
            id = (biome === 2 || h <= WATER_LEVEL + 1) ? BLOCK.SAND : BLOCK.DIRT;
          } else {
            id = BLOCK.STONE;
            // Ores
            const ore = this.caveNoise.noise2(x * 1.7 + y * 0.9, z * 1.7 - y * 0.7);
            if (y < 20 && ore > 0.91) id = BLOCK.IRON_ORE;
            else if (ore > 0.84) id = BLOCK.COAL_ORE;
          }
          this.data[this.index(x, y, z)] = id;
        }

        // Water fill
        for (let y = h + 1; y <= WATER_LEVEL; y++) {
          this.data[this.index(x, y, z)] = BLOCK.WATER;
        }
      }
    }

    // 2. Caves (carve underground tunnels)
    for (let y = 2; y < 30; y++) {
      for (let z = 1; z < S - 1; z++) {
        for (let x = 1; x < S - 1; x++) {
          const idx = this.index(x, y, z);
          if (this.data[idx] !== BLOCK.STONE && this.data[idx] !== BLOCK.COAL_ORE && this.data[idx] !== BLOCK.IRON_ORE) continue;
          const c1 = this.caveNoise.fbm(x / 11 + y * 0.13, z / 11 - y * 0.09, 2);
          const c2 = this.caveNoise.fbm(x / 7 - 31 + y * 0.08, z / 7 + 17 + y * 0.11, 2);
          const v = Math.abs(c1 - 0.5) + Math.abs(c2 - 0.5);
          if (v < 0.055 && y < this.heightMap[z * S + x] - 3) {
            this.data[idx] = BLOCK.AIR;
          }
        }
      }
    }

    // 3. Trees / vegetation
    const rng = (function(seed){ let a = 0; for(let i=0;i<seed.length;i++) a = (a * 31 + seed.charCodeAt(i)) >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })(this.seed + ':flora');

    for (let z = 2; z < S - 2; z++) {
      for (let x = 2; x < S - 2; x++) {
        const h = this.heightMap[z * S + x];
        if (h <= WATER_LEVEL + 1) continue;
        const top = this.getBlock(x, h, z);
        const biome = this.biomeMap[z * S + x];
        if (biome === 2 && top === BLOCK.SAND && rng() < 0.015) {
          const ch = 2 + Math.floor(rng() * 3);
          for (let i = 1; i <= ch; i++) this.setBlockRaw(x, h + i, z, BLOCK.CACTUS);
          continue;
        }
        if (top !== BLOCK.GRASS) continue;
        const chance = biome === 1 ? 0.035 : (biome === 0 ? 0.008 : 0.004);
        if (rng() > chance) continue;
        // ensure spacing
        let tooClose = false;
        for (let dz = -2; dz <= 2 && !tooClose; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (this.getBlock(x + dx, h + 1, z + dz) === BLOCK.WOOD) { tooClose = true; break; }
          }
        }
        if (tooClose) continue;
        const trunk = 3 + Math.floor(rng() * 3);
        for (let i = 1; i <= trunk; i++) this.setBlockRaw(x, h + i, z, BLOCK.WOOD);
        const cy = h + trunk;
        for (let dy = -1; dy <= 2; dy++) {
          const r = dy === 2 ? 1 : (dy === -1 ? 2 : 2);
          for (let dz = -r; dz <= r; dz++) {
            for (let dx = -r; dx <= r; dx++) {
              if (Math.abs(dx) === r && Math.abs(dz) === r && rng() < 0.6) continue;
              const bx = x + dx, by = cy + dy, bz = z + dz;
              if (this.inBounds(bx, by, bz) && this.getBlock(bx, by, bz) === BLOCK.AIR) {
                this.setBlockRaw(bx, by, bz, BLOCK.LEAVES);
              }
            }
          }
        }
        this.setBlockRaw(x, cy + 1, z, BLOCK.LEAVES);
      }
    }

    // Bedrock boundary walls (limited world) 1 block thick around edge at y 0..3
    for (let y = 0; y < 3; y++) {
      for (let i = 0; i < S; i++) {
        this.setBlockRaw(0, y, i, BLOCK.BEDROCK);
        this.setBlockRaw(S - 1, y, i, BLOCK.BEDROCK);
        this.setBlockRaw(i, y, 0, BLOCK.BEDROCK);
        this.setBlockRaw(i, y, S - 1, BLOCK.BEDROCK);
      }
    }

    this.applyModifications();
  }

  setBlockRaw(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
  }

  getHeight(x, z) {
    x = Math.max(0, Math.min(this.size - 1, Math.floor(x)));
    z = Math.max(0, Math.min(this.size - 1, Math.floor(z)));
    return this.heightMap[z * this.size + x];
  }

  getBiome(x, z) {
    x = Math.max(0, Math.min(this.size - 1, Math.floor(x)));
    z = Math.max(0, Math.min(this.size - 1, Math.floor(z)));
    return ['Plains', 'Forest', 'Desert', 'Mountains', 'Snowy'][this.biomeMap[z * this.size + x]];
  }

  isOpaque(x, y, z) {
    const id = this.getBlock(x, y, z);
    const def = BLOCK_DEFS[id];
    return !!def && def.solid && !def.transparent;
  }

  isSolidAt(x, y, z) { return isSolid(this.getBlock(x, y, z)); }

  findSpawn() {
    // Look for a safe grass spot near center
    const cx = Math.floor(this.size / 2), cz = Math.floor(this.size / 2);
    let best = null, bestScore = -Infinity;
    for (let r = 0; r < 14; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = cx + dx, z = cz + dz;
          if (x < 3 || x > this.size - 4 || z < 3 || z > this.size - 4) continue;
          const h = this.getHeight(x, z);
          if (h <= WATER_LEVEL + 1) continue;
          if (this.getBlock(x, h, z) !== BLOCK.GRASS) continue;
          if (this.getBlock(x, h + 1, z) !== BLOCK.AIR || this.getBlock(x, h + 2, z) !== BLOCK.AIR) continue;
          const score = -Math.abs(h - (WATER_LEVEL + 4)) - r * 0.3;
          if (score > bestScore) { bestScore = score; best = { x: x + 0.5, y: h + 1.05, z: z + 0.5 }; }
        }
      }
      if (best) break;
    }
    return best || { x: cx + 0.5, y: BASE_HEIGHT + 3, z: cz + 0.5 };
  }
}
