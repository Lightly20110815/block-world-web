// 玩家:第一人称物理(重力/跳跃/碰撞/游泳/飞行)
import * as THREE from 'three';
import { WATER } from './blocks.js';

const GRAVITY = 26;
const JUMP = 8.6;
const WALK = 4.4;
const SPRINT = 7.0;
const FLY = 10.5;
const HALF_W = 0.3;   // 半宽
const HEIGHT_P = 1.8; // 身高
export const EYE = 1.62;

export class Player {
  constructor(world, x, y, z) {
    this.world = world;
    this.pos = new THREE.Vector3(x, y, z); // 脚底中心
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.fly = false;
    this.inWater = false;
  }

  update(dt, keys) {
    const w = this.world;
    this.inWater = w.getBlock(
      Math.floor(this.pos.x), Math.floor(this.pos.y + 0.5), Math.floor(this.pos.z)
    ) === WATER;
    const headInWater = w.getBlock(
      Math.floor(this.pos.x), Math.floor(this.pos.y + EYE), Math.floor(this.pos.z)
    ) === WATER;

    // 期望移动方向(水平):方向键 前后左右
    const f = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    const s = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    let wx = (-sinY * f) + (cosY * s);
    let wz = (-cosY * f) + (-sinY * s);
    const len = Math.hypot(wx, wz);
    if (len > 0) { wx /= len; wz /= len; }

    // 按住 \ 并移动 = 疾跑
    const sprinting = keys.has('Backslash') && (f !== 0 || s !== 0) && !this.fly;
    const speed = this.fly ? FLY : (sprinting ? SPRINT : WALK) * (this.inWater ? 0.6 : 1);

    // 水平速度平滑趋近目标
    const k = 1 - Math.exp(-14 * dt);
    this.vel.x += (wx * speed - this.vel.x) * k;
    this.vel.z += (wz * speed - this.vel.z) * k;

    if (this.fly) {
      const up = (keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') ? 1 : 0);
      this.vel.y += (up * FLY - this.vel.y) * k;
    } else if (this.inWater || headInWater) {
      this.vel.y -= GRAVITY * 0.22 * dt;
      if (keys.has('Space')) this.vel.y = Math.min(this.vel.y + 34 * dt, 3.6);
      this.vel.y *= Math.exp(-1.6 * dt); // 水中阻力
      this.vel.y = Math.max(this.vel.y, -4);
    } else {
      this.vel.y -= GRAVITY * dt;
      this.vel.y = Math.max(this.vel.y, -50);
      if (keys.has('Space') && this.onGround) {
        this.vel.y = JUMP;
        this.onGround = false;
      }
    }

    this.onGround = false;
    this.moveAxis(this.vel.x * dt, 0);
    this.moveAxis(this.vel.y * dt, 1);
    this.moveAxis(this.vel.z * dt, 2);

    // 掉出世界兜底
    if (this.pos.y < -10) {
      this.pos.y = 70;
      this.vel.set(0, 0, 0);
    }
  }

  moveAxis(d, axis) {
    if (d === 0) return;
    const p = this.pos;
    if (axis === 0) p.x += d;
    else if (axis === 1) p.y += d;
    else p.z += d;

    const minX = Math.floor(p.x - HALF_W), maxX = Math.floor(p.x + HALF_W);
    const minY = Math.floor(p.y), maxY = Math.floor(p.y + HEIGHT_P);
    const minZ = Math.floor(p.z - HALF_W), maxZ = Math.floor(p.z + HALF_W);
    const e = 0.001;

    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        for (let bz = minZ; bz <= maxZ; bz++) {
          if (!this.world.isSolid(bx, by, bz)) continue;
          if (axis === 0) {
            p.x = d > 0 ? bx - HALF_W - e : bx + 1 + HALF_W + e;
            this.vel.x = 0;
          } else if (axis === 1) {
            if (d > 0) {
              p.y = by - HEIGHT_P - e;
            } else {
              p.y = by + 1 + e;
              this.onGround = true;
            }
            this.vel.y = 0;
          } else {
            p.z = d > 0 ? bz - HALF_W - e : bz + 1 + HALF_W + e;
            this.vel.z = 0;
          }
          return;
        }
      }
    }
  }

  // 判断某方块是否与玩家碰撞盒相交(放置方块前检查)
  intersectsBlock(bx, by, bz) {
    const p = this.pos;
    return bx + 1 > p.x - HALF_W && bx < p.x + HALF_W &&
      by + 1 > p.y && by < p.y + HEIGHT_P &&
      bz + 1 > p.z - HALF_W && bz < p.z + HALF_W;
  }
}
