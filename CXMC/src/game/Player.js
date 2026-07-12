import * as THREE from 'three';
import { PLAYER, WORLD } from './constants.js';

const EPSILON = 0.0001;

function damp(current, target, smoothing, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-smoothing * dt));
}

export class Player {
  constructor(camera, options = {}) {
    this.camera = camera;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = options.yaw ?? 0;
    this.pitch = options.pitch ?? -0.05;
    this.mode = options.mode ?? 'survival';
    this.health = options.health ?? 20;
    this.hunger = options.hunger ?? 20;
    this.flying = false;
    this.onGround = false;
    this.inWater = false;
    this.dead = false;
    this.fallPeak = null;
    this.bobPhase = 0;
    this.stepDistance = 0;
    this.regenClock = 0;
    this.starveClock = 0;
    this.totalDistance = options.totalDistance ?? 0;
    this.blocksMined = options.blocksMined ?? 0;
    this.blocksPlaced = options.blocksPlaced ?? 0;
    this.slimesDefeated = options.slimesDefeated ?? 0;
    this.onStep = options.onStep ?? (() => {});
    this.onHurt = options.onHurt ?? (() => {});
    this.onDeath = options.onDeath ?? (() => {});
    this.onStatsChange = options.onStatsChange ?? (() => {});
    this.lastMoveSpeed = 0;
  }

