import './styles.css';
import * as THREE from 'three';
import { BLOCK, BLOCK_INFO, HOTBAR_ITEMS, PLAYER, SAVE_KEY, WORLD, isBlockItem, itemColor, itemName } from './game/constants.js';
import { World } from './game/World.js';
import { Player } from './game/Player.js';
import { EntityManager } from './game/Entities.js';
import { Particles } from './game/Particles.js';
import { GameAudio } from './game/Audio.js';
import { UI } from './game/UI.js';

const canvas = document.querySelector('#game-canvas');
const ui = new UI();
const audio = new GameAudio();
const isMobile = window.matchMedia('(pointer: coarse)').matches
  || navigator.maxTouchPoints > 1
  || window.matchMedia('(max-width: 720px)').matches;
document.body.classList.toggle('is-mobile', isMobile);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = !isMobile;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#90c8d4');
scene.fog = new THREE.Fog('#90c8d4', 22, 72);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 180);
camera.rotation.order = 'YXZ';

const ambientLight = new THREE.HemisphereLight(0xc9e4e9, 0x43513a, 1.15);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xffefd0, 1.45);
sunLight.position.set(30, 60, 20);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -28;
sunLight.shadow.camera.right = 28;
sunLight.shadow.camera.top = 28;
sunLight.shadow.camera.bottom = -28;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 130;
sunLight.shadow.bias = -0.00035;
sunLight.target.position.set(WORLD.width / 2, 8, WORLD.depth / 2);
scene.add(sunLight, sunLight.target);

const sky = createSkyObjects();
const selection = createSelectionOutline();
scene.add(selection);

const particles = new Particles(scene);
const raycaster = new THREE.Raycaster();
raycaster.firstHitOnly = true;
const centerPointer = new THREE.Vector2(0, 0);

let world = null;
let player = null;
let entities = null;
let state = 'title';
let mode = 'survival';
let inventory = {};
let selectedSlot = 0;
let currentTarget = null;
let miningHeld = false;
let miningKey = '';
let miningProgress = 0;
let miningSoundClock = 0;
let attackCooldown = 0;
let worldTime = 0.05;
let worldDays = 0;
let nightFactor = 0;
let saveClock = 0;
let debugVisible = false;
let debugClock = 0;
let fpsAverage = 60;
let lastFrame = performance.now();
let titleOrbit = 0;
let previewCenter = new THREE.Vector3(WORLD.width / 2, 10, WORLD.depth / 2);
let firstNightWarning = false;
let lastJumping = false;

const keys = new Set();
const mobileInput = { forward: 0, right: 0, jump: false };

initialize();
requestAnimationFrame(frame);

function initialize() {
  ui.seedInput.value = randomSeed();
  mode = 'survival';
  updateModeButtons();
  ui.updateSaveInfo(readSave());
  createPreviewWorld(ui.seedInput.value);
  bindEvents();
}

