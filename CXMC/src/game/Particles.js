import * as THREE from 'three';

const geometry = new THREE.BoxGeometry(0.11, 0.11, 0.11);

export class Particles {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
  }

  burst(position, color, count = 12, energetic = false) {
    const material = new THREE.MeshLambertMaterial({ color });
    for (let index = 0; index < count; index += 1) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(
        position.x + 0.5 + (Math.random() - 0.5) * 0.65,
        position.y + 0.5 + (Math.random() - 0.5) * 0.65,
        position.z + 0.5 + (Math.random() - 0.5) * 0.65,
      );
      const force = energetic ? 3.8 : 2.35;
      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * force,
        Math.random() * force * 0.8 + 0.8,
        (Math.random() - 0.5) * force,
      );
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      this.scene.add(mesh);
      this.items.push({ mesh, velocity, life: energetic ? 0.8 : 0.55, material });
    }
  }

  update(dt) {
    for (let index = this.items.length - 1; index >= 0; index -= 1) {
      const item = this.items[index];
      item.life -= dt;
      item.velocity.y -= 10 * dt;
      item.mesh.position.addScaledVector(item.velocity, dt);
      item.mesh.rotation.x += dt * 4;
      item.mesh.rotation.y += dt * 3;
      const scale = Math.max(0, Math.min(1, item.life * 3));
      item.mesh.scale.setScalar(scale);
      if (item.life > 0) continue;
      this.scene.remove(item.mesh);
      this.items.splice(index, 1);
      if (!this.items.some((candidate) => candidate.material === item.material)) item.material.dispose();
    }
  }

  clear() {
    const materials = new Set();
    this.items.forEach((item) => {
      this.scene.remove(item.mesh);
      materials.add(item.material);
    });
    materials.forEach((material) => material.dispose());
    this.items.length = 0;
  }
}
