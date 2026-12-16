import * as THREE from 'three';

// Storage fragments, impact flashes and pickup sparks share one draw call.
// Recycle the oldest fragment if a large volley fills the buffer.
export function createSparks(scene) {
  const capacity = 384;
  const sprites = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    capacity,
  );
  sprites.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sprites.frustumCulled = false;
  sprites.count = 0;
  scene.add(sprites);
  const pool = Array.from({ length: capacity }, () => ({
    position: new THREE.Vector3(), velocity: new THREE.Vector3(),
    color: new THREE.Color(), life: 0,
  }));
  let next = 0;
  const transform = new THREE.Object3D();

  function burst(x, y, z, tint, count = 12) {
    for (let i = 0; i < count; i++) {
      const bit = pool[next++ % capacity];
      const a = Math.random() * Math.PI * 2;
      const speed = count === 1 ? .36 : 1 + Math.random() * 4;
      bit.position.set(x,y,z);
      bit.velocity.set(Math.sin(a)*speed, speed*Math.random(), Math.cos(a)*speed);
      bit.color.set(i % 3 === 2 ? 0xfff7c0 : tint);
      bit.life = bit.duration = count === 1 ? .16 : .22 + Math.random()*.26;
    }
  }

  function update(dt) {
    let visible = 0;
    for (const bit of pool) {
      if (bit.life <= 0) continue;
      bit.life -= dt;
      if (bit.life <= 0) continue;
      bit.velocity.y -= dt * 8;
      bit.position.addScaledVector(bit.velocity, dt);
      transform.position.copy(bit.position);
      const size = .094 * bit.life / bit.duration;
      transform.scale.set(size, size*.6, size*1.6);
      transform.rotation.set(bit.life*12,bit.position.x*4,bit.position.z*2);
      transform.updateMatrix();
      sprites.setMatrixAt(visible, transform.matrix);
      sprites.setColorAt(visible++, bit.color);
    }
    sprites.count = visible;
    if (visible) {
      sprites.instanceMatrix.needsUpdate = true;
      sprites.instanceColor.needsUpdate = true;
    }
  }

  function clear() {
    sprites.count = 0;
    for (const bit of pool) bit.life = 0;
  }
  return { update, burst, clear };
}