function createSkyObjects() {
  const group = new THREE.Group();
  scene.add(group);

  const sunMaterial = new THREE.MeshBasicMaterial({ color: 0xffdc72, fog: false, side: THREE.DoubleSide });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), sunMaterial);
  group.add(sun);

  const moonMaterial = new THREE.MeshBasicMaterial({ color: 0xd9e8e2, fog: false, side: THREE.DoubleSide });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), moonMaterial);
  group.add(moon);

  const starPositions = [];
  for (let index = 0; index < 420; index += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(THREE.MathUtils.lerp(0.08, 1, Math.random()));
    const radius = 78 + Math.random() * 15;
    starPositions.push(
      Math.sin(phi) * Math.cos(theta) * radius,
      Math.cos(phi) * radius,
      Math.sin(phi) * Math.sin(theta) * radius,
    );
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const starMaterial = new THREE.PointsMaterial({
    color: 0xe8eee5,
    size: 0.34,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.position.set(WORLD.width / 2, 0, WORLD.depth / 2);
  group.add(stars);

  const cloudGroup = new THREE.Group();
  const cloudGeometry = new THREE.BoxGeometry(1, 1, 1);
  const cloudMaterial = new THREE.MeshBasicMaterial({
    color: 0xf5f3df,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
  });
  for (let index = 0; index < 11; index += 1) {
    const cloud = new THREE.Group();
    const pieces = 3 + Math.floor(Math.random() * 3);
    for (let piece = 0; piece < pieces; piece += 1) {
      const cube = new THREE.Mesh(cloudGeometry, cloudMaterial);
      cube.scale.set(3 + Math.random() * 4, 0.55 + Math.random() * 0.5, 1.4 + Math.random() * 2.2);
      cube.position.set(piece * 2.7 + Math.random(), Math.random() * 0.35, (Math.random() - 0.5) * 2);
      cloud.add(cube);
    }
    cloud.position.set(Math.random() * 82 - 13, 23 + Math.random() * 7, Math.random() * 72 - 8);
    cloud.userData.speed = 0.22 + Math.random() * 0.28;
    cloudGroup.add(cloud);
  }
  group.add(cloudGroup);

  return { group, sun, moon, stars, starMaterial, cloudGroup, cloudMaterial };
}

function createSelectionOutline() {
  const geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.012, 1.012, 1.012));
  const material = new THREE.LineBasicMaterial({ color: 0xf8f0c9, transparent: true, opacity: 0.9 });
  const outline = new THREE.LineSegments(geometry, material);
  outline.visible = false;
  outline.renderOrder = 8;
  return outline;
}

function createPreviewWorld(seed) {
  world?.dispose();
  entities?.dispose();
  particles.clear();
  world = new World(scene, seed);
  const spawn = world.findSpawn();
  previewCenter.set(spawn.x, spawn.y + 2.2, spawn.z);
  titleOrbit = Math.random() * Math.PI * 2;
  updateTitleCamera(0);
}

async function startGame(save = null) {
  if (state === 'loading') return;
  state = 'loading';
  audio.unlock();
  ui.closeModals();
  ui.showOnlyScreen(ui.loadingScreen);
  ui.setLoading(0.08, '读取世界种子…');
  if (!isMobile) requestGamePointerLock();

  await waitForPaint();
  ui.setLoading(0.24, '抬高山丘与河床…');
  await delay(80);

  const seed = save?.seed ?? (ui.seedInput.value.trim() || randomSeed());
  mode = save?.mode === 'creative' ? 'creative' : mode;
  world?.dispose();
  entities?.dispose();
  particles.clear();

  ui.setLoading(0.44, '种下树林与洞穴…');
  await waitForPaint();
  world = new World(scene, seed, save?.changes);
  ui.setLoading(0.78, '安放阳光与生物…');
  await delay(80);

  inventory = save?.inventory && typeof save.inventory === 'object'
    ? { ...defaultInventory(), ...save.inventory }
    : defaultInventory();
  selectedSlot = Number.isInteger(save?.selectedSlot)
    ? THREE.MathUtils.clamp(save.selectedSlot, 0, HOTBAR_ITEMS.length - 1)
    : 0;
  worldTime = Number.isFinite(save?.worldTime) ? save.worldTime : 0.05;
  worldDays = Number.isInteger(save?.worldDays) ? save.worldDays : 0;

  player = createPlayer(save?.player ?? {});
  const savedPosition = save?.player?.position;
  const canUseSavedPosition = savedPosition
    && Number.isFinite(savedPosition.x)
    && Number.isFinite(savedPosition.y)
    && Number.isFinite(savedPosition.z)
    && !world.isSolid(savedPosition.x, savedPosition.y, savedPosition.z)
    && !world.isSolid(savedPosition.x, savedPosition.y + 1.2, savedPosition.z);
  player.spawnAt(canUseSavedPosition ? savedPosition : world.findSpawn());

  entities = createEntities();
  firstNightWarning = false;
  miningHeld = false;
  resetMining();
  ui.setLoading(1, '世界准备好了');
  await delay(160);

  state = 'playing';
  ui.setPlaying(true);
  ui.closeModals();
  ui.updateMode(mode);
  ui.updateStatus(player);
  ui.updateHotbar(inventory, selectedSlot, mode);
  updateAtmosphere(worldTime);
  saveClock = 0;
  if (save) ui.toast(`已回到世界「${seed}」`, '#b4df6b');
  else ui.toast('世界已生成。先找棵树吧。', '#b4df6b');
}

