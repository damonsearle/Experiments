import * as THREE from 'three';

const types = [
  ['.CSV', 0x8ff844], ['.PDF', 0xff5862], ['.XLS', 0x2bf3af], ['.TXT', 0x90dfff],
  ['.JSON', 0xffb634], ['.ZIP', 0xb99bff], ['.DOC', 0x509bff], ['.XML', 0xff8abb],
];

function fileFace(ext, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 448;
  const c = canvas.getContext('2d');
  c.fillStyle = color;
  c.fillRect(0,0,384,448);
  c.fillStyle = '#faffff';
  c.fillRect(18,18,348,412);
  c.fillStyle = '#a9c7de';
  c.beginPath();
  c.moveTo(231,24);
  c.lineTo(231,161);
  c.lineTo(368,161);
  c.fill();
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(238,0);
  c.lineTo(238,146);
  c.lineTo(384,146);
  c.fill();
  c.fillRect(0,232,384,216);
  c.fillStyle = '#597199';
  c.fillRect(52,74,144,23);
  c.fillRect(52,125,114,23);
  c.fillRect(52,176,236,23);
  c.font = '900 115px "Arial Black", sans-serif';
  c.textAlign = 'center';
  c.fillStyle = '#0a153b';
  c.fillText(ext,192,381,358);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map});
}

// Templates own all GPU resources. Every spawn reuses one mesh's geometry
// and materials, including its file label.
function template([ext, color]) {
  const outline = new THREE.Shape();
  outline.moveTo(-.48, 0);
  outline.lineTo(.48, 0);
  outline.lineTo(.48, .68);
  outline.lineTo(.12, 1);
  outline.lineTo(-.48, 1);
  outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: .2, bevelSize: .032, bevelThickness: .04, bevelSegments: 2,
  });
  geometry.translate(0, .03, -.1);
  const {position, uv} = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i)/.96+.5, position.getY(i)-.03);
  }
  const edge = new THREE.MeshStandardMaterial({color, roughness:.42, emissive:color, emissiveIntensity:.23});
  const mesh = new THREE.Mesh(geometry,[fileFace(ext, '#'+color.toString(16)),edge]);
  mesh.castShadow = true;
  mesh.userData = {color, ext};
  return mesh;
}

const templates = types.map(template);

export function createFile() {
  const file = templates[Math.floor(Math.random()*templates.length)].clone();
  file.scale.y = .9 + Math.random()*.48;
  file.position.set(12, 0, (Math.random()-.5)*.25);
  return file;
}

export function createParticles(scene) {
  const pool = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 96);
  pool.frustumCulled = false;
  scene.add(pool);
  const bits = [];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  pool.count = 0;
  return {
    burst(x, y, color, count) {
      for (let i=0; i<count; i++) {
        bits.push({
          x, y, z: Math.random()-.5,
          dx: Math.random()*5-2.5, dy: Math.random()*4+1,
          size: .035+Math.random()*.095, life: .4+Math.random()*.35,
          color: i%4 ? color : 0xfffbc2,
        });
      }
    },
    update(dt, speed) {
      for (let i=bits.length-1; i>=0; i--) {
        const bit = bits[i];
        bit.life -= dt;
        bit.x += (bit.dx-speed*.65)*dt;
        bit.dy -= 13*dt;
        bit.y += bit.dy*dt;
        if (bit.life<=0 || bit.y<0) bits.splice(i,1);
      }
      pool.count = Math.min(bits.length,pool.instanceMatrix.count);
      for (let i=0; i<pool.count; i++) {
        const bit = bits[i];
        dummy.position.set(bit.x,bit.y,bit.z);
        dummy.rotation.set(bit.life*8,bit.dx,bit.dy);
        dummy.scale.setScalar(bit.size*Math.min(1,bit.life*4));
        dummy.updateMatrix();
        pool.setMatrixAt(i,dummy.matrix);
        pool.setColorAt(i,tint.setHex(bit.color));
      }
      if (pool.count) {
        pool.instanceColor.needsUpdate = true;
        pool.instanceMatrix.needsUpdate = true;
      }
    },
    reset() { bits.length = pool.count = 0; },
  };
}
