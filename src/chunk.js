import * as THREE from 'three';
import { BLOCK_DEFS, BLOCK, CHUNK_SIZE } from './constants.js';

const FACES = [
  { // +X
    dir: [1, 0, 0],
    corners: [[1,0,1],[1,0,0],[1,1,0],[1,1,1]],
    shade: 0.86,
    neighbors: [[[1,-1,0],[1,0,-1],[1,-1,-1]], [[1,-1,0],[1,0,1],[1,-1,1]], [[1,1,0],[1,0,1],[1,1,1]], [[1,1,0],[1,0,-1],[1,1,-1]]]
  },
  { // -X
    dir: [-1, 0, 0],
    corners: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]],
    shade: 0.76,
    neighbors: [[[-1,-1,0],[-1,0,1],[-1,-1,1]], [[-1,-1,0],[-1,0,-1],[-1,-1,-1]], [[-1,1,0],[-1,0,-1],[-1,1,-1]], [[-1,1,0],[-1,0,1],[-1,1,1]]]
  },
  { // +Y
    dir: [0, 1, 0],
    corners: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]],
    shade: 1.0,
    neighbors: [[[0,1,1],[-1,1,1],[0,1,0]], [[0,1,1],[1,1,1],[1,1,0]], [[0,1,-1],[1,1,-1],[1,1,0]], [[-1,1,-1],[0,1,-1],[0,1,0]]]
  },
  { // -Y
    dir: [0, -1, 0],
    corners: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]],
    shade: 0.55,
    neighbors: [[[-1,-1,0],[0,-1,1],[-1,-1,1]], [[1,-1,0],[0,-1,1],[1,-1,1]], [[1,-1,0],[0,-1,-1],[1,-1,-1]], [[-1,-1,0],[0,-1,-1],[-1,-1,-1]]]
  },
  { // +Z
    dir: [0, 0, 1],
    corners: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]],
    shade: 0.92,
    neighbors: [[[-1,0,1],[0,-1,1],[-1,-1,1]], [[1,0,1],[0,-1,1],[1,-1,1]], [[1,0,1],[0,1,1],[1,1,1]], [[-1,0,1],[0,1,1],[-1,1,1]]]
  },
  { // -Z
    dir: [0, 0, -1],
    corners: [[1,0,0],[0,0,0],[0,1,0],[1,1,0]],
    shade: 0.72,
    neighbors: [[[1,0,-1],[0,-1,-1],[1,-1,-1]], [[-1,0,-1],[0,-1,-1],[-1,-1,-1]], [[-1,0,-1],[0,1,-1],[-1,1,-1]], [[1,0,-1],[0,1,-1],[1,1,-1]]]
  }
];
const UVS = [[0,0],[1,0],[1,1],[0,1]];

export class Chunk {
  constructor(cx, cz, world, scene, textureManager) {
    this.cx = cx;
    this.cz = cz;
    this.world = world;
    this.scene = scene;
    this.textureManager = textureManager;
    this.dirty = true;
    this.meshes = [];
    this.group = new THREE.Group();
    this.group.name = `chunk_${cx}_${cz}`;
    this.scene.add(this.group);
  }

  build() {
    this.dispose();
    const world = this.world;
    const S = CHUNK_SIZE;
    const buckets = new Map();

    const getBucket = (material, transparent) => {
      const key = material.uuid + (transparent ? ':t' : ':o');
      let b = buckets.get(key);
      if (!b) {
        b = { material, transparent, pos: [], normal: [], uv: [], color: [], idx: [] };
        buckets.set(key, b);
      }
      return b;
    };

    const x0 = this.cx * S, z0 = this.cz * S;
    const H = world.height;

    for (let y = 0; y < H; y++) {
      for (let lz = 0; lz < S; lz++) {
        for (let lx = 0; lx < S; lx++) {
          const x = x0 + lx, z = z0 + lz;
          const id = world.getBlock(x, y, z);
          if (id === BLOCK.AIR) continue;
          const def = BLOCK_DEFS[id];
          if (!def) continue;
          const isTrans = !!def.transparent;
          const isWater = !!def.liquid;

          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            const nx = x + face.dir[0], ny = y + face.dir[1], nz = z + face.dir[2];
            const nid = world.getBlock(nx, ny, nz);
            const ndef = BLOCK_DEFS[nid];

            if (ndef) {
              if (!ndef.transparent) continue; // neighbor opaque -> hidden
              if (isTrans && nid === id) continue; // same transparent material -> hidden
              if (isWater && ndef.solid && !ndef.transparent) continue;
              if (ndef.liquid && isWater) continue;
            } else if (!world.inBounds(nx, ny, nz)) {
              // world boundary: draw faces facing out so edge looks solid
              if (ny < 0 || ny >= H) continue;
            }

            const material = this.textureManager.getFaceMaterial(id, f);
            const b = getBucket(material, material.transparent || isTrans);
            const start = b.pos.length / 3;

            for (let v = 0; v < 4; v++) {
              const c = face.corners[v];
              b.pos.push(x + c[0], y + c[1], z + c[2]);
              b.normal.push(face.dir[0], face.dir[1], face.dir[2]);
              b.uv.push(UVS[v][0], UVS[v][1]);

              // Vertex ambient occlusion
              let occ = 0;
              const ns = face.neighbors[v];
              for (let k = 0; k < 3; k++) {
                const a = ns[k];
                if (world.isOpaque(x + a[0], y + a[1], z + a[2])) occ++;
              }
              const shade = face.shade * (1 - occ * 0.11);
              b.color.push(shade, shade, shade);
            }
            b.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
          }
        }
      }
    }

    // Build one geometry per transparency class with material groups
    for (const transparent of [false, true]) {
      const list = [...buckets.values()].filter(b => b.transparent === transparent && b.idx.length > 0);
      if (!list.length) continue;
      const pos = [], norm = [], uv = [], col = [], idx = [];
      const materials = [];
      for (const b of list) {
        const base = pos.length / 3;
        for (let i = 0; i < b.pos.length; i++) { pos.push(b.pos[i]); norm.push(b.normal[i]); uv.push(b.uv[i]); col.push(b.color[i]); }
        for (let i = 0; i < b.idx.length; i++) idx.push(b.idx[i] + base);
        materials.push(b.material);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      // group per material (indices are contiguous because we concatenated in material order)
      let offset = 0;
      let prevMat = -1;
      for (let i = 0; i < list.length; i++) {
        geo.addGroup(offset, list[i].idx.length, i);
        offset += list[i].idx.length;
      }
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, materials);
      mesh.castShadow = !transparent;
      mesh.receiveShadow = true;
      mesh.renderOrder = transparent ? 2 : 0;
      this.group.add(mesh);
      this.meshes.push(mesh);
    }
    this.dirty = false;
  }

  dispose() {
    for (const m of this.meshes) {
      this.group.remove(m);
      m.geometry.dispose();
    }
    this.meshes.length = 0;
  }

  destroy() {
    this.dispose();
    this.scene.remove(this.group);
  }
}