function createPlayer(savedPlayer) {
  return new Player(camera, {
    ...savedPlayer,
    mode,
    onStep: (water) => audio.step(water),
    onHurt: (_amount, reason) => {
      audio.hurt();
      ui.flashDamage();
      ui.toast(reason, '#ef6a52');
    },
    onDeath: (reason) => {
      miningHeld = false;
      resetMining();
      if (document.pointerLockElement) document.exitPointerLock();
      ui.showDeath(reason);
      saveGame(true);
    },
    onStatsChange: (currentPlayer) => ui.updateStatus(currentPlayer),
  });
}

function createEntities() {
  return new EntityManager(scene, {
    onSlimeAttack: () => audio.slime(),
    onSlimeDefeated: (slime) => {
      player.slimesDefeated += 1;
      player.hunger = Math.min(20, player.hunger + 1.2);
      particles.burst({
        x: slime.root.position.x - 0.5,
        y: slime.root.position.y - 0.2,
        z: slime.root.position.z - 0.5,
      }, '#71b96a', 18, true);
      audio.success();
      ui.toast('击败史莱姆 · 恢复少量饱食度', '#71b96a');
      ui.updateStatus(player);
    },
    onSpawn: () => {
      if (Math.random() > 0.45) audio.slime();
    },
  });
}

function defaultInventory() {
  return {
    [BLOCK.GRASS]: 0,
    [BLOCK.DIRT]: 0,
    [BLOCK.STONE]: 0,
    [BLOCK.SAND]: 0,
    [BLOCK.WOOD]: 0,
    [BLOCK.LEAVES]: 0,
    [BLOCK.PLANKS]: 12,
    [BLOCK.BRICK]: 6,
    [BLOCK.GLASS]: 4,
  };
}

function bindEvents() {
  document.querySelectorAll('.mode-option').forEach((button) => {
    button.addEventListener('click', () => {
      mode = button.dataset.mode === 'creative' ? 'creative' : 'survival';
      updateModeButtons();
      audio.unlock();
    });
  });

  document.querySelector('#random-seed').addEventListener('click', () => {
    ui.seedInput.value = randomSeed();
    audio.unlock();
  });
  document.querySelector('#new-game').addEventListener('click', () => startGame(null));
  document.querySelector('#continue-game').addEventListener('click', () => {
    const save = readSave();
    if (save) startGame(save);
    else ui.updateSaveInfo(null);
  });

  document.querySelector('#resume-game').addEventListener('click', resumeGame);
  document.querySelector('#save-quit').addEventListener('click', returnToTitle);
  document.querySelector('#open-help').addEventListener('click', () => ui.showModal(ui.helpScreen, true));
  document.querySelector('#close-help').addEventListener('click', () => ui.showModal(ui.pauseScreen, true));
  document.querySelector('#help-back').addEventListener('click', () => ui.showModal(ui.pauseScreen, true));
  document.querySelector('#close-inventory').addEventListener('click', closeInventory);
  document.querySelector('#respawn-button').addEventListener('click', respawn);

  ui.onSelectSlot = (index) => selectSlot(index);

  canvas.addEventListener('click', () => {
    audio.unlock();
    if (state === 'playing' && !isMobile && !isModalOpen() && !player?.dead) requestGamePointerLock();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement === canvas && state === 'playing' && player && !player.dead) {
      player.look(event.movementX, event.movementY);
    }
  });
  document.addEventListener('mousedown', (event) => {
    if (!isInteractive()) return;
    if (event.button === 0) primaryDown();
    if (event.button === 2) placeSelectedBlock();
  });
  document.addEventListener('mouseup', (event) => {
    if (event.button === 0) primaryUp();
  });
  document.addEventListener('wheel', (event) => {
    if (!isInteractive()) return;
    const direction = event.deltaY > 0 ? 1 : -1;
    selectSlot((selectedSlot + direction + HOTBAR_ITEMS.length) % HOTBAR_ITEMS.length);
  }, { passive: true });

  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (event.code === 'KeyA') primaryUp();
  });
  document.addEventListener('pointerlockchange', onPointerLockChange);
  window.addEventListener('blur', () => {
    keys.clear();
    mobileInput.jump = false;
    primaryUp();
  });
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') saveGame(true);
  });
  window.addEventListener('beforeunload', () => saveGame(true));
  bindMobileControls();
}

