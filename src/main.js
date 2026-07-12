// 主程序:渲染、区块调度、输入、HUD、昼夜、存档
import * as THREE from 'three';
import { buildAtlas, drawBlockIcon, BLOCKS, HOTBAR, AIR, WATER, BEDROCK } from './blocks.js';
import { World, CHUNK, WATER_LEVEL } from './world.js';
import { buildChunkGeometry } from './mesher.js';
import { Player, EYE } from './player.js';

const SAVE_PREFIX = 'mcweb_';
const RENDER_DIST = 5;      // 渲染半径(区块)
const DAY_LENGTH = 300;     // 一天 300 秒
const REACH = 6;            // 触及距离

// —— 存档读取 ——
let save = null;
try { save = JSON.parse(localStorage.getItem(SAVE_PREFIX + 'save') || 'null'); } catch { /* 损坏则忽略 */ }
const seed = save?.seed ?? Math.floor(Math.random() * 2 ** 31);

// —— 三大件 ——
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 400);
camera.rotation.order = 'YXZ';

const DAY_SKY = new THREE.Color(0x87ceeb);
const NIGHT_SKY = new THREE.Color(0x0a0e24);
const skyColor = new THREE.Color();
scene.fog = new THREE.Fog(0x87ceeb, RENDER_DIST * CHUNK * 0.55, RENDER_DIST * CHUNK * 0.95);

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6b5a45, 0.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 0.9);
scene.add(sun);
scene.add(sun.target);

// —— 纹理与材质 ——
const atlas = buildAtlas();

// —— 世界与玩家 ——
const world = new World(seed);
if (save?.edits) world.loadEdits(save.edits);

const spawnX = 8, spawnZ = 8;
const player = new Player(world, spawnX + 0.5, world.spawnY(spawnX, spawnZ) + 0.2, spawnZ + 0.5);
if (save?.player) {
  player.pos.set(save.player.x, save.player.y, save.player.z);
  player.yaw = save.player.yaw || 0;
  player.pitch = save.player.pitch || 0;
  player.fly = !!save.player.fly;
}
let timeOfDay = save?.timeOfDay ?? 0.08; // 清晨开局

// —— 选中方块高亮框 ——
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)),
  new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6 })
);
highlight.visible = false;
scene.add(highlight);

// —— 区块网格管理 ——
function disposeChunkMesh(c) {
  if (c.solid) { scene.remove(c.solid); c.solid.geometry.dispose(); c.solid = null; }
  if (c.water) { scene.remove(c.water); c.water.geometry.dispose(); c.water = null; }
  c.built = false;
}

function buildChunk(cx, cz) {
  const c = world.ensure(cx, cz);
  disposeChunkMesh(c);
  const { solidGeo, waterGeo } = buildChunkGeometry(world, cx, cz);
  if (solidGeo) {
    c.solid = new THREE.Mesh(solidGeo, atlas.opaqueMat);
    c.solid.position.set(cx * CHUNK, 0, cz * CHUNK);
    scene.add(c.solid);
  }
  if (waterGeo) {
    c.water = new THREE.Mesh(waterGeo, atlas.waterMat);
    c.water.position.set(cx * CHUNK, 0, cz * CHUNK);
    c.water.renderOrder = 1;
    scene.add(c.water);
  }
  c.dirty = false;
  c.built = true;
}

function updateChunks(budget) {
  const pcx = Math.floor(player.pos.x / CHUNK);
  const pcz = Math.floor(player.pos.z / CHUNK);

  // 卸载远处区块的网格(数据保留在更大半径内)
  for (const [k, c] of world.chunks) {
    const d = Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz));
    if (d > RENDER_DIST + 1 && c.built) disposeChunkMesh(c);
    if (d > RENDER_DIST + 4) world.chunks.delete(k);
  }

  // 收集需要构建的区块,按距离排序
  const queue = [];
  for (let dx = -RENDER_DIST; dx <= RENDER_DIST; dx++) {
    for (let dz = -RENDER_DIST; dz <= RENDER_DIST; dz++) {
      const cx = pcx + dx, cz = pcz + dz;
      const c = world.chunks.get(world.key(cx, cz));
      if (!c || !c.built || c.dirty) queue.push([dx * dx + dz * dz, cx, cz]);
    }
  }
  queue.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < Math.min(budget, queue.length); i++) {
    buildChunk(queue[i][1], queue[i][2]);
  }
  return queue.length;
}

