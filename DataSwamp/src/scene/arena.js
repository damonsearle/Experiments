import * as THREE from 'three';

import { createLagoon } from './lagoon.js';
import { createFlora } from './flora.js';
import { createRuins } from './ruins.js';
import { groundGeometry, buildPlatform, dressTerrain } from './terrain.js';

export const ARENA_RADIUS = 26;

const WATER_Y = -.45;

/* --------------------------------------------------------------------------
   The swamp. A prehistoric wetland that is also, quietly, a data centre that
   lost.

   The floor is one continuous mud flat rather than a scatter of true islands.
   Real islands with water between them would fragment an arena that has to
   support free movement in every direction, and the first thing that breaks
   when you fragment it is the swarm — Compsognathus need somewhere to swarm
   *to*. So the water rings the flat and pools around its edge, and the height
   variation comes from platforms sitting on top of it instead.
   -------------------------------------------------------------------------- */

export function createArena(scene, { lean = false } = {}) {
  scene.background = new THREE.Color(0x247273);
  scene.fog = new THREE.FogExp2(0x51a4a0, .016);
  const lagoon = createLagoon(scene, WATER_Y);

  // Broadly neutral key with coloured fill. A coloured key flattens Jerry's tan
  // hide to a silhouette, which is the mistake the first game made.
  const key = new THREE.DirectionalLight(0xffe0a6, 2.35);
  key.position.set(19, 17, 7);
  key.castShadow = true;
  // Halved on phones. Because the shadow camera already travels with Jerry and
  // covers only ±15 units, 1024 there still lands more texels per metre than a
  // 2048 map stretched across the whole arena would have.
  const shadowSize = lean ? 1024 : 2048;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  // The §8 shadow decision: rather than one map stretched over the whole arena,
  // a tight camera that travels with Jerry. Same memory, roughly six times the
  // texel density where anyone is actually looking. The light and its target
  // are moved together each frame so the shadow direction never changes.
  const SHADOW_REACH = 15;
  key.shadow.camera.left = -SHADOW_REACH;
  key.shadow.camera.right = SHADOW_REACH;
  key.shadow.camera.top = SHADOW_REACH;
  key.shadow.camera.bottom = -SHADOW_REACH;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 90;
  key.shadow.bias = -.0016;
  key.shadow.normalBias = .02;
  scene.add(key);
  scene.add(key.target);

  scene.add(new THREE.HemisphereLight(0xc5eeff, 0x538383, 1.78));

  const bounce = new THREE.DirectionalLight(0x91efff, 1.25);
  bounce.position.set(-10, 4, -12);
  scene.add(bounce);

  const rim = new THREE.DirectionalLight(0xff9c48, 1.15);
  rim.position.set(32, 7, 2);
  scene.add(rim);

  const earth = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'floor.png');
  earth.colorSpace = THREE.SRGBColorSpace;
  earth.anisotropy = lean ? 2 : 8;
  earth.wrapS = earth.wrapT = THREE.MirroredRepeatWrapping;
  earth.repeat.set(6,6);

  // Stops just past the reeds so the water ring is actually visible from inside
  // the arena rather than being a plane nobody ever sees.
  const ground = new THREE.Mesh(
    groundGeometry(ARENA_RADIUS),
    new THREE.MeshStandardMaterial({ roughness: .93, metalness: 0, map: earth, bumpMap: earth, bumpScale: .025, vertexColors: true }),
  );
  ground.receiveShadow = true;
  scene.add(ground);

  /* -------------------------------------------------------- raised platforms */

  // Circles on the XZ plane with a height. Jerry is blocked by one while he is
  // below its top and stands on it once he is above, so the same list is both
  // the collision set and the walkable height field.
  const obstacles = [];
  const props = new THREE.Group();
  scene.add(props);

  const mudMaterial = new THREE.MeshStandardMaterial({ roughness: .96, color: 0x885540, flatShading: true });

  const layout = [
    { x: 6, z: -4, radius: 2.4, height: 1, kind: 'bank' },
    { x: -7, z: 3, radius: 2.9, height: 1.5, kind: 'stone' },
    { x: 2, z: 10, radius: 2.2, height: .8, kind: 'board' },
    { x: -5, z: -11, radius: 3.2, height: 1.8, kind: 'bank' },
    { x: 13, z: 8, radius: 2.6, height: 1.2, kind: 'board' },
    { x: -14, z: -4, radius: 2.3, height: 1, kind: 'bank' },
    { x: 15, z: -12, radius: 2.7, height: 1.6, kind: 'stone' },
    { x: -12, z: 13, radius: 2.5, height: 1.1, kind: 'board' },
  ];

  for (const spot of layout) {
    props.add(buildPlatform(spot, mudMaterial));
    obstacles.push({ x: spot.x, z: spot.z, radius: spot.radius, height: spot.height, standable: spot.kind !== 'stone' });
  }

  /* ------------------------------------------------------------------- spores */

  const SPORES = lean ? 70 : 150;
  const light = document.createElement('canvas');
  light.width = light.height = 64;
  const ink = light.getContext('2d');
  const glow = ink.createRadialGradient(32,32,0,32,32,32);
  for (const [radius, tint] of [[0,'white'],[.14,'#feffbc'],[.26,'#aaff6baa'],[1,'#53ffd600']]) glow.addColorStop(radius,tint);
  ink.fillStyle = glow;
  ink.fillRect(0,0,64,64);
  const sporePositions = new Float32Array(SPORES * 3);
  const sporeDrift = new Float32Array(SPORES);
  for (let i = 0; i < SPORES; i++) {
    sporePositions[i * 3] = (Math.random() - .5) * ARENA_RADIUS * 2.4;
    sporePositions[i * 3 + 1] = Math.random() * 9;
    sporePositions[i * 3 + 2] = (Math.random() - .5) * ARENA_RADIUS * 2.4;
    sporeDrift[i] = .12 + Math.random() * .5;
  }
  const sporeGeometry = new THREE.BufferGeometry();
  sporeGeometry.setAttribute('position', new THREE.BufferAttribute(sporePositions, 3));
  const spores = new THREE.Points(sporeGeometry, new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(light), blending: THREE.AdditiveBlending,
    size: .25,
    transparent: true,
    opacity: .78,
    depthWrite: false,
  }));
  scene.add(spores);

  // Ruins first: the mainframe adds itself to the obstacle list, and the flora
  // planter reads that list to avoid growing ferns through it.
  const ruins = createRuins(scene, { obstacles });
  createFlora(scene, { radius: ARENA_RADIUS, obstacles, lean });
  dressTerrain(scene, { radius: ARENA_RADIUS, obstacles, lean, wet: lagoon.water });

  /* -------------------------------------------------------------------- api */

  // The walkable height under a point: the top of the tallest platform covering
  // it, or the mud flat. Stones are deliberately excluded — they are cover to
  // hide behind, not furniture to stand on.
  function groundHeight(x, z) {
    let top = 0;
    for (const obstacle of obstacles) {
      if (!obstacle.standable) continue;
      const dx = x - obstacle.x;
      const dz = z - obstacle.z;
      if (dx * dx + dz * dz > obstacle.radius * obstacle.radius) continue;
      if (obstacle.height > top) top = obstacle.height;
    }
    return top;
  }

  let elapsed = 0;

  function update(dt, focus) {
    elapsed += dt;
    ruins.update(dt);

    lagoon.update(dt);

    spores.rotation.y = elapsed * .015;
    const sporeArray = sporeGeometry.attributes.position.array;
    for (let i = 0; i < SPORES; i++) {
      sporeArray[i * 3 + 1] += sporeDrift[i] * dt;
      if (sporeArray[i * 3 + 1] > 9) sporeArray[i * 3 + 1] = 0;
    }
    sporeGeometry.attributes.position.needsUpdate = true;

    // Carry the shadow camera with Jerry. Light and target move as a pair so the
    // sun direction is unchanged and only the covered area moves.
    if (focus) {
      key.position.set(focus.x + 19, 17, focus.z + 7);
      key.target.position.set(focus.x, 0, focus.z);
      key.target.updateMatrixWorld();
    }
  }

  return { obstacles, radius: ARENA_RADIUS, groundHeight, update, waterY: WATER_Y };
}
