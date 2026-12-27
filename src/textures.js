import * as THREE from 'three';
import { BLOCK } from './constants.js';

function makeCanvas(size = 16) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx, size };
}

function noiseFill(ctx, size, base, variance = 18, alpha = 1) {
  ctx.fillStyle = base;
  ctx.globalAlpha = 1;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = (Math.random() * variance * 2 - variance) | 0;
      ctx.fillStyle = `rgba(${n > 0 ? 255 : 0},${n > 0 ? 255 : 0},${n > 0 ? 255 : 0},${Math.abs(n) / 120})`;
      ctx.fillRect(x, y, 1, 1);
      // subtle extra speckle
      if (Math.random() < 0.12) {
        ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  ctx.globalAlpha = alpha;
}

function speckles(ctx, size, color, count, a = 0.35) {
  ctx.fillStyle = color;
  ctx.globalAlpha = a;
  for (let i = 0; i < count; i++) {
    ctx.fillRect((Math.random() * size) | 0, (Math.random() * size) | 0, 1, 1);
  }
  ctx.globalAlpha = 1;
}

function borderShade(ctx, size, dark = 'rgba(0,0,0,0.18)', light = 'rgba(255,255,255,0.12)') {
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, size, 1);
  ctx.fillRect(0, 0, 1, size);
  ctx.fillStyle = dark;
  ctx.fillRect(0, size - 1, size, 1);
  ctx.fillRect(size - 1, 0, 1, size);
}

function makeTexture(drawFn, size = 16, opts = {}) {
  const { c, ctx } = makeCanvas(size);
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.transparent) tex.transparent = true;
  tex.needsUpdate = true;
  return tex;
}

function dirtTex(base = '#7a5a3a') {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, base, 18);
    speckles(ctx, s, '#5a3f28', 28, 0.35);
    speckles(ctx, s, '#9a7652', 18, 0.2);
  });
}

function grassTopTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#6fb344', 20);
    speckles(ctx, s, '#4f8f2f', 40, 0.35);
    speckles(ctx, s, '#8fd85a', 30, 0.25);
  });
}

function grassSideTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#7a5a3a', 18);
    speckles(ctx, s, '#5a3f28', 24, 0.35);
    // grass top band
    ctx.fillStyle = '#6fb344';
    ctx.fillRect(0, 0, s, 4);
    for (let x = 0; x < s; x++) {
      const h = 3 + ((Math.random() * 3) | 0);
      ctx.fillStyle = Math.random() > 0.5 ? '#6fb344' : '#5f9a38';
      ctx.fillRect(x, 0, 1, h);
    }
    speckles(ctx, s, '#8fd85a', 10, 0.25);
  });
}

function stoneTex(base = '#808080', ore = null) {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, base, 22);
    speckles(ctx, s, '#5f5f5f', 36, 0.35);
    speckles(ctx, s, '#a0a0a0', 24, 0.2);
    if (ore) {
      for (let i = 0; i < 10; i++) {
        const x = 2 + ((Math.random() * (s - 4)) | 0);
        const y = 2 + ((Math.random() * (s - 4)) | 0);
        ctx.fillStyle = ore;
        ctx.fillRect(x, y, 2, 1);
        ctx.fillRect(x + (Math.random() > 0.5 ? 1 : 0), y + 1, 1, 1);
      }
    }
  });
}

function sandTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#dbc67b', 14);
    speckles(ctx, s, '#c9b068', 30, 0.3);
    speckles(ctx, s, '#efe2a0', 16, 0.25);
  });
}

function woodSideTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#6f4f2d', 10);
    for (let x = 2; x < s; x += 4) {
      ctx.fillStyle = 'rgba(40,25,12,0.35)';
      ctx.fillRect(x + ((Math.random() * 2) | 0), 0, 1, s);
    }
    speckles(ctx, s, '#8a6238', 14, 0.2);
  });
}
function woodTopTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#b08a5a', 10);
    ctx.strokeStyle = 'rgba(90,60,30,0.35)';
    for (let r = 2; r < 8; r += 2) {
      ctx.beginPath();
      ctx.arc(8, 8, r + Math.random() * 0.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a5a3a';
    ctx.fillRect(7, 7, 2, 2);
  });
}