  spawnAt(spawn) {
    this.position.set(spawn.x, spawn.y, spawn.z);
    this.velocity.set(0, 0, 0);
    this.onGround = false;
    this.fallPeak = null;
    this.syncCamera(0);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode !== 'creative') this.flying = false;
  }

  toggleFlight() {
    if (this.mode !== 'creative' || this.dead) return false;
    this.flying = !this.flying;
    this.velocity.y = 0;
    return this.flying;
  }

  look(deltaX, deltaY, sensitivity = 0.0022) {
    this.yaw -= deltaX * sensitivity;
    this.pitch -= deltaY * sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI / 2 + 0.025, Math.PI / 2 - 0.025);
  }

  update(dt, input, world) {
    if (this.dead) return;
    const wasOnGround = this.onGround;
    this.inWater = world.isWater(this.position.x, this.position.y + 0.35, this.position.z)
      || world.isWater(this.position.x, this.position.y + 1.2, this.position.z);

    const forwardAmount = THREE.MathUtils.clamp(input.forward ?? 0, -1, 1);
    const rightAmount = THREE.MathUtils.clamp(input.right ?? 0, -1, 1);
    const inputLength = Math.hypot(forwardAmount, rightAmount);
    const normalizedForward = inputLength > 1 ? forwardAmount / inputLength : forwardAmount;
    const normalizedRight = inputLength > 1 ? rightAmount / inputLength : rightAmount;

    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const isSprinting = Boolean(input.sprint && normalizedForward > 0.15 && this.hunger > 0.6 && !this.inWater);
    let speed = isSprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (this.inWater) speed = 2.35;
    if (this.flying) speed = PLAYER.flySpeed * (input.sprint ? 1.55 : 1);

    const targetX = (forwardX * normalizedForward + rightX * normalizedRight) * speed;
    const targetZ = (forwardZ * normalizedForward + rightZ * normalizedRight) * speed;
    const smoothing = this.onGround || this.flying ? 15 : 4.5;
    this.velocity.x = damp(this.velocity.x, targetX, smoothing, dt);
    this.velocity.z = damp(this.velocity.z, targetZ, smoothing, dt);

    if (this.flying) {
      const vertical = (input.jump ? 1 : 0) - (input.crouch ? 1 : 0);
      this.velocity.y = damp(this.velocity.y, vertical * speed, 12, dt);
      this.position.addScaledVector(this.velocity, dt);
      this.position.x = THREE.MathUtils.clamp(this.position.x, 0.5, WORLD.width - 0.5);
      this.position.y = THREE.MathUtils.clamp(this.position.y, 1.1, WORLD.height + 18);
      this.position.z = THREE.MathUtils.clamp(this.position.z, 0.5, WORLD.depth - 0.5);
      this.onGround = false;
      this.fallPeak = null;
    } else {
      if (this.inWater) {
        this.velocity.y -= PLAYER.gravity * 0.16 * dt;
        this.velocity.y *= Math.exp(-1.8 * dt);
        if (input.jump) this.velocity.y = damp(this.velocity.y, 3.8, 9, dt);
      } else {
        this.velocity.y = Math.max(this.velocity.y - PLAYER.gravity * dt, -36);
        if (input.jump && this.onGround) {
          this.velocity.y = PLAYER.jumpSpeed;
          this.onGround = false;
          this.fallPeak = this.position.y;
        }
      }

      this.moveAxis('x', this.velocity.x * dt, world);
      this.moveAxis('z', this.velocity.z * dt, world);
      this.onGround = false;
      this.moveAxis('y', this.velocity.y * dt, world);
      if (!this.onGround && this.velocity.y <= 0) this.onGround = this.checkGround(world);
    }

    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const distance = horizontalSpeed * dt;
    this.lastMoveSpeed = horizontalSpeed;
    this.totalDistance += distance;
    this.updateSurvival(dt, distance, isSprinting);

    if (!this.flying) {
      if (!this.onGround) {
        this.fallPeak = Math.max(this.fallPeak ?? this.position.y, this.position.y);
      } else if (!wasOnGround && this.fallPeak != null) {
        const fallDistance = this.fallPeak - this.position.y;
        if (fallDistance > 3.35 && !this.inWater) {
          this.damage(Math.max(1, Math.floor(fallDistance - 2.8)), '从高处摔落');
        }
        this.fallPeak = null;
      }
    }

    if (this.position.y < -4) this.damage(100, '掉出了世界');
    this.updateBobbing(dt, distance, isSprinting);
    this.syncCamera(dt);
  }

  updateSurvival(dt, distance, sprinting) {
    if (this.mode !== 'survival') {
      this.health = 20;
      this.hunger = 20;
      return;
    }

    const oldHealth = this.health;
    const oldHunger = this.hunger;
    const hungerCost = distance * (sprinting ? 0.011 : 0.0032) + dt * 0.0009;
    this.hunger = Math.max(0, this.hunger - hungerCost);

    if (this.hunger >= 17 && this.health < 20) {
      this.regenClock += dt;
      if (this.regenClock >= 4.2) {
        this.health = Math.min(20, this.health + 1);
        this.hunger = Math.max(0, this.hunger - 0.35);
        this.regenClock = 0;
      }
    } else {
      this.regenClock = 0;
    }

    if (this.hunger <= 0) {
      this.starveClock += dt;
      if (this.starveClock >= 5.5) {
        this.damage(1, '饥饿');
        this.starveClock = 0;
      }
    } else {
      this.starveClock = 0;
    }

    if (Math.floor(oldHealth * 2) !== Math.floor(this.health * 2)
      || Math.floor(oldHunger * 2) !== Math.floor(this.hunger * 2)) {
      this.onStatsChange(this);
    }
  }

  updateBobbing(dt, distance, sprinting) {
    if (this.onGround && distance > 0.001) {
      const oldPhase = this.bobPhase;
      this.bobPhase += distance * (sprinting ? 2.65 : 2.25);
      this.stepDistance += distance;
      if (Math.floor(oldPhase / Math.PI) !== Math.floor(this.bobPhase / Math.PI)) this.onStep(this.inWater);
    } else {
      this.bobPhase = damp(this.bobPhase, Math.round(this.bobPhase / Math.PI) * Math.PI, 7, dt);
    }
  }

  syncCamera() {
    const moving = this.onGround && this.lastMoveSpeed > 0.15 ? 1 : 0;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * 0.035 * moving;
    const bobX = Math.cos(this.bobPhase * 0.5) * 0.022 * moving;
    this.camera.position.set(
      this.position.x + Math.cos(this.yaw) * bobX,
      this.position.y + PLAYER.eyeHeight + bobY,
      this.position.z - Math.sin(this.yaw) * bobX,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.bobPhase) * 0.006 * moving);
  }

  moveAxis(axis, amount, world) {
    if (!amount) return;
    this.position[axis] += amount;

    if (axis === 'x') {
      const blockX = Math.floor(this.position.x + (amount > 0 ? PLAYER.radius : -PLAYER.radius));
      const minY = Math.floor(this.position.y + EPSILON);
      const maxY = Math.floor(this.position.y + PLAYER.height - EPSILON);
      const minZ = Math.floor(this.position.z - PLAYER.radius + EPSILON);
      const maxZ = Math.floor(this.position.z + PLAYER.radius - EPSILON);
      for (let y = minY; y <= maxY; y += 1) {
        for (let z = minZ; z <= maxZ; z += 1) {
          if (!world.isSolid(blockX, y, z)) continue;
          this.position.x = amount > 0
            ? blockX - PLAYER.radius - EPSILON
            : blockX + 1 + PLAYER.radius + EPSILON;
          this.velocity.x = 0;
          return;
        }
      }
    }

    if (axis === 'z') {
      const blockZ = Math.floor(this.position.z + (amount > 0 ? PLAYER.radius : -PLAYER.radius));
      const minY = Math.floor(this.position.y + EPSILON);
      const maxY = Math.floor(this.position.y + PLAYER.height - EPSILON);
      const minX = Math.floor(this.position.x - PLAYER.radius + EPSILON);
      const maxX = Math.floor(this.position.x + PLAYER.radius - EPSILON);
      for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          if (!world.isSolid(x, y, blockZ)) continue;
          this.position.z = amount > 0
            ? blockZ - PLAYER.radius - EPSILON
            : blockZ + 1 + PLAYER.radius + EPSILON;
          this.velocity.z = 0;
          return;
        }
      }
    }

    if (axis === 'y') {
      const minX = Math.floor(this.position.x - PLAYER.radius + EPSILON);
      const maxX = Math.floor(this.position.x + PLAYER.radius - EPSILON);
      const minZ = Math.floor(this.position.z - PLAYER.radius + EPSILON);
      const maxZ = Math.floor(this.position.z + PLAYER.radius - EPSILON);
      const blockY = amount > 0
        ? Math.floor(this.position.y + PLAYER.height - EPSILON)
        : Math.floor(this.position.y + EPSILON);
      for (let x = minX; x <= maxX; x += 1) {
        for (let z = minZ; z <= maxZ; z += 1) {
          if (!world.isSolid(x, blockY, z)) continue;
          if (amount > 0) {
            this.position.y = blockY - PLAYER.height - EPSILON;
          } else {
            this.position.y = blockY + 1 + EPSILON;
            this.onGround = true;
          }
          this.velocity.y = 0;
          return;
        }
      }
    }
  }

  checkGround(world) {
    const y = this.position.y - 0.06;
    const points = [
      [-PLAYER.radius + 0.03, -PLAYER.radius + 0.03],
      [PLAYER.radius - 0.03, -PLAYER.radius + 0.03],
      [-PLAYER.radius + 0.03, PLAYER.radius - 0.03],
      [PLAYER.radius - 0.03, PLAYER.radius - 0.03],
    ];
    return points.some(([dx, dz]) => world.isSolid(this.position.x + dx, y, this.position.z + dz));
  }

  intersectsBlock(x, y, z) {
    const playerMinX = this.position.x - PLAYER.radius;
    const playerMaxX = this.position.x + PLAYER.radius;
    const playerMinY = this.position.y;
    const playerMaxY = this.position.y + PLAYER.height;
    const playerMinZ = this.position.z - PLAYER.radius;
    const playerMaxZ = this.position.z + PLAYER.radius;
    return playerMaxX > x && playerMinX < x + 1
      && playerMaxY > y && playerMinY < y + 1
      && playerMaxZ > z && playerMinZ < z + 1;
  }

  damage(amount, reason = '受到了伤害', knockback = null) {
    if (this.dead || this.mode === 'creative') return false;
    this.health = Math.max(0, this.health - amount);
    if (knockback) {
      this.velocity.x += knockback.x;
      this.velocity.y = Math.max(this.velocity.y, knockback.y ?? 3.2);
      this.velocity.z += knockback.z;
    }
    this.onHurt(amount, reason);
    this.onStatsChange(this);
    if (this.health <= 0) {
      this.dead = true;
      this.onDeath(reason);
    }
    return true;
  }

  respawn(spawn) {
    this.dead = false;
    this.health = 20;
    this.hunger = 20;
    this.flying = false;
    this.spawnAt(spawn);
    this.onStatsChange(this);
  }

  serialize() {
    return {
      position: { x: this.position.x, y: this.position.y, z: this.position.z },
      yaw: this.yaw,
      pitch: this.pitch,
      health: this.health,
      hunger: this.hunger,
      totalDistance: this.totalDistance,
      blocksMined: this.blocksMined,
      blocksPlaced: this.blocksPlaced,
      slimesDefeated: this.slimesDefeated,
    };
  }
}
