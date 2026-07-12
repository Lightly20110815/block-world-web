import * as THREE from 'three';
import { BLOCK, BLOCK_INFO, WORLD } from './constants.js';
import { Noise, hashString } from './noise.js';
import { createBlockAssets } from './textures.js';

const NEIGHBORS = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1],
];

const tmpMatrix = new THREE.Matrix4();
const tmpColor = new THREE.Color();

export class World {
  constructor(scene, seedText, savedChanges = null) {
    this.scene = scene;
    this.seedText = String(seedText || 'MOSS-0712');
    this.seed = hashString(this.seedText);
    this.noise = new Noise(this.seed);
    this.blocks = new Uint8Array(WORLD.width * WORLD.height * WORLD.depth);
    this.heights = new Uint8Array(WORLD.width * WORLD.depth);
    this.changes = new Map();
    this.meshes = [];
    this.meshesByType = new Map();
    this.assets = createBlockAssets();
    this.needsRebuild = false;
    this.revision = 0;

    this.generateTerrain();
    this.decorate();
    this.applyChanges(savedChanges);
    this.rebuild();
  }

  index(x, y, z) {
    return x + z * WORLD.width + y * WORLD.width * WORLD.depth;
  }

  heightIndex(x, z) {
    return x + z * WORLD.width;
  }

  isInside(x, y, z) {
    return x >= 0 && x < WORLD.width
      && z >= 0 && z < WORLD.depth
      && y >= 0 && y < WORLD.height;
  }

  getBlock(x, y, z) {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (!this.isInside(bx, by, bz)) return BLOCK.AIR;
    return this.blocks[this.index(bx, by, bz)];
  }

  setRaw(x, y, z, type) {
    if (!this.isInside(x, y, z)) return false;
    this.blocks[this.index(x, y, z)] = type;
    return true;
  }

  setBlock(x, y, z, type, track = true) {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (!this.isInside(bx, by, bz)) return false;
    const index = this.index(bx, by, bz);
    if (this.blocks[index] === type) return false;
    this.blocks[index] = type;
    if (track) this.changes.set(`${bx},${by},${bz}`, type);
    this.needsRebuild = true;
    this.revision += 1;
    return true;
  }

  isSolid(x, y, z) {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (by < 0) return true;
    if (by >= WORLD.height) return false;
    if (bx < 0 || bx >= WORLD.width || bz < 0 || bz >= WORLD.depth) return true;
    return BLOCK_INFO[this.blocks[this.index(bx, by, bz)]]?.solid ?? false;
  }

  isWater(x, y, z) {
    return this.getBlock(x, y, z) === BLOCK.WATER;
  }

  terrainHeight(x, z) {
    const broad = this.noise.fbm2(x + 120, z - 90, 34, 4);
    const detail = this.noise.fbm2(x - 300, z + 180, 13, 3);
    const ridgeNoise = this.noise.fbm2(x + 800, z + 800, 47, 3);
    const ridge = 1 - Math.abs(ridgeNoise * 2 - 1);
    const islandX = (x - WORLD.width / 2) / (WORLD.width * 0.72);
    const islandZ = (z - WORLD.depth / 2) / (WORLD.depth * 0.72);
    const edgeSoftener = Math.max(0, Math.hypot(islandX, islandZ) - 0.42) * 2.1;
    const value = 5.2 + broad * 8.4 + detail * 2.5 + ridge * 2.2 - edgeSoftener;
    return Math.max(4, Math.min(WORLD.height - 9, Math.floor(value)));
  }

  biomeAt(x, z, height) {
    const moisture = this.noise.fbm2(x - 430, z + 260, 31, 3);
    const heat = this.noise.fbm2(x + 720, z - 510, 43, 3);
    if (height <= WORLD.seaLevel + 1) return 'beach';
    if (heat > 0.64 && moisture < 0.48) return 'desert';
    if (height >= 19 && heat < 0.48) return 'highland';
    return moisture > 0.53 ? 'forest' : 'plains';
  }

  generateTerrain() {
    for (let x = 0; x < WORLD.width; x += 1) {
      for (let z = 0; z < WORLD.depth; z += 1) {
        const height = this.terrainHeight(x, z);
        const biome = this.biomeAt(x, z, height);
        this.heights[this.heightIndex(x, z)] = height;

        for (let y = 0; y <= height; y += 1) {
          let type = BLOCK.STONE;
          if (y === 0) type = BLOCK.BEDROCK;
          else if (y === height) type = biome === 'beach' || biome === 'desert' ? BLOCK.SAND : BLOCK.GRASS;
          else if (y >= height - 3) type = biome === 'desert' ? BLOCK.SAND : BLOCK.DIRT;

          const cave = y > 2
            && y < height - 3
            && this.noise.value3(x + 90, y * 1.12, z - 70, 8.5) > 0.74
            && this.noise.value3(x - 260, y, z + 190, 16) > 0.43;
          this.setRaw(x, y, z, cave ? BLOCK.AIR : type);
        }

        if (height < WORLD.seaLevel) {
          for (let y = height + 1; y <= WORLD.seaLevel; y += 1) {
            this.setRaw(x, y, z, BLOCK.WATER);
          }
        }
      }
    }
  }