function onKeyDown(event) {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  if (state === 'title' && event.code === 'Enter') {
    startGame(null);
    return;
  }
  if (state !== 'playing' || !player) return;

  if (event.code === 'KeyA') {
    event.preventDefault();
    if (!event.repeat) primaryDown();
    return;
  }
  if (event.code === 'KeyB' && !event.repeat) {
    event.preventDefault();
    selectSlot((selectedSlot + 1) % HOTBAR_ITEMS.length);
    return;
  }
  if (event.code === 'KeyC' && !event.repeat) {
    event.preventDefault();
    placeSelectedBlock();
    return;
  }
  if (/^Digit[1-9]$/.test(event.code)) {
    selectSlot(Number(event.code.slice(5)) - 1);
    return;
  }
  if (event.code === 'KeyE' && !event.repeat && !player.dead) {
    if (ui.inventoryScreen.classList.contains('is-visible')) closeInventory();
    else openInventory();
    return;
  }
  if (event.code === 'KeyF' && !event.repeat && !isModalOpen()) {
    const flying = player.toggleFlight();
    if (player.mode === 'creative') {
      ui.toast(flying ? '飞行已开启 · 空格上升，Shift 下降' : '飞行已关闭', '#5ca5bf');
      ui.updateStatus(player);
    }
    return;
  }
  if (event.code === 'F3' && !event.repeat) {
    event.preventDefault();
    debugVisible = !debugVisible;
    ui.setDebug(debugVisible);
    return;
  }
  if (event.code === 'Escape' && isMobile && !event.repeat && !player.dead) {
    if (isModalOpen()) ui.closeModals();
    else pauseGame();
    return;
  }
  if (!isModalOpen()) keys.add(event.code);
}

function onPointerLockChange() {
  const locked = document.pointerLockElement === canvas;
  ui.setUnlocked(state === 'playing' && !locked);
  if (state !== 'playing' || isMobile) return;
  if (locked) {
    if (ui.pauseScreen.classList.contains('is-visible')) ui.closeModals();
    return;
  }
  keys.clear();
  primaryUp();
  if (!isModalOpen() && !player?.dead) pauseGame();
}

