import * as THREE from 'three';
import { createJerry as createSharedJerry } from '../../shared/jerry/jerry.js';

export function createJerry(scene) {
  const jerry = createSharedJerry();
  jerry.group.position.set(-2.9, 0, 0);
  scene.add(jerry.group);

  // Soft contact beneath the feet, including when the sun casts a long shadow.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0, '#04072b');
  gradient.addColorStop(.44, '#050c29ab');
  gradient.addColorStop(1, '#02052a00');
  context.fillStyle = gradient;
  context.fillRect(0,0,128,128);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.9), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false,
  }));
  contact.rotation.x = -Math.PI/2;
  contact.position.set(jerry.group.position.x, -.005, 0);
  scene.add(contact);
  jerry.contact = contact;
  return jerry;
}
