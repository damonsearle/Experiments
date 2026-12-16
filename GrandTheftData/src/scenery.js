import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import palms from './art/palms.webp';
import panorama from './art/valley.webp';

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Keep the horizon at the back of the bridge as the camera changes lenses.
function createValley(scene) {
  const map = new THREE.TextureLoader().load(panorama);
  map.colorSpace = THREE.SRGBColorSpace;
  const uniforms = {
    valley: { value: map }, time: { value: 0 }, aspect: { value: 1 }, travel: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: `
      uniform sampler2D valley;
      uniform float time, aspect, travel;
      varying vec2 vUv;
      void main() {
        float width = min(1., aspect * .65);
        float y = 1. - vUv.y;
        float h = clamp(2. / aspect, 1., 1.3);
        // Fit the sun without stretching it, then compress the distant valley.
        float v = .60 - (y - .295) * h - .125 * smoothstep(.38, .59, y);
        v = abs(v);
        vec2 p = vec2((vUv.x - .5) * width + .5, v);
        p.x += (1. - width) * (.09 * sin(travel * .008) - .09);
        // Shimmer only below the waterline. Keep the silhouettes crisp.
        float water = smoothstep(.218, .125, p.y);
        float ripples = sin(p.y * 420. + time * 2. + 4. * sin(p.x * 21. + time))
                      + sin(p.y * 250. - time * 2.4 + p.x * 87.);
        p.xy += vec2(.001, .002) * ripples * water;
        vec3 rgb = texture2D(valley, p).rgb;
        rgb += vec3(.6, .34, .11) * water * pow(max(0., ripples * .5), 10.);
        gl_FragColor = vec4(rgb, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  return uniforms;
}

function trackMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d');
  c.fillStyle = '#071331';
  c.fillRect(0, 0, 1024, 1024);
  const random = seeded(73);
  function panel(x, y, w, h, color) {
    const cut = 15;
    c.beginPath();
    c.moveTo(x + cut, y);
    for (const [dx, dy] of [[w-cut,0],[w,cut],[w,h-cut],[w-cut,h],[cut,h],[0,h-cut],[0,cut]]) {
      c.lineTo(x + dx, y + dy);
    }
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = '#819db1';
    c.lineWidth = 3;
    c.stroke();
    for (const i of [x+20, x+w-20]) for (const j of [y+20, y+h-20]) {
      c.fillStyle = '#172842';
      c.beginPath();
      c.arc(i, j, 5, 0, Math.PI*2);
      c.fill();
    }
  }
  for (let x = 0; x < 1024; x += 512) {
    panel(x+4, 138, 504, 748, '#445878');
    for (const y of [12, 900]) {
      panel(x+5, y, 502, 112, '#263955');
      c.fillStyle = '#0d1830';
      c.fillRect(x+68, y+40, 375, 32);
      c.fillStyle = '#24e6ff';
      c.fillRect(x+78, y+48, 355, 16);
      c.fillStyle = '#daffff';
      c.fillRect(x+78, y+51, 355, 6);
    }
    for (const y of [202, 810]) {
      c.fillStyle = '#a2b2c1';
      c.fillRect(x+10, y, 492, 8);
      c.fillStyle = '#ffbc33';
      for (let i = 0; i < 3; i++) {
        const a = x + 200 + i*46;
        c.beginPath();
        c.moveTo(a, y === 202 ? y+36 : y-36);
        for (const [dx,dy] of [[23,36],[49,65],[23,94],[0,94],[25,65]]) {
          c.lineTo(a+dx, y === 202 ? y+dy : y-dy);
        }
        c.fill();
      }
    }
  }
  c.fillStyle = '#d6ebff11';
  for (let i = 0; i < 48000; i++) c.fillRect(random()*1024, random()*1024, 1+random()*5, 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = 16;
  texture.anisotropy = 8;
  return texture;
}

function createBridge(scene) {
  const map = trackMap();
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(80, 5), new THREE.MeshStandardMaterial({
    map, roughness: .38, metalness: .22, emissive: 0x87c7ff, emissiveMap: map, emissiveIntensity: .32,
  }));
  deck.rotation.x = -Math.PI/2;
  deck.position.y = -.015;
  deck.receiveShadow = true;
  scene.add(deck);
  function beam(y, z, h, depth, color) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(80, h, depth), new THREE.MeshBasicMaterial({color}));
    strip.position.set(0, y, z);
    scene.add(strip);
  }
  beam(-6, 0, 11.96, 4.99, 0x101a3a);
  for (const side of [-1, 1]) {
    beam(-.08, side*2.49, .16, .12, 0x253657);
    beam(-.03, side*2.51, .04, .13, 0x56f6ff);
    beam(-.25, side*2.5, .07, .04, 0xffaa22);
  }
  return map;
}

// Build curved leaves with a ridged spine. Tint each section from the shaded
// root to the sunlit tip, then combine each island into a single draw call.
function frond(origin, angle, length, rise, bend, width, tint) {
  const g = new THREE.PlaneGeometry(1, 1, 2, 10);
  const p = g.attributes.position, colors = [];
  const color = new THREE.Color(tint);
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i/3)/10, side = i%3-1;
    const spread = width * Math.pow(Math.sin(t*Math.PI), .7);
    const forward = length*t;
    p.setXYZ(i,
      origin.x + Math.cos(angle)*forward + Math.sin(angle)*side*spread,
      origin.y + rise*t + bend*t*(1-t)*4 - Math.abs(side)*spread*.45,
      origin.z + Math.sin(angle)*forward - Math.cos(angle)*side*spread);
    const light = (.18 + .9*t) * (side === 1 ? .64 : 1);
    colors.push(color.r*light, color.g*light, color.b*light);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

function createBanks(scene, lean) {
  // The long strip extends below the deck at both camera distances.
  const map = new THREE.TextureLoader().load(palms);
  map.colorSpace = THREE.SRGBColorSpace;
  // Crossfade an overlap between copies so the palms never pop at a seam.
  const offset = {value: 0};
  const shore = new THREE.Mesh(new THREE.PlaneGeometry(80,5.7), new THREE.ShaderMaterial({
    uniforms: {flora:{value:map}, offset},
    transparent:true, depthWrite:false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D flora;
      uniform float offset;
      void main() {
        vec2 p = vec2((vUv.x-.5)*5.+offset,vUv.y);
        vec2 dx = dFdx(p), dy = dFdy(p);
        p.x = fract(p.x)*.94;
        vec4 color = textureGrad(flora,p,dx,dy);
        if (p.x < .06) {
          vec4 edge = textureGrad(flora,p+vec2(.94,0.),dx,dy);
          color = mix(edge,color,smoothstep(0.,.06,p.x));
        }
        gl_FragColor = color;
        #include <colorspace_fragment>
      }`,
  }));
  shore.position.set(0,1,-5.5);
  scene.add(shore);

  // Near leaves pass in front of the bridge fascia without entering the lane.
  const random = seeded(26);
  const material = new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide});
  const palette = [0x007783,0x117c75,0x184775,0x67b64d];
  const strip = new THREE.Group();
  for (let x = -20; x < 20; x += 2) {
    const parts = [];
    for (let i = 0; i < (lean ? 3 : 5); i++) {
      const origin = new THREE.Vector3(random()*2,-1.6+random()*.32,3+random()*.75);
      for (let j = 0; j < 12; j++) {
        const length = .45+random()*.77;
        parts.push(frond(origin,j*2.4,length,.3+random()*.8,.23,length*.23,palette[j%4]));
      }
      if (i === 1) {
        origin.y += .5;
        for (let j = 0; j < 7; j++) {
          parts.push(frond(origin, j*2.4, .18+random()*.22, .28+random()*.3, .045, .09, j%2 ? 0xff5041 : 0xffae19));
        }
      }
    }
    const leaves = new THREE.Mesh(mergeGeometries(parts), material);
    leaves.position.x = x;
    strip.add(leaves);
  }
  const copy = strip.clone();
  scene.add(strip, copy);
  return (distance, aspect) => {
    offset.value = (.98 + distance*.38/16) % 1;
    // Anchor the roots beyond the lower edge in tall portrait views.
    const stretch = Math.max(1, 1.14/aspect);
    strip.scale.y = copy.scale.y = stretch;
    strip.position.y = copy.position.y = (stretch-1)*.12;
    strip.position.x = -(distance % 40);
    copy.position.x = strip.position.x+40;
  };
}

