import * as THREE from 'three';
import { BLOCK, WORLD } from './constants.js';

const bodyGeometry = new THREE.BoxGeometry(0.82, 0.72, 0.82);
const coreGeometry = new THREE.BoxGeometry(0.54, 0.43, 0.54);
const eyeGeometry = new THREE.BoxGeometry(0.12, 0.15, 0.04);
const mouthGeometry = new THREE.BoxGeometry(0.25, 0.06, 0.04);

class Slime {
  constructor(manager, x, y, z) {
    this.manager = manager;
    this.health = 6;
    this.dead = false;
    this.age = 0;
    this.attackCooldown = 0;
    this.wanderTimer = 0;
    this.wanderAngle = Math.random() * Math.PI * 2;
    this.hitClock = 0;
    this.id = Math.random().toString(36).slice(2);

    const root = new THREE.Group();
    root.name = `slime-${this.id}`;
    root.position.set(x, y, z);
    root.userData.entity = this;
    this.root = root;

    const body = new THREE.Mesh(bodyGeometry, manager.materials.body);
    body.position.y = 0.38;
    body.castShadow = true;
    body.userData.entity = this;
    root.add(body);
    this.hitMesh = body;

    const core = new THREE.Mesh(coreGeometry, manager.materials.core);
    core.position.y = 0.34;
    root.add(core);

    const leftEye = new THREE.Mesh(eyeGeometry, manager.materials.face);
    leftEye.position.set(-0.19, 0.49, -0.414);
    root.add(leftEye);
    const rightEye = new THREE.Mesh(eyeGeometry, manager.materials.face);
    rightEye.position.set(0.19, 0.49, -0.414);
    root.add(rightEye);

    const mouth = new THREE.Mesh(mouthGeometry, manager.materials.face);
    mouth.position.set(0, 0.28, -0.414);
    root.add(mouth);

    manager.scene.add(root);
  }

  update(dt, player, world, nightFactor) {
    if (this.dead) return;
    this.age += dt;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.hitClock = Math.max(0, this.hitClock - dt);
    this.wanderTimer -= dt;

    const dx = player.position.x - this.root.position.x;
    const dz = player.position.z - this.root.position.z;
    const distance = Math.hypot(dx, dz);
    let directionX;
    let directionZ;
    let speed;

    if (distance < 16 && nightFactor > 0.34 && !player.dead) {
      directionX = dx / Math.max(distance, 0.001);
      directionZ = dz / Math.max(distance, 0.001);
      speed = 1.38;
    } else {
      if (this.wanderTimer <= 0) {
        this.wanderTimer = 2.2 + Math.random() * 4;
        this.wanderAngle += (Math.random() - 0.5) * 2.8;
      }
      directionX = Math.cos(this.wanderAngle);
      directionZ = Math.sin(this.wanderAngle);
      speed = 0.42;
    }

    const hop = Math.max(0, Math.sin(this.age * (distance < 16 ? 5.6 : 3.8)));
    const moveFactor = hop > 0.12 ? 1 : 0.18;
    const nextX = THREE.MathUtils.clamp(this.root.position.x + directionX * speed * moveFactor * dt, 1, WORLD.width - 1);
    const nextZ = THREE.MathUtils.clamp(this.root.position.z + directionZ * speed * moveFactor * dt, 1, WORLD.depth - 1);
    const nextY = world.getGroundY(nextX, nextZ);
    const currentY = this.root.position.y;
    if (Math.abs(nextY - currentY) <= 1.05 && !world.isWater(nextX, nextY - 0.2, nextZ)) {
      this.root.position.x = nextX;
      this.root.position.z = nextZ;
      this.root.position.y = THREE.MathUtils.lerp(currentY, nextY, 1 - Math.exp(-12 * dt));
    } else if (this.wanderTimer < 1.7) {
      this.wanderAngle += Math.PI * 0.65;
      this.wanderTimer = 2;
    }

    const squash = 1 - hop * 0.12;
    this.root.scale.set(1 + hop * 0.07, squash + hop * 0.25, 1 + hop * 0.07);
    if (this.hitClock > 0) this.root.scale.x *= 1 + this.hitClock * 0.45;
    this.root.rotation.y = Math.atan2(-directionX, -directionZ);

    if (distance < 1.05 && Math.abs(player.position.y - this.root.position.y) < 1.8 && this.attackCooldown <= 0) {
      this.attackCooldown = 1.25;
      const strength = 3.8;
      player.damage(2, '被史莱姆扑倒', {
        x: -directionX * strength,
        y: 3.2,
        z: -directionZ * strength,
      });
      this.manager.onSlimeAttack(this);
    }
  }