function bindMobileControls() {
  const zone = document.querySelector('#move-zone');
  const stick = document.querySelector('#move-stick');
  let movePointer = null;

  const updateStick = (event) => {
    const bounds = zone.getBoundingClientRect();
    const dx = event.clientX - (bounds.left + bounds.width / 2);
    const dy = event.clientY - (bounds.top + bounds.height / 2);
    const radius = 39;
    const length = Math.max(1, Math.hypot(dx, dy));
    const factor = Math.min(1, radius / length);
    const x = dx * factor;
    const y = dy * factor;
    stick.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    mobileInput.right = THREE.MathUtils.clamp(dx / radius, -1, 1);
    mobileInput.forward = THREE.MathUtils.clamp(-dy / radius, -1, 1);
  };
  const resetStick = () => {
    movePointer = null;
    mobileInput.right = 0;
    mobileInput.forward = 0;
    stick.style.transform = 'translate(-50%, -50%)';
  };
  zone.addEventListener('pointerdown', (event) => {
    movePointer = event.pointerId;
    zone.setPointerCapture(event.pointerId);
    updateStick(event);
  });
  zone.addEventListener('pointermove', (event) => {
    if (event.pointerId === movePointer) updateStick(event);
  });
  zone.addEventListener('pointerup', resetStick);
  zone.addEventListener('pointercancel', resetStick);

  const lookZone = document.querySelector('#look-zone');
  let lookPointer = null;
  let lookX = 0;
  let lookY = 0;
  lookZone.addEventListener('pointerdown', (event) => {
    lookPointer = event.pointerId;
    lookX = event.clientX;
    lookY = event.clientY;
    lookZone.setPointerCapture(event.pointerId);
    audio.unlock();
  });
  lookZone.addEventListener('pointermove', (event) => {
    if (event.pointerId !== lookPointer || !isInteractive()) return;
    player.look(event.clientX - lookX, event.clientY - lookY, 0.004);
    lookX = event.clientX;
    lookY = event.clientY;
  });
  lookZone.addEventListener('pointerup', () => { lookPointer = null; });
  lookZone.addEventListener('pointercancel', () => { lookPointer = null; });

  const jump = document.querySelector('#mobile-jump');
  jump.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    mobileInput.jump = true;
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => {
    jump.addEventListener(type, () => { mobileInput.jump = false; });
  });
  const breakButton = document.querySelector('#mobile-break');
  breakButton.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    primaryDown();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => breakButton.addEventListener(type, primaryUp));
  document.querySelector('#mobile-place').addEventListener('pointerdown', (event) => {
    event.preventDefault();
    placeSelectedBlock();
  });
  document.querySelector('#mobile-select').addEventListener('pointerdown', (event) => {
    event.preventDefault();
    selectSlot((selectedSlot + 1) % HOTBAR_ITEMS.length);
  });
}

function updateModeButtons() {
  document.querySelectorAll('.mode-option').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.mode === mode);
  });
}

function selectSlot(index) {
  if (index < 0 || index >= HOTBAR_ITEMS.length) return;
  selectedSlot = index;
  resetMining();
  ui.updateHotbar(inventory, selectedSlot, mode);
  if (ui.inventoryScreen.classList.contains('is-visible') && player) {
    ui.renderInventory(inventory, selectedSlot, mode, player);
  }
}

function primaryDown() {
  if (!isInteractive()) return;
  audio.unlock();
  const item = HOTBAR_ITEMS[selectedSlot];
  ui.animateHand();
  if (item === 'sword') {
    swingSword();
    return;
  }
  miningHeld = true;
}

function primaryUp() {
  miningHeld = false;
  resetMining();
}

function swingSword() {
  if (!player || attackCooldown > 0) return;
  attackCooldown = 0.36;
  raycaster.setFromCamera(centerPointer, camera);
  const entityHit = entities?.raycast(raycaster, 4.2);
  const blockHit = world?.raycast(raycaster, PLAYER.reach);
  audio.sword();
  if (entityHit && (!blockHit || entityHit.distance < blockHit.distance)) {
    const target = entityHit.entity;
    const burstPosition = {
      x: target.root.position.x - 0.5,
      y: target.root.position.y - 0.25,
      z: target.root.position.z - 0.5,
    };
    target.hit(4, camera.position);
    particles.burst(burstPosition, '#9bd477', 9, true);
  }
}

function placeSelectedBlock() {
  if (!isInteractive() || !player || player.dead) return;
  const item = HOTBAR_ITEMS[selectedSlot];
  if (!isBlockItem(item)) {
    ui.toast('先从快捷栏选一个方块', '#f0c65a');
    return;
  }
  if (mode === 'survival' && (inventory[item] ?? 0) <= 0) {
    ui.toast(`${itemName(item)}已经用完了`, '#f0c65a');
    return;
  }

  raycaster.setFromCamera(centerPointer, camera);
  const hit = world.raycast(raycaster, PLAYER.reach);
  if (!hit) return;
  const position = {
    x: hit.x + hit.normal.x,
    y: hit.y + hit.normal.y,
    z: hit.z + hit.normal.z,
  };
  if (player.intersectsBlock(position.x, position.y, position.z)) {
    ui.toast('这里会把你困在方块里', '#f0c65a');
    return;
  }
  const placed = world.placeBlock(hit, item);
  if (!placed) return;
  if (mode === 'survival') inventory[item] = Math.max(0, (inventory[item] ?? 0) - 1);
  player.blocksPlaced += 1;
  audio.place(item);
  ui.animateHand();
  particles.burst(placed, itemColor(item), 5, false);
  ui.updateHotbar(inventory, selectedSlot, mode);
  currentTarget = null;
  resetMining();
}

