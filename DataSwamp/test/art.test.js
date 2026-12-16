import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ARSENAL, projectileMesh } from '../src/game/weapons.js';
import { createSparks } from '../src/scene/sparks.js';

test('every storage model has visible geometry and shares resources between throws', () => {
  const tints = new Set();
  for (const spec of ARSENAL) {
    const a = projectileMesh(spec);
    const b = projectileMesh(spec);
    assert.ok(a.children.length > 0, spec.id);
    a.children.forEach((mesh,i) => {
      assert.notEqual(mesh,b.children[i]);
      assert.equal(mesh.geometry,b.children[i].geometry);
      assert.equal(mesh.material,b.children[i].material);
    });
    const size = new THREE.Box3().setFromObject(a).getSize(new THREE.Vector3());
    assert.ok(size.x > .3 && size.x < 1 && size.z > .1, spec.id);
    tints.add(spec.tint);
  }
  assert.equal(tints.size, ARSENAL.length);
});

test('impact fragments reuse their buffer, expire and clear on restart', () => {
  const scene = new THREE.Scene();
  const effects = createSparks(scene);
  const batch = scene.children[0];
  const buffer = batch.instanceMatrix;
  effects.burst(0,1,0,0xffbb37,buffer.count + 10);
  effects.update(.016);
  assert.equal(batch.count, buffer.count);
  effects.update(1);
  assert.equal(batch.count, 0);
  effects.burst(2,1,3,0xffbb37,1);
  effects.update(.016);
  assert.equal(batch.count,1);
  effects.clear();
  effects.update(.016);
  assert.equal(batch.count,0);
  assert.equal(batch.instanceMatrix,buffer);
  assert.equal(scene.children.length,1);
});