  decorate() {
    for (let x = 3; x < WORLD.width - 3; x += 1) {
      for (let z = 3; z < WORLD.depth - 3; z += 1) {
        const ground = this.heights[this.heightIndex(x, z)];
        const biome = this.biomeAt(x, z, ground);
        const chance = this.noise.hash2(x * 7 + 13, z * 11 - 4);
        const treeChance = biome === 'forest' ? 0.105 : biome === 'plains' ? 0.026 : 0;
        if (this.getBlock(x, ground, z) !== BLOCK.GRASS || chance > treeChance) continue;

        const tooClose = Math.abs(x - WORLD.width / 2) < 3 && Math.abs(z - WORLD.depth / 2) < 3;
        if (tooClose) continue;
        this.growTree(x, ground + 1, z, 3 + Math.floor(this.noise.hash2(x + 80, z - 80) * 3));
      }
    }
  }

  growTree(x, baseY, z, trunkHeight) {
    if (baseY + trunkHeight + 3 >= WORLD.height) return;
    for (let y = 0; y < trunkHeight; y += 1) this.setRaw(x, baseY + y, z, BLOCK.WOOD);

    const crownY = baseY + trunkHeight - 1;
    for (let dy = -1; dy <= 2; dy += 1) {
      const radius = dy >= 2 ? 1 : 2;
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          const corner = Math.abs(dx) === radius && Math.abs(dz) === radius;
          if (corner && this.noise.hash2(x + dx * 19 + dy, z + dz * 23) > 0.55) continue;
          const tx = x + dx;
          const ty = crownY + dy;
          const tz = z + dz;
          if (this.getBlock(tx, ty, tz) === BLOCK.AIR) this.setRaw(tx, ty, tz, BLOCK.LEAVES);
        }
      }
    }
    this.setRaw(x, crownY + 3, z, BLOCK.LEAVES);
  }

  applyChanges(savedChanges) {
    if (!savedChanges || typeof savedChanges !== 'object') return;
    Object.entries(savedChanges).forEach(([key, type]) => {
      const [x, y, z] = key.split(',').map(Number);
      if (this.isInside(x, y, z) && Number.isInteger(type)) {
        this.setRaw(x, y, z, type);
        this.changes.set(key, type);
      }
    });
  }

  isExposed(x, y, z, type) {
    return NEIGHBORS.some(([dx, dy, dz]) => {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (!this.isInside(nx, ny, nz)) return true;
      const neighbor = this.blocks[this.index(nx, ny, nz)];
      if (neighbor === BLOCK.AIR) return true;
      if (type === BLOCK.WATER) return neighbor !== BLOCK.WATER;
      if (neighbor === BLOCK.WATER) return true;
      const info = BLOCK_INFO[neighbor];
      return Boolean(info?.transparent && neighbor !== type);
    });
  }

  rebuild() {
    this.meshes.forEach((mesh) => this.scene.remove(mesh));
    this.meshes.length = 0;
    this.meshesByType.clear();

    const visible = new Map();
    for (let y = 0; y < WORLD.height; y += 1) {
      for (let z = 0; z < WORLD.depth; z += 1) {
        for (let x = 0; x < WORLD.width; x += 1) {
          const type = this.blocks[this.index(x, y, z)];
          if (type === BLOCK.AIR || !this.isExposed(x, y, z, type)) continue;
          if (!visible.has(type)) visible.set(type, []);
          visible.get(type).push({ x, y, z });
        }
      }
    }

    const orderedTypes = [...visible.keys()].sort((a, b) => {
      const transparentA = BLOCK_INFO[a]?.transparent ? 1 : 0;
      const transparentB = BLOCK_INFO[b]?.transparent ? 1 : 0;
      return transparentA - transparentB;
    });

    orderedTypes.forEach((type) => {
      const coords = visible.get(type);
      const geometry = type === BLOCK.WATER ? this.assets.waterGeometry : this.assets.geometry;
      const mesh = new THREE.InstancedMesh(geometry, this.assets.materials[type], coords.length);
      mesh.name = `blocks-${type}`;
      mesh.userData.blockType = type;
      mesh.userData.coords = coords;
      mesh.receiveShadow = true;
      mesh.castShadow = type === BLOCK.WOOD || type === BLOCK.LEAVES;
      mesh.renderOrder = type === BLOCK.WATER ? 4 : type === BLOCK.GLASS ? 3 : 0;

      coords.forEach((position, index) => {
        tmpMatrix.makeTranslation(position.x + 0.5, position.y + 0.5, position.z + 0.5);
        mesh.setMatrixAt(index, tmpMatrix);
        const shade = 0.91 + this.noise.hash3(position.x, position.y, position.z) * 0.12;
        tmpColor.setRGB(shade, shade, shade);
        mesh.setColorAt(index, tmpColor);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.scene.add(mesh);
      this.meshes.push(mesh);
      this.meshesByType.set(type, mesh);
    });

    this.needsRebuild = false;
  }

  rebuildIfNeeded() {
    if (this.needsRebuild) this.rebuild();
  }

  raycast(raycaster, maxDistance = 5.6, includeWater = false) {
    const previousFar = raycaster.far;
    raycaster.far = maxDistance;
    const candidates = includeWater
      ? this.meshes
      : this.meshes.filter((mesh) => mesh.userData.blockType !== BLOCK.WATER);
    const intersections = raycaster.intersectObjects(candidates, false);
    raycaster.far = previousFar;
    const hit = intersections[0];
    if (!hit || hit.instanceId == null) return null;
    const coords = hit.object.userData.coords[hit.instanceId];
    if (!coords) return null;
    const normal = hit.face?.normal?.clone().transformDirection(hit.object.matrixWorld) ?? new THREE.Vector3();
    normal.set(Math.round(normal.x), Math.round(normal.y), Math.round(normal.z));
    return {
      ...coords,
      type: hit.object.userData.blockType,
      normal,
      point: hit.point.clone(),
      distance: hit.distance,
    };
  }

  breakBlock(x, y, z) {
    const type = this.getBlock(x, y, z);
    const info = BLOCK_INFO[type];
    if (!info || type === BLOCK.AIR || type === BLOCK.WATER || info.unbreakable) return null;
    this.setBlock(x, y, z, BLOCK.AIR);
    return info.drop ?? type;
  }

  placeBlock(hit, type) {
    const x = hit.x + hit.normal.x;
    const y = hit.y + hit.normal.y;
    const z = hit.z + hit.normal.z;
    if (!this.isInside(x, y, z) || this.getBlock(x, y, z) !== BLOCK.AIR) return null;
    if (!this.setBlock(x, y, z, type)) return null;
    return { x, y, z };
  }

  getGroundY(x, z, ignoreLeaves = true) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    if (bx < 0 || bx >= WORLD.width || bz < 0 || bz >= WORLD.depth) return 1;
    for (let y = WORLD.height - 1; y >= 0; y -= 1) {
      const type = this.getBlock(bx, y, bz);
      if (type === BLOCK.WATER || type === BLOCK.AIR || (ignoreLeaves && type === BLOCK.LEAVES)) continue;
      if (BLOCK_INFO[type]?.solid) return y + 1;
    }
    return 1;
  }

  findSpawn() {
    const centerX = Math.floor(WORLD.width / 2);
    const centerZ = Math.floor(WORLD.depth / 2);
    let best = null;
    for (let radius = 0; radius < 24; radius += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          if (radius > 0 && Math.abs(dx) !== radius && Math.abs(dz) !== radius) continue;
          const x = centerX + dx;
          const z = centerZ + dz;
          const y = this.getGroundY(x, z);
          const ground = this.getBlock(x, y - 1, z);
          let open = true;
          for (let ox = -1; ox <= 1 && open; ox += 1) {
            for (let oz = -1; oz <= 1 && open; oz += 1) {
              for (let oy = 0; oy <= 2; oy += 1) {
                const type = this.getBlock(x + ox, y + oy, z + oz);
                if (type !== BLOCK.AIR && type !== BLOCK.WATER) {
                  open = false;
                  break;
                }
              }
            }
          }
          let skyOpen = open;
          for (let checkY = y + 3; checkY < WORLD.height && skyOpen; checkY += 1) {
            if (this.getBlock(x, checkY, z) !== BLOCK.AIR) skyOpen = false;
          }
          if (!skyOpen || (ground !== BLOCK.GRASS && ground !== BLOCK.SAND && ground !== BLOCK.STONE)) continue;
          const penalty = Math.hypot(dx, dz) + (ground === BLOCK.SAND ? 2.5 : 0);
          if (!best || penalty < best.penalty) best = { x: x + 0.5, y: y + 0.02, z: z + 0.5, penalty };
        }
      }
      if (best) return best;
    }
    return { x: centerX + 0.5, y: WORLD.height - 3, z: centerZ + 0.5 };
  }

  serializeChanges() {
    return Object.fromEntries(this.changes);
  }

  dispose() {
    this.meshes.forEach((mesh) => this.scene.remove(mesh));
    this.meshes.length = 0;
    this.meshesByType.clear();
    this.assets.dispose();
  }
}