function updateTarget() {
  if (!world || !player || player.dead || !isInteractive()) {
    currentTarget = null;
    selection.visible = false;
    ui.setTarget(null);
    return;
  }
  raycaster.setFromCamera(centerPointer, camera);
  currentTarget = world.raycast(raycaster, PLAYER.reach);
  if (!currentTarget) {
    selection.visible = false;
    ui.setTarget(null);
    return;
  }
  selection.visible = true;
  selection.position.set(currentTarget.x + 0.5, currentTarget.y + 0.5, currentTarget.z + 0.5);
  ui.setTarget(currentTarget, HOTBAR_ITEMS[selectedSlot]);
}

function updateMining(dt) {
  const selectedItem = HOTBAR_ITEMS[selectedSlot];
  if (!miningHeld || !currentTarget || selectedItem === 'sword') {
    if (!miningHeld) resetMining();
    return;
  }
  const info = BLOCK_INFO[currentTarget.type];
  if (!info || info.unbreakable || !Number.isFinite(info.hardness)) {
    resetMining();
    return;
  }

  const targetKey = `${currentTarget.x},${currentTarget.y},${currentTarget.z}`;
  if (targetKey !== miningKey) {
    miningKey = targetKey;
    miningProgress = 0;
    miningSoundClock = 0;
  }
  miningProgress += dt / Math.max(0.08, info.hardness);
  miningSoundClock -= dt;
  if (miningSoundClock <= 0) {
    audio.mine(currentTarget.type);
    miningSoundClock = 0.16;
  }
  selection.material.color.set(miningProgress > 0.72 ? '#ef6a52' : miningProgress > 0.35 ? '#f0c65a' : '#f8f0c9');
  ui.setMining(miningProgress);

  if (miningProgress >= 1) breakCurrentBlock();
}

function breakCurrentBlock() {
  if (!currentTarget) return;
  const target = { ...currentTarget };
  const originalType = target.type;
  const drop = world.breakBlock(target.x, target.y, target.z);
  if (drop == null) return;
  if (mode === 'survival' && drop !== BLOCK.AIR) inventory[drop] = (inventory[drop] ?? 0) + 1;
  player.blocksMined += 1;
  audio.break(originalType);
  ui.animateHand();
  particles.burst(target, BLOCK_INFO[originalType]?.color ?? '#888888', 13, true);
  ui.updateHotbar(inventory, selectedSlot, mode);
  currentTarget = null;
  selection.visible = false;
  miningKey = '';
  miningProgress = 0;
  ui.setMining(0);
}

function resetMining() {
  miningKey = '';
  miningProgress = 0;
  miningSoundClock = 0;
  selection.material.color.set('#f8f0c9');
  ui.setMining(0);
}