  hit(damage, origin) {
    if (this.dead) return false;
    this.health -= damage;
    this.hitClock = 0.22;
    const away = this.root.position.clone().sub(origin).setY(0);
    if (away.lengthSq() > 0.001) this.root.position.addScaledVector(away.normalize(), 0.36);
    if (this.health <= 0) {
      this.dead = true;
      this.manager.removeSlime(this, true);
    }
    return true;
  }

  dispose() {
    this.manager.scene.remove(this.root);
  }
}

export class EntityManager {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.slimes = [];
    this.spawnClock = 3;
    this.materials = {
      body: new THREE.MeshLambertMaterial({ color: 0x71b96a, transparent: true, opacity: 0.74, depthWrite: false }),
      core: new THREE.MeshLambertMaterial({ color: 0x3f7045 }),
      face: new THREE.MeshBasicMaterial({ color: 0x17211c }),
    };
    this.onSlimeAttack = options.onSlimeAttack ?? (() => {});
    this.onSlimeDefeated = options.onSlimeDefeated ?? (() => {});
    this.onSpawn = options.onSpawn ?? (() => {});
  }

  update(dt, player, world, nightFactor, mode) {
    this.slimes.forEach((slime) => slime.update(dt, player, world, nightFactor));
    if (mode !== 'survival' || player.dead) return;

    if (nightFactor > 0.58) {
      this.spawnClock -= dt * (0.55 + nightFactor * 0.7);
      if (this.spawnClock <= 0 && this.slimes.length < 5) {
        this.trySpawn(player, world);
        this.spawnClock = 5.5 + Math.random() * 5.5;
      }
    } else {
      this.spawnClock = Math.max(this.spawnClock, 3);
      for (const slime of [...this.slimes]) {
        if (this.slimes.length <= 2) break;
        if (slime.root.position.distanceTo(player.position) > 20) this.removeSlime(slime, false);
      }
    }
  }

  trySpawn(player, world) {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 9 + Math.random() * 8;
      const x = Math.floor(player.position.x + Math.cos(angle) * distance) + 0.5;
      const z = Math.floor(player.position.z + Math.sin(angle) * distance) + 0.5;
      if (x < 2 || x > WORLD.width - 2 || z < 2 || z > WORLD.depth - 2) continue;
      const y = world.getGroundY(x, z);
      const ground = world.getBlock(x, y - 1, z);
      if (ground === BLOCK.WATER || world.isWater(x, y, z) || y < 2) continue;
      const slime = new Slime(this, x, y, z);
      this.slimes.push(slime);
      this.onSpawn(slime);
      return slime;
    }
    return null;
  }

  raycast(raycaster, maxDistance = 4.2) {
    if (!this.slimes.length) return null;
    const oldFar = raycaster.far;
    raycaster.far = maxDistance;
    const hits = raycaster.intersectObjects(this.slimes.map((slime) => slime.hitMesh), false);
    raycaster.far = oldFar;
    const hit = hits[0];
    if (!hit) return null;
    return { entity: hit.object.userData.entity, distance: hit.distance, point: hit.point };
  }

  attack(raycaster, origin, maxDistance = 4.2) {
    const hit = this.raycast(raycaster, maxDistance);
    if (!hit) return null;
    hit.entity.hit(4, origin);
    return hit;
  }

  removeSlime(slime, defeated) {
    const index = this.slimes.indexOf(slime);
    if (index >= 0) this.slimes.splice(index, 1);
    if (defeated) this.onSlimeDefeated(slime);
    slime.dispose();
  }

  clear() {
    [...this.slimes].forEach((slime) => this.removeSlime(slime, false));
  }

  dispose() {
    this.clear();
    Object.values(this.materials).forEach((material) => material.dispose());
  }
}
