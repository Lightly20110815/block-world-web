import * as THREE from 'three';
import { BLOCK } from './constants.js';
import { seededRandom } from './noise.js';

const PIXELS = 16;

function paintTexture(base, accents, seed, painter) {
  const canvas = document.createElement('canvas');
  canvas.width = PIXELS;
  canvas.height = PIXELS;
  const context = canvas.getContext('2d', { alpha: true });
  context.imageSmoothingEnabled = false;
  context.fillStyle = base;
  context.fillRect(0, 0, PIXELS, PIXELS);

  const random = seededRandom(seed);
  for (let index = 0; index < 50; index += 1) {
    context.fillStyle = accents[Math.floor(random() * accents.length)];
    const size = random() > 0.82 ? 2 : 1;
    context.fillRect(
      Math.floor(random() * PIXELS),
      Math.floor(random() * PIXELS),
      size,
      size,
    );
  }
  painter?.(context, random);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapNearestFilter;
  texture.generateMipmaps = true;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function makeMaterial(texture, options = {}) {
  return new THREE.MeshLambertMaterial({
    map: texture,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    alphaTest: options.alphaTest ?? 0,
    depthWrite: options.depthWrite ?? true,
    side: options.side ?? THREE.FrontSide,
  });
}

function repeatMaterial(material) {
  return [material, material, material, material, material, material];
}

export function createBlockAssets() {
  const dirt = paintTexture('#805438', ['#6d452f', '#956344', '#a36d48'], 2);
  const grassTop = paintTexture('#669447', ['#4f7e39', '#7ca655', '#8bb35a', '#385f31'], 3);
  const grassSide = paintTexture('#805438', ['#6d452f', '#956344'], 4, (context, random) => {
    context.fillStyle = '#669447';
    context.fillRect(0, 0, 16, 4);
    context.fillStyle = '#4f7e39';
    for (let x = 0; x < 16; x += 1) {
      context.fillRect(x, 3, 1, 1 + Math.floor(random() * 3));
    }
  });
  const stone = paintTexture('#858781', ['#6f726f', '#9b9d94', '#747b78'], 5, (context) => {
    context.fillStyle = '#6e706c';
    context.fillRect(2, 4, 4, 1);
    context.fillRect(10, 10, 5, 1);
    context.fillStyle = '#a3a49d';
    context.fillRect(8, 2, 3, 1);
  });
  const sand = paintTexture('#cdbc78', ['#b9a964', '#ddcf8a', '#ab9c61'], 6);
  const woodSide = paintTexture('#795237', ['#5f3f2d', '#916541', '#a17048'], 7, (context) => {
    context.fillStyle = 'rgba(61,38,26,.55)';
    for (let x = 2; x < 16; x += 5) context.fillRect(x, 0, 1, 16);
  });
  const woodTop = paintTexture('#b07e4b', ['#8f603a', '#c38e55'], 8, (context) => {
    context.strokeStyle = '#71482f';
    context.lineWidth = 1;
    context.strokeRect(3.5, 3.5, 9, 9);
    context.strokeRect(6.5, 6.5, 3, 3);
  });
  const leaves = paintTexture('#4e793d', ['#345f35', '#66914b', '#7fa25a'], 9, (context, random) => {
    context.clearRect(2, 2, 1, 1);
    context.clearRect(12, 4, 1, 2);
    context.clearRect(5, 12, 2, 1);
    for (let i = 0; i < 6; i += 1) {
      if (random() > 0.45) context.clearRect(Math.floor(random() * 16), Math.floor(random() * 16), 1, 1);
    }
  });
  const planks = paintTexture('#ad7c49', ['#93643d', '#c29157', '#7f5638'], 10, (context) => {
    context.fillStyle = '#68452f';
    context.fillRect(0, 5, 16, 1);
    context.fillRect(0, 11, 16, 1);
    context.fillRect(5, 0, 1, 5);
    context.fillRect(11, 6, 1, 5);
    context.fillRect(7, 12, 1, 4);
  });
  const brick = paintTexture('#96503f', ['#7c4035', '#ad5c48', '#bd7259'], 11, (context) => {
    context.fillStyle = '#c19a7f';
    context.fillRect(0, 5, 16, 1);
    context.fillRect(0, 11, 16, 1);
    context.fillRect(7, 0, 1, 5);
    context.fillRect(3, 6, 1, 5);
    context.fillRect(11, 12, 1, 4);
  });
  const bedrock = paintTexture('#353838', ['#1f2223', '#505352', '#676967'], 12);

  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 16;
  waterCanvas.height = 16;
  const waterContext = waterCanvas.getContext('2d');
  waterContext.fillStyle = '#4b9db8';
  waterContext.fillRect(0, 0, 16, 16);
  waterContext.fillStyle = 'rgba(190,235,238,.45)';
  waterContext.fillRect(1, 4, 6, 1);
  waterContext.fillRect(9, 11, 5, 1);
  waterContext.fillStyle = 'rgba(32,104,140,.45)';
  waterContext.fillRect(5, 7, 7, 1);
  const water = new THREE.CanvasTexture(waterCanvas);
  water.colorSpace = THREE.SRGBColorSpace;
  water.magFilter = THREE.NearestFilter;
  water.minFilter = THREE.NearestFilter;

  const glassCanvas = document.createElement('canvas');
  glassCanvas.width = 16;
  glassCanvas.height = 16;
  const glassContext = glassCanvas.getContext('2d');
  glassContext.clearRect(0, 0, 16, 16);
  glassContext.fillStyle = 'rgba(179,224,228,.26)';
  glassContext.fillRect(0, 0, 16, 16);
  glassContext.fillStyle = 'rgba(225,255,255,.8)';
  glassContext.fillRect(0, 0, 16, 1);
  glassContext.fillRect(0, 0, 1, 16);
  glassContext.fillRect(15, 0, 1, 16);
  glassContext.fillRect(0, 15, 16, 1);
  glassContext.fillRect(3, 3, 5, 1);
  glassContext.fillRect(3, 4, 1, 3);
  const glass = new THREE.CanvasTexture(glassCanvas);
  glass.colorSpace = THREE.SRGBColorSpace;
  glass.magFilter = THREE.NearestFilter;
  glass.minFilter = THREE.NearestFilter;

  const dirtMat = makeMaterial(dirt);
  const grassTopMat = makeMaterial(grassTop);
  const grassSideMat = makeMaterial(grassSide);
  const stoneMat = makeMaterial(stone);
  const sandMat = makeMaterial(sand);
  const woodSideMat = makeMaterial(woodSide);
  const woodTopMat = makeMaterial(woodTop);
  const leavesMat = makeMaterial(leaves, { transparent: true, alphaTest: 0.35 });
  const planksMat = makeMaterial(planks);
  const brickMat = makeMaterial(brick);
  const glassMat = makeMaterial(glass, { transparent: true, opacity: 0.68, depthWrite: false });
  const waterMat = makeMaterial(water, { transparent: true, opacity: 0.66, depthWrite: false, side: THREE.DoubleSide });
  const bedrockMat = makeMaterial(bedrock);

  const cube = new THREE.BoxGeometry(1, 1, 1);
  const waterCube = new THREE.BoxGeometry(1, 0.84, 1);
  waterCube.translate(0, -0.08, 0);

  return {
    geometry: cube,
    waterGeometry: waterCube,
    materials: {
      [BLOCK.GRASS]: [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat],
      [BLOCK.DIRT]: repeatMaterial(dirtMat),
      [BLOCK.STONE]: repeatMaterial(stoneMat),
      [BLOCK.SAND]: repeatMaterial(sandMat),
      [BLOCK.WOOD]: [woodSideMat, woodSideMat, woodTopMat, woodTopMat, woodSideMat, woodSideMat],
      [BLOCK.LEAVES]: repeatMaterial(leavesMat),
      [BLOCK.PLANKS]: repeatMaterial(planksMat),
      [BLOCK.BRICK]: repeatMaterial(brickMat),
      [BLOCK.GLASS]: repeatMaterial(glassMat),
      [BLOCK.WATER]: repeatMaterial(waterMat),
      [BLOCK.BEDROCK]: repeatMaterial(bedrockMat),
    },
    textures: [dirt, grassTop, grassSide, stone, sand, woodSide, woodTop, leaves, planks, brick, glass, water, bedrock],
    dispose() {
      cube.dispose();
      waterCube.dispose();
      this.textures.forEach((texture) => texture.dispose());
      Object.values(this.materials).flat().forEach((material, index, all) => {
        if (all.indexOf(material) === index) material.dispose();
      });
    },
  };
}