function leavesTex() {
  return makeTexture((ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    noiseFill(ctx, s, '#5f9f3a', 18);
    speckles(ctx, s, '#3f7a28', 45, 0.35);
    speckles(ctx, s, '#8fd85a', 20, 0.2);
    // punch a few transparent holes
    for (let i = 0; i < 18; i++) {
      ctx.clearRect((Math.random() * s) | 0, (Math.random() * s) | 0, 1, 1);
    }
  }, 16, { transparent: true });
}

function waterTex() {
  return makeTexture((ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(55, 120, 210, 0.72)';
    ctx.fillRect(0, 0, s, s);
    speckles(ctx, s, '#8fc8ff', 20, 0.25);
    speckles(ctx, s, '#2a5f9f', 16, 0.2);
  }, 16, { transparent: true });
}

function planksTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#b88f56', 10);
    for (let y = 0; y < s; y += 4) {
      ctx.fillStyle = 'rgba(70,45,20,0.25)';
      ctx.fillRect(0, y, s, 1);
    }
    for (let y = 0; y < s; y += 4) {
      const offset = (y / 4) % 2 === 0 ? 0 : 8;
      ctx.fillStyle = 'rgba(70,45,20,0.2)';
      ctx.fillRect(offset, y, 1, 4);
    }
    speckles(ctx, s, '#d4ad74', 12, 0.2);
  });
}

function cobbleTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#7a7a7a', 18);
    const stones = [
      [1,1,6,5],[8,1,7,4],[1,7,5,4],[7,6,8,5],[5,12,10,3],[1,12,3,3]
    ];
    stones.forEach(([x,y,w,h]) => {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(x, y+h-1, w, 1);
      ctx.fillRect(x+w-1, y, 1, h);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, y, w, 1);
      ctx.fillRect(x, y, 1, h);
    });
  });
}

function brickTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#9a5a4a', 14);
    ctx.fillStyle = '#cbb9a8';
    for (let y = 0; y < s; y += 4) {
      ctx.fillRect(0, y, s, 1);
      const off = (y / 4) % 2 === 0 ? 0 : 4;
      for (let x = -4; x < s; x += 8) ctx.fillRect(x + off, y, 1, 4);
    }
  });
}

function glassTex() {
  return makeTexture((ctx, s) => {
    ctx.clearRect(0,0,s,s);
    ctx.fillStyle = 'rgba(190, 225, 240, 0.35)';
    ctx.fillRect(0,0,s,s);
    ctx.strokeStyle = 'rgba(230,250,255,0.9)';
    ctx.strokeRect(0.5,0.5,s-1,s-1);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.moveTo(3,12); ctx.lineTo(6,9); ctx.moveTo(5,13); ctx.lineTo(10,8); ctx.stroke();
  }, 16, { transparent: true });
}

function craftingTopTex() {
  return makeTexture((ctx, s) => {
    planksTex().image && null;
    noiseFill(ctx, s, '#b07a48', 10);
    for (let y = 0; y < s; y += 4) { ctx.fillStyle = 'rgba(70,45,20,0.2)'; ctx.fillRect(0,y,s,1); }
    ctx.strokeStyle = '#5a3a1e';
    ctx.lineWidth = 1;
    ctx.strokeRect(3.5,3.5,9,9);
    ctx.beginPath(); ctx.moveTo(8,3.5); ctx.lineTo(8,12.5); ctx.moveTo(3.5,8); ctx.lineTo(12.5,8); ctx.stroke();
    // tools
    ctx.fillStyle = '#6a6a6a'; ctx.fillRect(2,2,2,2); ctx.fillRect(12,12,2,2);
  });
}
function craftingSideTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#9a6a3a', 12);
    for (let y = 0; y < s; y += 4) { ctx.fillStyle = 'rgba(60,35,15,0.22)'; ctx.fillRect(0,y,s,1); }
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(2,4,4,4); ctx.fillRect(10,8,4,4);
  });
}

function bedrockTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#3f3f3f', 28);
    speckles(ctx, s, '#222', 45, 0.5);
    speckles(ctx, s, '#666', 20, 0.25);
  });
}
function snowTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#eef3f7', 8);
    speckles(ctx, s, '#d8e4ef', 20, 0.4);
  });
}
function cactusTex() {
  return makeTexture((ctx, s) => {
    noiseFill(ctx, s, '#5f9a4a', 14);
    for (let x = 2; x < s; x += 4) {
      ctx.fillStyle = 'rgba(20,50,15,0.25)';
      ctx.fillRect(x, 0, 1, s);
    }
    speckles(ctx, s, '#86c86a', 10, 0.2);
  });
}

