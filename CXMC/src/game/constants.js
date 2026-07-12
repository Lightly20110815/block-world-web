export const BLOCK = Object.freeze({
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  WOOD: 5,
  LEAVES: 6,
  PLANKS: 7,
  BRICK: 8,
  GLASS: 9,
  WATER: 10,
  BEDROCK: 11,
});

export const BLOCK_INFO = Object.freeze({
  [BLOCK.AIR]: {
    name: '空气', color: '#000000', solid: false, transparent: true, hardness: 0,
  },
  [BLOCK.GRASS]: {
    name: '草方块', color: '#6f9b46', solid: true, hardness: 0.48, drop: BLOCK.DIRT,
  },
  [BLOCK.DIRT]: {
    name: '泥土', color: '#8b5d3d', solid: true, hardness: 0.42,
  },
  [BLOCK.STONE]: {
    name: '圆石', color: '#85867f', solid: true, hardness: 1.15,
  },
  [BLOCK.SAND]: {
    name: '沙子', color: '#cfbd78', solid: true, hardness: 0.38,
  },
  [BLOCK.WOOD]: {
    name: '橡木原木', color: '#77523a', solid: true, hardness: 0.82,
  },
  [BLOCK.LEAVES]: {
    name: '橡树叶', color: '#4f783d', solid: true, transparent: true, hardness: 0.2,
  },
  [BLOCK.PLANKS]: {
    name: '橡木木板', color: '#b48550', solid: true, hardness: 0.65,
  },
  [BLOCK.BRICK]: {
    name: '红砖', color: '#984f3e', solid: true, hardness: 1.05,
  },
  [BLOCK.GLASS]: {
    name: '玻璃', color: '#a9d6da', solid: true, transparent: true, hardness: 0.24,
  },
  [BLOCK.WATER]: {
    name: '水', color: '#4d9ebb', solid: false, transparent: true, liquid: true, hardness: 0,
  },
  [BLOCK.BEDROCK]: {
    name: '基岩', color: '#343738', solid: true, unbreakable: true, hardness: Infinity,
  },
});

export const HOTBAR_ITEMS = Object.freeze([
  BLOCK.GRASS,
  BLOCK.DIRT,
  BLOCK.STONE,
  BLOCK.SAND,
  BLOCK.WOOD,
  BLOCK.PLANKS,
  BLOCK.BRICK,
  BLOCK.GLASS,
  'sword',
]);

export const WORLD = Object.freeze({
  width: 56,
  depth: 56,
  height: 34,
  seaLevel: 10,
});

export const PLAYER = Object.freeze({
  radius: 0.31,
  height: 1.78,
  eyeHeight: 1.61,
  walkSpeed: 4.35,
  sprintSpeed: 6.35,
  flySpeed: 8.2,
  jumpSpeed: 8.25,
  gravity: 24,
  reach: 5.6,
});

export const SAVE_KEY = 'blockbound-save-v1';

export function itemName(item) {
  return item === 'sword' ? '铁剑' : BLOCK_INFO[item]?.name ?? '未知物品';
}

export function itemColor(item) {
  return item === 'sword' ? '#d7e2dd' : BLOCK_INFO[item]?.color ?? '#888888';
}

export function isBlockItem(item) {
  return typeof item === 'number' && item > BLOCK.AIR && item !== BLOCK.WATER && item !== BLOCK.BEDROCK;
}