export function createScenery(scene, { lean }) {
  const sky = createValley(scene);
  const deck = createBridge(scene);
  const moveBanks = createBanks(scene, lean);
  const random = seeded(234);
  const particles = new THREE.BufferGeometry();
  const positions = new Float32Array((lean ? 72 : 150)*3);
  for (let i = 0; i < positions.length; i+=3) {
    positions[i] = random()*32-16;
    positions[i+1] = random()*6;
    positions[i+2] = -random()*7-1;
  }
  particles.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const sparks = new THREE.Points(particles, new THREE.PointsMaterial({
    size: .053, color: 0xffdc63, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  scene.add(sparks);
  let distance = 0, time = 0;
  return {
    update(dt, speed, aspect) {
      time += dt;
      distance += speed * dt;
      sky.aspect.value = aspect;
      sky.time.value = time;
      sky.travel.value = distance;
      deck.offset.x = (distance/5)%1;
      moveBanks(distance, aspect);
      for (let i = 0; i < positions.length; i+=3) {
        positions[i] -= dt*(speed*.68+.16);
        if (positions[i] < -16) positions[i] += 32;
        positions[i+1] += dt*(.13+.09*Math.sin(time*2+i));
        if (positions[i+1] > 6) positions[i+1] -= 6;
      }
      particles.attributes.position.needsUpdate = true;
    },
  };
}