// —— 音效 ——
let actx = null;
function sfx(freq, dur = 0.08, type = 'square', vol = 0.12) {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + dur);
  } catch { /* 音频不可用则静默 */ }
}

// —— HUD:物品栏 ——
let selected = 0;
const hotbarEl = document.getElementById('hotbar');
const itemNameEl = document.getElementById('itemname');
let itemNameTimer = 0;
const slotEls = HOTBAR.map((id, i) => {
  const div = document.createElement('div');
  div.className = 'slot' + (i === 0 ? ' sel' : '');
  const num = document.createElement('span');
  num.className = 'num'; num.textContent = String(i + 1);
  div.appendChild(num);
  div.appendChild(drawBlockIcon(atlas.canvas, id));
  hotbarEl.appendChild(div);
  return div;
});
function selectSlot(i) {
  selected = ((i % HOTBAR.length) + HOTBAR.length) % HOTBAR.length;
  slotEls.forEach((el, j) => el.classList.toggle('sel', j === selected));
  itemNameEl.textContent = BLOCKS[HOTBAR[selected]].name;
  itemNameEl.style.opacity = '1';
  clearTimeout(itemNameTimer);
  itemNameTimer = setTimeout(() => { itemNameEl.style.opacity = '0'; }, 1200);
}

// —— 输入 ——
const keys = new Set();
let locked = false;
let started = false;
let debugOn = false;

const overlay = document.getElementById('overlay');
const debugEl = document.getElementById('debug');
const hintEl = document.getElementById('hint');
const loadingEl = document.getElementById('loading');

function setHudVisible(v) {
  document.getElementById('crosshair').style.display = v ? 'block' : 'none';
  hotbarEl.style.display = v ? 'flex' : 'none';
  hintEl.style.display = v ? 'block' : 'none';
}

document.getElementById('btnPlay').addEventListener('click', async () => {
  if (!started) {
    loadingEl.style.display = 'block';
    await new Promise(r => setTimeout(r, 30)); // 让 loading 文案先渲染
    updateChunks(999); // 首批区块同步构建
    started = true;
    loadingEl.style.display = 'none';
    document.getElementById('btnPlay').textContent = '继 续 游 戏';
  }
  renderer.domElement.requestPointerLock();
});
document.getElementById('btnHelp').addEventListener('click', () => {
  const h = document.getElementById('help');
  h.style.display = h.style.display === 'block' ? 'none' : 'block';
});
document.getElementById('btnReset').addEventListener('click', () => {
  if (confirm('确定要删除存档并重新生成世界吗?')) {
    localStorage.removeItem(SAVE_PREFIX + 'save');
    location.reload();
  }
});

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  overlay.style.display = locked ? 'none' : 'flex';
  setHudVisible(locked);
  if (!locked && started) {
    document.querySelector('#overlay h1').textContent = '已 暂 停';
    saveGame();
  }
});

document.addEventListener('mousemove', e => {
  if (!locked) return;
  player.yaw -= e.movementX * 0.0024;
  player.pitch -= e.movementY * 0.0024;
  player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch));
});

document.addEventListener('keydown', e => {
  if (e.code === 'F3') { e.preventDefault(); debugOn = !debugOn; debugEl.style.display = debugOn ? 'block' : 'none'; }
  if (!locked) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backslash'].includes(e.code)) {
    e.preventDefault();
  }
  keys.add(e.code);
  if (e.code === 'KeyF' && !e.repeat) player.fly = !player.fly;
  if (e.code === 'KeyA') doBreak();                              // A 挖掘(可按住连挖)
  if (e.code === 'KeyC') doPlace();                              // C 放置(可按住连放)
  if (e.code === 'KeyB' && !e.repeat) selectSlot(selected + 1);  // B 切换选中方块
  if (e.code.startsWith('Digit')) {
    const n = Number(e.code.slice(5));
    if (n >= 1 && n <= HOTBAR.length) selectSlot(n - 1);
  }
});
document.addEventListener('keyup', e => keys.delete(e.code));
document.addEventListener('wheel', e => {
  if (locked) selectSlot(selected + (e.deltaY > 0 ? 1 : -1));
});
document.addEventListener('contextmenu', e => e.preventDefault());

