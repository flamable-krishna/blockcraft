// Seeded 2D value noise + fbm
export class ValueNoise2D {
  constructor(seed = 1) {
    this.seed = this._hashSeed(seed);
  }
  _hashSeed(seed) {
    let h = 2166136261 >>> 0;
    const s = String(seed);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  _hash(x, z) {
    let n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(this.seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  _smooth(t) { return t * t * (3 - 2 * t); }
  noise2(x, z) {
    const x0 = Math.floor(x), z0 = Math.floor(z);
    const x1 = x0 + 1, z1 = z0 + 1;
    const sx = this._smooth(x - x0), sz = this._smooth(z - z0);
    const n00 = this._hash(x0, z0), n10 = this._hash(x1, z0);
    const n01 = this._hash(x0, z1), n11 = this._hash(x1, z1);
    return (n00 + (n10 - n00) * sx) + ((n01 + (n11 - n01) * sx) - (n00 + (n10 - n00) * sx)) * sz;
  }
  fbm(x, z, octaves = 4, lac = 2, gain = 0.5) {
    let amp = 1, freq = 1, sum = 0, max = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.noise2(x * freq, z * freq);
      max += amp;
      amp *= gain;
      freq *= lac;
    }
    return sum / max;
  }
}
