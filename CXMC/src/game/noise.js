function fade(t) {
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

export function hashString(value) {
  const text = String(value || 'BLOCKBOUND');
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export class Noise {
  constructor(seed) {
    this.seed = seed >>> 0;
  }

  hash2(x, z) {
    let value = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
    value = Math.imul(value ^ (value >>> 13) ^ this.seed, 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
  }

  hash3(x, y, z) {
    let value = Math.imul(x | 0, 374761393)
      ^ Math.imul(y | 0, 1103515245)
      ^ Math.imul(z | 0, 668265263)
      ^ this.seed;
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
  }

  value2(x, z, scale = 1) {
    const sx = x / scale;
    const sz = z / scale;
    const x0 = Math.floor(sx);
    const z0 = Math.floor(sz);
    const tx = fade(sx - x0);
    const tz = fade(sz - z0);
    const a = mix(this.hash2(x0, z0), this.hash2(x0 + 1, z0), tx);
    const b = mix(this.hash2(x0, z0 + 1), this.hash2(x0 + 1, z0 + 1), tx);
    return mix(a, b, tz);
  }

  value3(x, y, z, scale = 1) {
    const sx = x / scale;
    const sy = y / scale;
    const sz = z / scale;
    const x0 = Math.floor(sx);
    const y0 = Math.floor(sy);
    const z0 = Math.floor(sz);
    const tx = fade(sx - x0);
    const ty = fade(sy - y0);
    const tz = fade(sz - z0);

    const x00 = mix(this.hash3(x0, y0, z0), this.hash3(x0 + 1, y0, z0), tx);
    const x10 = mix(this.hash3(x0, y0 + 1, z0), this.hash3(x0 + 1, y0 + 1, z0), tx);
    const x01 = mix(this.hash3(x0, y0, z0 + 1), this.hash3(x0 + 1, y0, z0 + 1), tx);
    const x11 = mix(this.hash3(x0, y0 + 1, z0 + 1), this.hash3(x0 + 1, y0 + 1, z0 + 1), tx);
    return mix(mix(x00, x10, ty), mix(x01, x11, ty), tz);
  }

  fbm2(x, z, scale = 24, octaves = 4) {
    let value = 0;
    let amplitude = 0.5;
    let frequency = 1;
    let normalizer = 0;
    for (let octave = 0; octave < octaves; octave += 1) {
      value += this.value2(x * frequency, z * frequency, scale) * amplitude;
      normalizer += amplitude;
      frequency *= 2;
      amplitude *= 0.5;
    }
    return value / normalizer;
  }
}