function getInput() {
  return {
    forward: (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0)
      - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
      + mobileInput.forward,
    right: (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
      - (keys.has('KeyQ') || keys.has('ArrowLeft') ? 1 : 0)
      + mobileInput.right,
    jump: keys.has('Space') || mobileInput.jump,
    sprint: keys.has('Backslash') || (!player?.flying && (keys.has('ShiftLeft') || keys.has('ShiftRight'))),
    crouch: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

function openInventory() {
  keys.clear();
  primaryUp();
  ui.renderInventory(inventory, selectedSlot, mode, player);
  ui.showModal(ui.inventoryScreen, true);
  if (document.pointerLockElement) document.exitPointerLock();
}

function closeInventory() {
  ui.closeModals();
  if (!isMobile && state === 'playing' && !player?.dead) requestGamePointerLock();
}

function pauseGame() {
  if (state !== 'playing' || player?.dead) return;
  keys.clear();
  primaryUp();
  saveGame(true);
  ui.showModal(ui.pauseScreen, true);
  if (document.pointerLockElement) document.exitPointerLock();
}

function resumeGame() {
  ui.closeModals();
  audio.unlock();
  if (!isMobile) requestGamePointerLock();
}

function respawn() {
  if (!player || !world) return;
  player.respawn(world.findSpawn());
  entities?.clear();
  ui.closeModals();
  ui.toast('重新出发。掉落的方块仍在背包里。', '#b4df6b');
  saveGame(true);
  if (!isMobile) requestGamePointerLock();
}

function returnToTitle() {
  saveGame(true);
  state = 'title';
  keys.clear();
  primaryUp();
  entities?.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  ui.closeModals();
  ui.setPlaying(false);
  ui.showOnlyScreen(ui.titleScreen);
  ui.updateSaveInfo(readSave());
  previewCenter.copy(player?.position ?? world.findSpawn()).add(new THREE.Vector3(0, 2, 0));
}

function saveGame(silent = false) {
  if (state !== 'playing' || !world || !player) return false;
  const save = {
    version: 1,
    savedAt: Date.now(),
    seed: world.seedText,
    mode,
    worldTime,
    worldDays,
    changes: world.serializeChanges(),
    inventory,
    selectedSlot,
    player: player.serialize(),
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    if (!silent) ui.toast('世界已保存', '#b4df6b');
    return true;
  } catch (error) {
    console.warn('Unable to save world', error);
    if (!silent) ui.toast('浏览器没有足够空间保存世界', '#ef6a52');
    return false;
  }
}

function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const save = JSON.parse(raw);
    if (save?.version !== 1 || typeof save.seed !== 'string') return null;
    return save;
  } catch {
    return null;
  }
}

function updateAtmosphere(time) {
  const angle = time * Math.PI * 2;
  const solarHeight = Math.sin(angle);
  const dayAmount = THREE.MathUtils.smoothstep(solarHeight, -0.18, 0.22);
  const horizonAmount = Math.exp(-Math.pow(solarHeight / 0.23, 2));
  nightFactor = 1 - dayAmount;

  const night = new THREE.Color('#07121d');
  const dawn = new THREE.Color('#c56f57');
  const daylight = new THREE.Color('#8bc5d3');
  const skyColor = night.clone().lerp(daylight, dayAmount);
  skyColor.lerp(dawn, horizonAmount * (0.52 + nightFactor * 0.2));
  scene.background.copy(skyColor);
  scene.fog.color.copy(skyColor);
  scene.fog.near = 20 + dayAmount * 5;
  scene.fog.far = 54 + dayAmount * 24;

  ambientLight.intensity = 0.22 + dayAmount * 1.02;
  ambientLight.color.set(dayAmount > 0.45 ? '#c9e4e9' : '#7894b2');
  ambientLight.groundColor.set(dayAmount > 0.45 ? '#43513a' : '#172037');
  sunLight.intensity = 0.06 + dayAmount * 1.5;
  sunLight.color.set(horizonAmount > 0.35 ? '#ffd0a0' : '#ffefd0');

  const center = new THREE.Vector3(WORLD.width / 2, 6, WORLD.depth / 2);
  const sunPosition = new THREE.Vector3(Math.cos(angle) * 68, solarHeight * 68, Math.sin(angle * 0.35) * 28).add(center);
  const moonPosition = sunPosition.clone().sub(center).multiplyScalar(-1).add(center);
  sky.sun.position.copy(sunPosition);
  sky.moon.position.copy(moonPosition);
  sky.sun.lookAt(center);
  sky.moon.lookAt(center);
  sky.sun.visible = solarHeight > -0.14;
  sky.moon.visible = solarHeight < 0.14;
  sky.starMaterial.opacity = Math.pow(nightFactor, 1.75) * 0.92;
  sky.cloudMaterial.opacity = 0.26 + dayAmount * 0.55;
  sunLight.position.copy(sunPosition);
  sunLight.target.position.copy(center);
}

function updateClouds(dt) {
  sky.cloudGroup.children.forEach((cloud) => {
    cloud.position.x += cloud.userData.speed * dt;
    if (cloud.position.x > WORLD.width + 25) cloud.position.x = -25;
  });
}

function updateTitleCamera(dt) {
  titleOrbit += dt * 0.045;
  const radius = 18;
  camera.position.set(
    previewCenter.x + Math.cos(titleOrbit) * radius,
    previewCenter.y + 8 + Math.sin(titleOrbit * 0.7) * 1.3,
    previewCenter.z + Math.sin(titleOrbit) * radius,
  );
  camera.lookAt(previewCenter);
}

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.max(0, (now - lastFrame) / 1000);
  const dt = Math.min(rawDt, 0.05);
  lastFrame = now;
  fpsAverage = THREE.MathUtils.lerp(fpsAverage, rawDt > 0 ? 1 / rawDt : 60, 0.06);
  attackCooldown = Math.max(0, attackCooldown - dt);

  if (state === 'title') {
    updateTitleCamera(dt);
    updateAtmosphere(0.18);
  } else if (state === 'playing' && world && player) {
    if (isInteractive()) {
      const wasGrounded = player.onGround;
      const input = getInput();
      player.update(dt, input, world);
      const jumping = wasGrounded && !player.onGround && player.velocity.y > 1;
      if (jumping && !lastJumping) audio.jump();
      lastJumping = jumping;

      worldTime += dt / 480;
      if (worldTime >= 1) {
        worldTime -= 1;
        worldDays += 1;
        ui.toast(`第 ${worldDays + 1} 天开始了`, '#f0c65a');
      }
      updateAtmosphere(worldTime);
      entities?.update(dt, player, world, nightFactor, mode);
      particles.update(dt);
      updateTarget();
      updateMining(dt);

      if (nightFactor > 0.55 && !firstNightWarning && mode === 'survival') {
        firstNightWarning = true;
        ui.toast('天黑了。史莱姆开始在附近活动。', '#7894b2');
      }
      if (nightFactor < 0.25) firstNightWarning = false;

      saveClock += dt;
      if (saveClock >= 12) {
        saveClock = 0;
        saveGame(true);
      }
    } else {
      updateTarget();
      particles.update(Math.min(dt, 0.016));
    }

    world.rebuildIfNeeded();
    ui.updateWorld(worldTime, worldDays, player.position);
    debugClock -= dt;
    if (debugVisible && debugClock <= 0) {
      debugClock = 0.2;
      updateDebug();
    }
  }

  updateClouds(dt);
  renderer.render(scene, camera);
}

