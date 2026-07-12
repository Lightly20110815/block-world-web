// 方块注册表 + 程序化生成的像素纹理图集
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

export const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, SAND = 4, LOG = 5,
  LEAVES = 6, WATER = 7, PLANK = 8, GLASS = 9, SNOW = 10, COBBLE = 11, BEDROCK = 12;

// 图集里的贴图编号
const T = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, SAND: 4,
  LOG_SIDE: 5, LOG_TOP: 6, LEAVES: 7, WATER: 8, PLANK: 9,
  GLASS: 10, SNOW: 11, COBBLE: 12, BEDROCK: 13,
};

// tiles: [顶, 侧, 底]
export const BLOCKS = [
  null,
  { name: '草方块', tiles: [T.GRASS_TOP, T.GRASS_SIDE, T.DIRT], solid: true, transparent: false },
  { name: '泥土', tiles: [T.DIRT, T.DIRT, T.DIRT], solid: true, transparent: false },
  { name: '石头', tiles: [T.STONE, T.STONE, T.STONE], solid: true, transparent: false },
  { name: '沙子', tiles: [T.SAND, T.SAND, T.SAND], solid: true, transparent: false },
  { name: '原木', tiles: [T.LOG_TOP, T.LOG_SIDE, T.LOG_TOP], solid: true, transparent: false },
  { name: '树叶', tiles: [T.LEAVES, T.LEAVES, T.LEAVES], solid: true, transparent: false },
  { name: '水', tiles: [T.WATER, T.WATER, T.WATER], solid: false, transparent: true },
  { name: '木板', tiles: [T.PLANK, T.PLANK, T.PLANK], solid: true, transparent: false },
  { name: '玻璃', tiles: [T.GLASS, T.GLASS, T.GLASS], solid: true, transparent: true },
  { name: '雪块', tiles: [T.SNOW, T.SNOW, T.SNOW], solid: true, transparent: false },
  { name: '圆石', tiles: [T.COBBLE, T.COBBLE, T.COBBLE], solid: true, transparent: false },
  { name: '基岩', tiles: [T.BEDROCK, T.BEDROCK, T.BEDROCK], solid: true, transparent: false },
];

export const HOTBAR = [GRASS, DIRT, STONE, PLANK, LOG, LEAVES, GLASS, SAND, COBBLE];

const TILE = 16, ATLAS = 16; // 16x16 像素/贴图,图集 16x16 格

export function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TILE * ATLAS;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(20260712);

  function tile(index, fn) {
    const tx = (index % ATLAS) * TILE, ty = Math.floor(index / ATLAS) * TILE;
    const img = ctx.createImageData(TILE, TILE);
    const set = (x, y, r, g, b, a = 255) => {
      const i = (y * TILE + x) * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = a;
    };
    fn(set);
    ctx.putImageData(img, tx, ty);
  }

  const jitter = (base, amt) => {
    const d = (rand() * 2 - 1) * amt;
    return [
      Math.max(0, Math.min(255, base[0] + d)),
      Math.max(0, Math.min(255, base[1] + d)),
      Math.max(0, Math.min(255, base[2] + d)),
    ];
  };
  const fill = (set, base, amt) => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const [r, g, b] = jitter(base, amt);
      set(x, y, r, g, b);
    }
  };

  tile(T.GRASS_TOP, s => fill(s, [104, 168, 62], 16));
  tile(T.DIRT, s => fill(s, [134, 96, 67], 18));
  tile(T.GRASS_SIDE, s => {
    fill(s, [134, 96, 67], 18);
    for (let x = 0; x < TILE; x++) {
      const depth = 3 + Math.floor(rand() * 2);
      for (let y = 0; y < depth; y++) {
        const [r, g, b] = jitter([104, 168, 62], 16);
        s(x, y, r, g, b);
      }
    }
  });
  tile(T.STONE, s => fill(s, [127, 127, 127], 13));
  tile(T.SAND, s => fill(s, [219, 207, 163], 11));
  tile(T.LOG_SIDE, s => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const dark = (x % 4 === 0) || rand() < 0.12;
      const [r, g, b] = jitter(dark ? [82, 64, 41] : [107, 84, 53], 10);
      s(x, y, r, g, b);
    }
  });
  tile(T.LOG_TOP, s => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      const ring = Math.floor(d) % 2 === 0;
      const [r, g, b] = jitter(ring ? [154, 127, 85] : [107, 84, 53], 8);
      s(x, y, r, g, b);
    }
  });
  tile(T.LEAVES, s => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const deep = rand() < 0.35;
      const [r, g, b] = jitter(deep ? [40, 92, 28] : [58, 124, 40], 18);
      s(x, y, r, g, b);
    }
  });
  tile(T.WATER, s => fill(s, [50, 92, 200], 14));
  tile(T.PLANK, s => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const seam = (y % 4 === 3) || (y < 4 && x === 11) || (y >= 4 && y < 8 && x === 3) ||
        (y >= 8 && y < 12 && x === 13) || (y >= 12 && x === 6);
      const [r, g, b] = jitter(seam ? [125, 96, 58] : [168, 133, 86], 9);
      s(x, y, r, g, b);
    }
  });
  tile(T.GLASS, s => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const border = x === 0 || y === 0 || x === TILE - 1 || y === TILE - 1;
      const streak = (x + y === 20) || (x + y === 21) || (x + y === 7);
      if (border) s(x, y, 200, 224, 228, 255);
      else if (streak) s(x, y, 235, 245, 248, 200);
      else s(x, y, 255, 255, 255, 0);
    }
  });
  tile(T.SNOW, s => fill(s, [240, 246, 248], 6));
  tile(T.COBBLE, s => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const blob = ((x * 7 + y * 13) % 23) < 8;
      const [r, g, b] = jitter(blob ? [96, 96, 96] : [138, 138, 138], 16);
      s(x, y, r, g, b);
    }
  });
  tile(T.BEDROCK, s => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const [r, g, b] = jitter(rand() < 0.4 ? [38, 38, 38] : [72, 72, 72], 20);
      s(x, y, r, g, b);
    }
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;

  const opaqueMat = new THREE.MeshLambertMaterial({ map: texture, alphaTest: 0.5 });
  const waterMat = new THREE.MeshLambertMaterial({
    map: texture, transparent: true, opacity: 0.72,
    depthWrite: false, side: THREE.DoubleSide,
  });

  return { canvas, texture, opaqueMat, waterMat };
}

// 在 2D canvas 上画某个方块的图标(供物品栏使用)
export function drawBlockIcon(atlasCanvas, blockId, size = 36) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const ti = BLOCKS[blockId].tiles[1]; // 用侧面贴图
  const sx = (ti % ATLAS) * TILE, sy = Math.floor(ti / ATLAS) * TILE;
  ctx.drawImage(atlasCanvas, sx, sy, TILE, TILE, 0, 0, size, size);
  return c;
}
