// 世界:分块存储、地形生成、方块读写、体素射线
import { Perlin, hash2 } from './noise.js';
import { AIR, GRASS, DIRT, STONE, SAND, LOG, LEAVES, WATER, SNOW, BEDROCK, BLOCKS } from './blocks.js';

export const CHUNK = 16;
export const HEIGHT = 64;
export const WATER_LEVEL = 26;
const SNOW_LINE = 46;

const idx = (x, y, z) => (y << 8) | (z << 4) | x;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.hNoise = new Perlin(seed);
    this.dNoise = new Perlin(seed + 1013);
    this.cNoise = new Perlin(seed + 7331);
    this.chunks = new Map(); // "cx,cz" -> { cx, cz, data, solid, water, dirty, built }
    this.edits = new Map();  // "cx,cz" -> Map(index -> blockId)
    this.editsChanged = false;
  }

  key(cx, cz) { return cx + ',' + cz; }

  heightAt(wx, wz) {
    const e = this.hNoise.fbm2(wx * 0.0045, wz * 0.0045, 4);
    const d = this.dNoise.fbm2(wx * 0.02, wz * 0.02, 2);
    let h = 30 + e * 20 + d * 4;
    if (e > 0.35) h += (e - 0.35) * 55; // 山地隆起
    return Math.max(3, Math.min(HEIGHT - 6, Math.floor(h)));
  }

  ensure(cx, cz) {
    const k = this.key(cx, cz);
    let c = this.chunks.get(k);
    if (!c) {
      c = { cx, cz, data: this.generate(cx, cz), solid: null, water: null, dirty: true, built: false };
      this.chunks.set(k, c);
    }
    return c;
  }

  generate(cx, cz) {
    const data = new Uint8Array(CHUNK * HEIGHT * CHUNK);
    const setLocal = (lx, y, lz, id, onlyAir) => {
      if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= HEIGHT) return;
      const i = idx(lx, y, lz);
      if (onlyAir && data[i] !== AIR) return;
      data[i] = id;
    };

    for (let x = 0; x < CHUNK; x++) {
      for (let z = 0; z < CHUNK; z++) {
        const wx = cx * CHUNK + x, wz = cz * CHUNK + z;
        const h = this.heightAt(wx, wz);
        const sandy = h <= WATER_LEVEL + 1;
        for (let y = 0; y <= h; y++) {
          let id;
          if (y === 0) id = BEDROCK;
          else if (y === h) id = sandy ? SAND : (h >= SNOW_LINE ? SNOW : GRASS);
          else if (y >= h - 2) id = sandy ? SAND : DIRT;
          else {
            id = STONE;
            // 洞穴:3D 噪声挖空
            if (y > 1 && y < h - 3 && this.cNoise.noise3(wx * 0.1, y * 0.1, wz * 0.1) > 0.56) id = AIR;
          }
          data[idx(x, y, z)] = id;
        }
        for (let y = h + 1; y <= WATER_LEVEL; y++) data[idx(x, y, z)] = WATER;
      }
    }

    // 树木:确定性哈希摆放,带 3 格边距以覆盖跨区块树冠
    for (let tx = -3; tx < CHUNK + 3; tx++) {
      for (let tz = -3; tz < CHUNK + 3; tz++) {
        const wx = cx * CHUNK + tx, wz = cz * CHUNK + tz;
        if (hash2(wx, wz, this.seed) >= 0.012) continue;
        const h = this.heightAt(wx, wz);
        if (h <= WATER_LEVEL + 1 || h >= SNOW_LINE - 2) continue;
        const th = 4 + Math.floor(hash2(wx, wz, this.seed ^ 0x9e37) * 3);
        // 树冠
        for (let dy = th - 2; dy <= th + 1; dy++) {
          const r = dy >= th ? 1 : 2;
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              if (dy === th + 1 && Math.abs(dx) + Math.abs(dz) > 1) continue;
              if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 &&
                hash2(wx * 3 + dx, wz * 3 + dz + dy, this.seed) < 0.5) continue;
              setLocal(tx + dx, h + 1 + dy, tz + dz, LEAVES, true);
            }
          }
        }
        // 树干
        for (let i = 1; i <= th; i++) setLocal(tx, h + i, tz, LOG, false);
      }
    }

    // 应用玩家的历史修改
    const em = this.edits.get(this.key(cx, cz));
    if (em) for (const [i, id] of em) data[i] = id;

    return data;
  }

  getBlock(wx, wy, wz) {
    if (wy < 0) return BEDROCK;
    if (wy >= HEIGHT) return AIR;
    const cx = wx >> 4, cz = wz >> 4;
    const c = this.ensure(cx, cz);
    return c.data[idx(wx & 15, wy, wz & 15)];
  }

  setBlock(wx, wy, wz, id) {
    if (wy < 1 || wy >= HEIGHT) return false;
    const cx = wx >> 4, cz = wz >> 4;
    const lx = wx & 15, lz = wz & 15;
    const c = this.ensure(cx, cz);
    const i = idx(lx, wy, lz);
    if (c.data[i] === id) return false;
    c.data[i] = id;
    c.dirty = true;

    const k = this.key(cx, cz);
    let em = this.edits.get(k);
    if (!em) { em = new Map(); this.edits.set(k, em); }
    em.set(i, id);
    this.editsChanged = true;

    // 边界方块需要重建相邻区块的网格
    const markDirty = (ncx, ncz) => {
      const n = this.chunks.get(this.key(ncx, ncz));
      if (n) n.dirty = true;
    };
    if (lx === 0) markDirty(cx - 1, cz);
    if (lx === 15) markDirty(cx + 1, cz);
    if (lz === 0) markDirty(cx, cz - 1);
    if (lz === 15) markDirty(cx, cz + 1);
    return true;
  }

  isSolid(wx, wy, wz) {
    const id = this.getBlock(wx, wy, wz);
    return id !== AIR && BLOCKS[id].solid;
  }

  // 出生点地表高度(保证在水面之上)
  spawnY(wx, wz) {
    this.ensure(wx >> 4, wz >> 4);
    for (let y = HEIGHT - 1; y > 0; y--) {
      if (this.isSolid(wx, y, wz)) return Math.max(y + 1, WATER_LEVEL + 1);
    }
    return WATER_LEVEL + 2;
  }

  // 体素 DDA 射线(Amanatides & Woo),命中固体方块
  raycast(origin, dir, maxDist) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;
    const tDeltaX = Math.abs(dir.x) > 1e-9 ? Math.abs(1 / dir.x) : Infinity;
    const tDeltaY = Math.abs(dir.y) > 1e-9 ? Math.abs(1 / dir.y) : Infinity;
    const tDeltaZ = Math.abs(dir.z) > 1e-9 ? Math.abs(1 / dir.z) : Infinity;
    let tMaxX = tDeltaX === Infinity ? Infinity :
      (stepX > 0 ? (x + 1 - origin.x) : (origin.x - x)) * tDeltaX;
    let tMaxY = tDeltaY === Infinity ? Infinity :
      (stepY > 0 ? (y + 1 - origin.y) : (origin.y - y)) * tDeltaY;
    let tMaxZ = tDeltaZ === Infinity ? Infinity :
      (stepZ > 0 ? (z + 1 - origin.z) : (origin.z - z)) * tDeltaZ;
    let nx = 0, ny = 0, nz = 0, t = 0;

    while (t <= maxDist) {
      const id = this.getBlock(x, y, z);
      if (id !== AIR && id !== WATER && BLOCKS[id].solid) {
        return { x, y, z, id, nx, ny, nz };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        t = tMaxX; tMaxX += tDeltaX; x += stepX; nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        t = tMaxY; tMaxY += tDeltaY; y += stepY; nx = 0; ny = -stepY; nz = 0;
      } else {
        t = tMaxZ; tMaxZ += tDeltaZ; z += stepZ; nx = 0; ny = 0; nz = -stepZ;
      }
    }
    return null;
  }

  // —— 存档序列化 ——
  serializeEdits() {
    const out = {};
    for (const [k, em] of this.edits) {
      const o = {};
      for (const [i, id] of em) o[i] = id;
      out[k] = o;
    }
    return out;
  }

  loadEdits(obj) {
    this.edits.clear();
    for (const k in obj) {
      const em = new Map();
      for (const i in obj[k]) em.set(Number(i), obj[k][i]);
      this.edits.set(k, em);
    }
  }
}
