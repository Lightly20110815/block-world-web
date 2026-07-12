// 区块网格构建:逐面剔除,产出不透明网格 + 水面网格
import * as THREE from 'three';
import { BLOCKS, WATER, AIR } from './blocks.js';
import { CHUNK, HEIGHT } from './world.js';

const ATLAS = 16;
const EPS = 0.02; // 贴图内缩,防止相邻贴图渗色

// 面定义:方向 + 四角(位置/uv),索引顺序 (0,1,2)(2,1,3)
const FACES = [
  { dir: [-1, 0, 0], corners: [ // -x
    { pos: [0, 1, 0], uv: [0, 1] }, { pos: [0, 0, 0], uv: [0, 0] },
    { pos: [0, 1, 1], uv: [1, 1] }, { pos: [0, 0, 1], uv: [1, 0] },
  ] },
  { dir: [1, 0, 0], corners: [ // +x
    { pos: [1, 1, 1], uv: [0, 1] }, { pos: [1, 0, 1], uv: [0, 0] },
    { pos: [1, 1, 0], uv: [1, 1] }, { pos: [1, 0, 0], uv: [1, 0] },
  ] },
  { dir: [0, -1, 0], corners: [ // -y
    { pos: [1, 0, 1], uv: [1, 0] }, { pos: [0, 0, 1], uv: [0, 0] },
    { pos: [1, 0, 0], uv: [1, 1] }, { pos: [0, 0, 0], uv: [0, 1] },
  ] },
  { dir: [0, 1, 0], corners: [ // +y
    { pos: [0, 1, 1], uv: [1, 1] }, { pos: [1, 1, 1], uv: [0, 1] },
    { pos: [0, 1, 0], uv: [1, 0] }, { pos: [1, 1, 0], uv: [0, 0] },
  ] },
  { dir: [0, 0, -1], corners: [ // -z
    { pos: [1, 0, 0], uv: [0, 0] }, { pos: [0, 0, 0], uv: [1, 0] },
    { pos: [1, 1, 0], uv: [0, 1] }, { pos: [0, 1, 0], uv: [1, 1] },
  ] },
  { dir: [0, 0, 1], corners: [ // +z
    { pos: [0, 0, 1], uv: [0, 0] }, { pos: [1, 0, 1], uv: [1, 0] },
    { pos: [0, 1, 1], uv: [0, 1] }, { pos: [1, 1, 1], uv: [1, 1] },
  ] },
];

function makeGeometry(pos, nor, uv, ind) {
  if (ind.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ind);
  g.computeBoundingSphere();
  return g;
}

export function buildChunkGeometry(world, cx, cz) {
  const c = world.ensure(cx, cz);
  const data = c.data;

  const sPos = [], sNor = [], sUv = [], sInd = [];
  const wPos = [], wNor = [], wUv = [], wInd = [];

  const neighbor = (lx, ly, lz) => {
    if (ly < 0) return 1; // 视为固体,不画底面
    if (ly >= HEIGHT) return AIR;
    if (lx >= 0 && lx < CHUNK && lz >= 0 && lz < CHUNK) {
      return data[(ly << 8) | (lz << 4) | lx];
    }
    return world.getBlock(cx * CHUNK + lx, ly, cz * CHUNK + lz);
  };

  for (let y = 0; y < HEIGHT; y++) {
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const id = data[(y << 8) | (z << 4) | x];
        if (id === AIR) continue;
        const bl = BLOCKS[id];
        const isWater = id === WATER;
        const P = isWater ? wPos : sPos, N = isWater ? wNor : sNor;
        const U = isWater ? wUv : sUv, I = isWater ? wInd : sInd;

        for (const f of FACES) {
          const nid = neighbor(x + f.dir[0], y + f.dir[1], z + f.dir[2]);
          let show;
          if (isWater) {
            show = nid === AIR || (nid !== WATER && BLOCKS[nid].transparent);
          } else {
            show = nid === AIR || (BLOCKS[nid].transparent && nid !== id);
          }
          if (!show) continue;

          const tileIdx = f.dir[1] > 0 ? bl.tiles[0] : (f.dir[1] < 0 ? bl.tiles[2] : bl.tiles[1]);
          const tu = tileIdx % ATLAS, tv = Math.floor(tileIdx / ATLAS);
          const base = P.length / 3;

          for (const corner of f.corners) {
            let py = y + corner.pos[1];
            // 水面顶部略微下沉
            if (isWater && f.dir[1] > 0) py -= 0.1;
            P.push(x + corner.pos[0], py, z + corner.pos[2]);
            N.push(f.dir[0], f.dir[1], f.dir[2]);
            const cu = EPS + corner.uv[0] * (1 - 2 * EPS);
            const cv = EPS + corner.uv[1] * (1 - 2 * EPS);
            U.push((tu + cu) / ATLAS, 1 - (tv + 1 - cv) / ATLAS);
          }
          I.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
        }
      }
    }
  }

  return {
    solidGeo: makeGeometry(sPos, sNor, sUv, sInd),
    waterGeo: makeGeometry(wPos, wNor, wUv, wInd),
  };
}