export function createTextureManager() {
  const textures = {
    grassTop: grassTopTex(),
    grassSide: grassSideTex(),
    dirt: dirtTex('#7a5a3a'),
    stone: stoneTex('#808080'),
    coal: stoneTex('#808080', '#2f2f2f'),
    iron: stoneTex('#808080', '#d2b08a'),
    sand: sandTex(),
    woodSide: woodSideTex(),
    woodTop: woodTopTex(),
    leaves: leavesTex(),
    water: waterTex(),
    planks: planksTex(),
    cobble: cobbleTex(),
    brick: brickTex(),
    glass: glassTex(),
    craftTop: craftingTopTex(),
    craftSide: craftingSideTex(),
    bedrock: bedrockTex(),
    snow: snowTex(),
    cactus: cactusTex(),
  };

  // Materials per block. For simplicity use MeshLambertMaterial (fast).
  function mat(tex, opts = {}) {
    return new THREE.MeshLambertMaterial({
      map: tex,
      transparent: !!opts.transparent,
      opacity: opts.opacity ?? 1,
      alphaTest: opts.transparent ? 0.2 : 0,
      color: opts.color ?? 0xffffff,
      vertexColors: true,
      side: THREE.FrontSide
    });
  }

  const materials = {
    [BLOCK.GRASS]: [mat(textures.grassSide), mat(textures.grassSide), mat(textures.grassTop), mat(textures.dirt), mat(textures.grassSide), mat(textures.grassSide)],
    [BLOCK.DIRT]: mat(textures.dirt),
    [BLOCK.STONE]: mat(textures.stone),
    [BLOCK.SAND]: mat(textures.sand),
    [BLOCK.WOOD]: [mat(textures.woodSide), mat(textures.woodSide), mat(textures.woodTop), mat(textures.woodTop), mat(textures.woodSide), mat(textures.woodSide)],
    [BLOCK.LEAVES]: mat(textures.leaves, { transparent: true }),
    [BLOCK.WATER]: mat(textures.water, { transparent: true, opacity: 0.72 }),
    [BLOCK.COAL_ORE]: mat(textures.coal),
    [BLOCK.IRON_ORE]: mat(textures.iron),
    [BLOCK.PLANKS]: mat(textures.planks),
    [BLOCK.COBBLE]: mat(textures.cobble),
    [BLOCK.CRAFTING_TABLE]: [mat(textures.craftSide), mat(textures.craftSide), mat(textures.craftTop), mat(textures.planks), mat(textures.craftSide), mat(textures.craftSide)],
    [BLOCK.GLASS]: mat(textures.glass, { transparent: true, opacity: 0.55 }),
    [BLOCK.BRICK]: mat(textures.brick),
    [BLOCK.CACTUS]: mat(textures.cactus),
    [BLOCK.BEDROCK]: mat(textures.bedrock),
    [BLOCK.SNOW]: mat(textures.snow),
    [BLOCK.FURNACE]: mat(textures.cobble, { color: 0x8a8a8a }),
    [BLOCK.CHEST]: mat(textures.planks, { color: 0xd8a45c }),
    [BLOCK.DOOR]: mat(textures.planks, { color: 0xc08a52 }),
    [BLOCK.FARMLAND]: mat(textures.dirt, { color: 0x8a6340 }),
    [BLOCK.WHEAT]: mat(textures.grassTop, { color: 0xe8c968, transparent: true, opacity: 0.9 }),
    [BLOCK.TORCH]: mat(textures.planks, { color: 0xffd36a, transparent: true, opacity: 0.95 }),
  };

  function getMaterial(blockId) {
    return materials[blockId] || materials[BLOCK.DIRT];
  }

  // For merged chunk geometry we use one material per texture key. We'll build lookup.
  const matCache = new Map();
  function getMatSingle(key, tex, opts = {}) {
    if (!matCache.has(key)) matCache.set(key, mat(tex, opts));
    return matCache.get(key);
  }

  // face materials by (blockId, face) for mesher
  function getFaceMaterial(blockId, face) {
    // face: 0=px,1=nx,2=py,3=ny,4=pz,5=nz
    const m = materials[blockId] || materials[BLOCK.DIRT];
    if (Array.isArray(m)) return m[face] || m[0];
    return m;
  }

  return { textures, materials, getMaterial, getFaceMaterial };
}