function updateDebug() {
  const directions = ['S', 'W', 'N', 'E'];
  const normalized = ((player.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const facing = directions[Math.round(normalized / (Math.PI / 2)) % 4];
  ui.setDebug(true, {
    fps: Math.round(fpsAverage),
    xyz: `${player.position.x.toFixed(2)} / ${player.position.y.toFixed(2)} / ${player.position.z.toFixed(2)}`,
    facing,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles.toLocaleString(),
    revision: world.revision,
    seed: world.seedText,
  });
}

function isModalOpen() {
  return document.body.classList.contains('is-modal-open');
}

function isInteractive() {
  if (state !== 'playing' || !player || player.dead || isModalOpen()) return false;
  return isMobile || document.pointerLockElement === canvas;
}

function requestGamePointerLock() {
  if (!document.documentElement.contains(canvas) || !canvas.requestPointerLock) return;
  try {
    const result = canvas.requestPointerLock();
    result?.catch?.(() => ui.setUnlocked(state === 'playing'));
  } catch {
    ui.setUnlocked(state === 'playing');
  }
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
}

function randomSeed() {
  const first = ['MOSS', 'RIVER', 'EMBER', 'CEDAR', 'CLOUD', 'FERN', 'QUARTZ', 'FOX'];
  const second = ['RIDGE', 'HOLLOW', 'FIELD', 'SHORE', 'VALLEY', 'ORBIT', 'HAVEN', 'ISLE'];
  return `${first[Math.floor(Math.random() * first.length)]}-${second[Math.floor(Math.random() * second.length)]}-${Math.floor(100 + Math.random() * 900)}`;
}

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function waitForPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}