const rayDir = new THREE.Vector3();
function currentHit() {
  camera.getWorldDirection(rayDir);
  return world.raycast(camera.position, rayDir, REACH);
}

function doBreak() { // 挖掘
  const hit = currentHit();
  if (hit && hit.id !== BEDROCK) {
    world.setBlock(hit.x, hit.y, hit.z, AIR);
    sfx(150 + Math.random() * 40, 0.1);
  }
}

function doPlace() { // 放置
  const hit = currentHit();
  if (hit && (hit.nx || hit.ny || hit.nz)) {
    const tx = hit.x + hit.nx, ty = hit.y + hit.ny, tz = hit.z + hit.nz;
    const cur = world.getBlock(tx, ty, tz);
    if ((cur === AIR || cur === WATER) && !player.intersectsBlock(tx, ty, tz)) {
      world.setBlock(tx, ty, tz, HOTBAR[selected]);
      sfx(280 + Math.random() * 60, 0.06);
    }
  }
}

document.addEventListener('mousedown', e => {
  if (!locked) return;
  if (e.button === 0) doBreak();
  else if (e.button === 2) doPlace();
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// —— 存档 ——
function saveGame() {
  try {
    localStorage.setItem(SAVE_PREFIX + 'save', JSON.stringify({
      seed,
      timeOfDay,
      player: {
        x: player.pos.x, y: player.pos.y, z: player.pos.z,
        yaw: player.yaw, pitch: player.pitch, fly: player.fly,
      },
      edits: world.serializeEdits(),
    }));
    world.editsChanged = false;
  } catch { /* 存储满则跳过 */ }
}
setInterval(() => { if (started && world.editsChanged) saveGame(); }, 10000);
addEventListener('beforeunload', () => { if (started) saveGame(); });

// —— 昼夜 ——
function updateDayNight(dt) {
  timeOfDay = (timeOfDay + dt / DAY_LENGTH) % 1;
  const angle = timeOfDay * Math.PI * 2;
  const sh = Math.sin(angle);
  const daylight = THREE.MathUtils.clamp((sh + 0.12) * 2.2, 0.04, 1);

  skyColor.lerpColors(NIGHT_SKY, DAY_SKY, daylight);
  renderer.setClearColor(skyColor);
  scene.fog.color.copy(skyColor);

  sun.intensity = daylight * 1.1;
  hemi.intensity = 0.25 + daylight * 0.55;
  sun.position.set(
    player.pos.x + Math.cos(angle) * 80,
    player.pos.y + sh * 120 + 10,
    player.pos.z + 40
  );
  sun.target.position.copy(player.pos);
}

// —— 主循环 ——
const clock = new THREE.Clock();
let fps = 0, fpsAcc = 0, fpsN = 0, fpsTimer = 0;

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!started) { renderer.render(scene, camera); return; }

  if (locked) player.update(dt, keys);

  camera.position.set(player.pos.x, player.pos.y + EYE, player.pos.z);
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  updateChunks(2);
  updateDayNight(dt);

  // 高亮准星指向的方块
  if (locked) {
    const hit = currentHit();
    if (hit) {
      highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      highlight.visible = true;
    } else highlight.visible = false;
  } else highlight.visible = false;

  // 调试信息
  fpsAcc += dt; fpsN++; fpsTimer += dt;
  if (fpsTimer > 0.25) {
    fps = Math.round(fpsN / fpsAcc);
    fpsAcc = 0; fpsN = 0; fpsTimer = 0;
    if (debugOn) {
      const p = player.pos;
      debugEl.textContent =
        `FPS: ${fps}\n` +
        `XYZ: ${p.x.toFixed(1)} / ${p.y.toFixed(1)} / ${p.z.toFixed(1)}\n` +
        `区块: ${Math.floor(p.x / CHUNK)}, ${Math.floor(p.z / CHUNK)}  已加载: ${world.chunks.size}\n` +
        `种子: ${seed}  时间: ${(timeOfDay * 24).toFixed(1)}h\n` +
        `模式: ${player.fly ? '飞行' : (player.inWater ? '游泳' : '步行')}`;
    }
  }

  renderer.render(scene, camera);
}

selectSlot(0);
renderer.setClearColor(DAY_SKY);
loop();

// 供自动化测试访问内部状态
window.__game = { world, player, camera, updateChunks, doBreak, doPlace, selectSlot, currentHit };
