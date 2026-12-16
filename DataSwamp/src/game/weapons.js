import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { batchParts } from '../scene/geometry.js';

/* --------------------------------------------------------------------------
   The storage ladder. Damage climbs with modernity, ammo falls, and each tier
   handles differently so the older ones keep a niche.

   Strictly ascending damage would normally make the low tiers dead weight.
   Three things stop that, and all three live in this table: scarcity (you
   cannot hold enough of a high tier to clear a fight), handling (the tape's
   slow field and the drive's shrapnel solve problems raw damage does not), and
   the floppy being infinite so there is always a floor to fall back to.

   M3 ships the first four. Tiers 5-7 keep their stats here as the design record
   and get their handling at M5.
   -------------------------------------------------------------------------- */

export const WEAPONS = [
  {
    id: 'floppy', name: 'Floppy Disk', tier: 1,
    damage: 10, cooldown: .17, speed: 27, range: 21, magazine: Infinity,
    tint: 0xffbb37, arc: .45,
  },
  {
    id: 'cd', name: 'CD-ROM', tier: 2,
    damage: 18, cooldown: .16, speed: 32, range: 24, magazine: 40,
    tint: 0x5cffff, arc: .3,
    // Skips off its first target to a second one. Rewards firing into a pack.
    ricochet: 1, ricochetReach: 9,
  },
  {
    id: 'tape', name: 'Tape Drive', tier: 3,
    damage: 26, cooldown: .48, speed: 19, range: 20, magazine: 24,
    tint: 0xff8662, arc: .35,
    // Punches through a line of them and unspools as it goes; the spilt tape
    // is what makes this tier worth carrying past the point its damage is beaten.
    pierce: 3,
    trail: { every: 1.4, radius: 1.15, life: 5, slow: .45 },
  },
  {
    id: 'hdd', name: 'Hard Drive', tier: 4,
    damage: 38, cooldown: .55, speed: 17, range: 18, magazine: 18,
    tint: 0xf989c2, arc: 1.9,
    // Lobbed, and the platter comes apart on landing. The blast is what lets it
    // answer a swarm that a bigger single hit cannot.
    blast: { radius: 2.5, damage: 16 },
  },
  {
    id: 'usb', name: 'USB Drive', tier: 5,
    damage: 50, cooldown: .3, speed: 44, range: 30, magazine: 14,
    tint: 0x79afff, arc: .08,
    // Flat and fast. No arc worth the name, which is the point — this is the
    // tier you reach for when something is charging and you need it dead now.
  },
  {
    id: 'ssd', name: 'SSD', tier: 6,
    damage: 68, cooldown: .34, speed: 62, range: 34, magazine: 10,
    tint: 0x32ffa2, arc: .04,
    pierce: 2,
  },
  {
    id: 'cloud', name: 'Cloud', tier: 7,
    damage: 90, cooldown: .8, speed: 15, range: 26, magazine: 6,
    tint: 0xd4adff, arc: 1.1,
    // Slow, homing, and it rains on everything nearby when it arrives. The only
    // tier that will find a target you did not aim at.
    homing: 5.5, homingReach: 12,
    blast: { radius: 4, damage: 30 },
  },
];

// The full ladder is armed from M5. Tiers 5-7 are rare enough that the floppy is
// still doing most of the work.
export const ARSENAL = WEAPONS;

export const WEAPON_BY_ID = new Map(WEAPONS.map(weapon => [weapon.id, weapon]));

// What the wildlife throws back. The other half of the joke: the bigger the
// dinosaur, the more complicated the format, the more it hurts. These are the
// only saturated things on screen besides the pickups, so they read against the
// swamp's mossy greens no matter how busy the arena gets.
export const FORMATS = [
  { id: 'txt', name: '.TXT', damage: 4, speed: 14, range: 26, tint: 0xe8e2d0, arc: .35 },
  { id: 'csv', name: '.CSV', damage: 8, speed: 16, range: 26, tint: 0xe0912f, arc: .4 },
  { id: 'xls', name: '.XLS', damage: 14, speed: 12, range: 30, tint: 0x46b06e, arc: 1.5 },
  // Dropped from above, so `fromAbove` opts it out of the jump dodge. The
  // Pteranodon punishes standing still instead of punishing being on the ground.
  { id: 'pdf', name: '.PDF', damage: 18, speed: 15, range: 28, tint: 0xd0453a, arc: .5, fromAbove: true },
  { id: 'zip', name: '.ZIP', damage: 26, speed: 18, range: 26, tint: 0xc9a227, arc: .6 },
  { id: 'iso', name: '.ISO', damage: 34, speed: 10, range: 30, tint: 0x8f7fd0, arc: .8 },
  { id: 'sql', name: '.SQL', damage: 50, speed: 13, range: 32, tint: 0x3fa9c9, arc: .7 },
];

export const FORMAT_BY_ID = new Map(FORMATS.map(format => [format.id, format]));

/* ------------------------------------------------------------- shared stock */

// Geometry and materials are module-level and shared. A projectile mesh is
// cloned from a prototype built on first use; nothing here allocates per shot.
const plastic = new THREE.MeshStandardMaterial({ color: 0x203149, roughness: .55 });
const metal = new THREE.MeshStandardMaterial({ color: 0xb4def2, roughness: .32, metalness: .38 });
const paper = new THREE.MeshStandardMaterial({ color: 0xfff1c6, roughness: .9 });
const platter = new THREE.MeshStandardMaterial({ color: 0xd6dde2, roughness: .12, metalness: .52 });
const spool = new THREE.MeshStandardMaterial({ color: 0x071922, roughness: .7 });
const gold = new THREE.MeshStandardMaterial({ color: 0xffbc26, metalness: .65, roughness: .35 });
const pcb = new THREE.MeshStandardMaterial({ color: 0x00835c, roughness: .65, metalness: .15 });
const blue = new THREE.MeshStandardMaterial({ color: 0x1964cb, roughness: .42 });
const cloudSkin = new THREE.MeshStandardMaterial({ color: 0xe8dcff, roughness: .76, emissive: 0x9363cc, emissiveIntensity: .58 });
const stripe = new THREE.MeshStandardMaterial({color:0xff522c, roughness:.4});
const light = new THREE.MeshBasicMaterial({color:0x58ffef, toneMapped:false});
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const puff = new THREE.SphereGeometry(1, 14, 10);
const discRing = new THREE.RingGeometry(.035, .25, 32);
discRing.rotateX(-Math.PI / 2);
const discColors = [];
const discColor = new THREE.Color();
for (let i = 0; i < discRing.attributes.position.count; i++) {
  const p = discRing.attributes.position;
  discColor.setHSL((Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2) + 1) % 1, .72, .59);
  discColors.push(discColor.r, discColor.g, discColor.b);
}
discRing.setAttribute('color', new THREE.Float32BufferAttribute(discColors, 3));
const discSkin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .24, metalness: .25, side: THREE.DoubleSide });
const groove = new THREE.TorusGeometry(.19, .002, 4, 32);
groove.rotateX(Math.PI / 2);

function block(group, material, position, scale) {
  const object = mount(group, unitBox, material, position);
  object.scale.set(...scale);
  return object;
}

const shell = new RoundedBoxGeometry(.42,.05,.42,2,.018);
const shutter = new THREE.BoxGeometry(.17, .022, .13);
const label = new THREE.BoxGeometry(.26, .02, .16);
const hub = new THREE.CylinderGeometry(.07, .07, .026, 14);
const caseBody = new RoundedBoxGeometry(.46,.12,.30,2,.025);
const reel = new THREE.CylinderGeometry(.09, .09, .13, 14);
const driveBody = new RoundedBoxGeometry(.40,.13,.30,2,.025);
const driveTop = new THREE.CylinderGeometry(.11, .11, .02, 16);

function mount(group, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

const BUILD = {
  floppy(group) {
    mount(group, shell, plastic);
    mount(group, shutter, metal, [0,.027,-.135]).scale.x=1.35;
    block(group,spool,[.055,.039,-.14],[.052,.004,.088]);
    mount(group,label,paper,[0,.028,.084]).scale.set(1.23,1,1.28);
    block(group,gold,[0,.04,.002],[.32,.006,.046]);
    for(let i=0;i<3;i++) block(group,plastic,[-.025,.04,.057+.042*i],[.205,.004,.009]);
    for(const x of [-.178,.178]) block(group,spool,[x,.027,.155],[.036,.005,.04]);
    mount(group,hub,metal,[0,-.026,0]);
    block(group,spool,[0,-.042,0],[.03,.006,.03]);
  },
  // Flat, mirror-bright, and it flies edge-on so the disc face catches the key.
  cd(group) {
    mount(group, discRing, discSkin);
    mount(group, groove, metal, [0, .003, 0]);
    for(const scale of [.26,.35,1.27]) {
      mount(group,groove,scale<1 ? light : paper,[0,.002,0]).scale.set(scale,2,scale);
    }
    mount(group,new THREE.RingGeometry(.035,.057,48),discSkin.clone(),[0,.002,0],[-Math.PI/2,0,0]).material.vertexColors=false;
  },
  tape(group) {
    mount(group, caseBody, stripe);
    block(group,paper,[0,.061,0],[.42,.007,.235]);
    block(group,plastic,[0,.064,0],[.41,.008,.19]);
    for (const x of [-.11, .11]) {
      mount(group, reel, spool, [x, .015, 0]);
      const centre = mount(group, hub, paper, [x, .087, 0]); centre.scale.set(.6, .4, .6);
      for (let i = 0; i < 3; i++) block(group, spool, [x + Math.cos(i * 2.094) * .023, .094, Math.sin(i * 2.094) * .023], [.014, .003, .014]);
    }
    block(group, gold, [0, .069, -.113], [.36,.008,.026]);
    block(group, metal, [0, .005, .151], [.15, .035, .008]);
  },
  hdd(group) {
    mount(group, driveBody, metal);
    block(group,stripe,[0,.012,0],[.401,.026,.295]);
    block(group,pcb,[0,-.064,0],[.355,.01,.26]);
    for(let i=0;i<3;i++) block(group,plastic,[-.11+.1*i,-.073,0],[.08,.013,.116]);
    block(group, spool, [0, .067, 0], [.36, .008, .26]);
    const disk = mount(group, driveTop, platter, [-.035, .079, 0]); disk.scale.setScalar(1.08);
    const centre = mount(group, hub, metal, [-.035, .095, 0]); centre.scale.set(.43, .5, .43);
    const arm = block(group, metal, [.08, .103, .04], [.17, .016, .026]); arm.rotation.y = -.6;
    for (const x of [-.175, .175]) for (const z of [-.125, .125]) block(group, spool, [x, .072, z], [.02, .008, .02]);
  },
  usb(group) {
    mount(group,new RoundedBoxGeometry(.32,.10,.16,3,.04),blue,[-.045,0,0]);
    mount(group,new THREE.TorusGeometry(.042,.01,6,18),metal,[-.216,0,0],[Math.PI/2,0,0]);
    block(group,light,[.074,0,0],[.018,.101,.161]);
    block(group, metal, [.18, 0, 0], [.14, .075, .135]);
    block(group, spool, [.252, .003, 0], [.003, .047, .10]);
    for (const z of [-.035, .035]) block(group, spool, [.18, .04, z], [.038, .003, .02]);
    block(group, paper, [-.045, .052, 0], [.16, .003, .018]);
  },
  ssd(group) {
    block(group, pcb, [0, 0, 0], [.48, .025, .20]);
    for (const x of [-.15, -.015, .12]) {
      block(group, plastic, [x, .029, 0], [.095, .035, .13]);
      for (const z of [-.078, .078]) block(group, metal, [x, .02, z], [.085, .009, .013]);
    }
    for (let i = 0; i < 7; i++) block(group, gold, [.232, .015, -.077 + i * .024], [.04, .007, .015]);
    block(group, paper, [-.15, .048, 0], [.07, .003, .065]);
    for(const x of [-.015,.12]) {
      for(const z of [-.035,0,.035]) block(group,light,[x,.048,z],[.052,.005,.006]);
    }
    for(let i=0;i<3;i++) block(group,plastic,[-.15+i*.135,-.026,0],[.1,.03,.13]);
  },
  cloud(group) {
    const halo = new THREE.TorusGeometry(.38,.009,6,48);
    mount(group,halo,light,[0,.028,0],[1.24,.21,0]);
    for(const x of [-.14,0,.14]) {
      block(group,light,[x,-.21,0],[.028,x===0 ? .155 : .095,.028]);
    }
    for (const [x, y, z, size] of [[-.18, 0, 0, .17], [0, .08, 0, .22], [.2, .02, 0, .16], [0, -.025, .1, .16], [0, -.025, -.1, .16]]) {
      const ball = mount(group, puff, cloudSkin, [x, y, z]); ball.scale.setScalar(size);
    }
  },
};

// Incoming formats are sheets of paper with a coloured header band. They are
// emissive as well as lit, because a shot flying out of the fog at Jerry has to
// be readable before it is close enough for the key light to reach it.
const sheet = new RoundedBoxGeometry(.38,.04,.36,1,.016);

function buildPage(format, group) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const c = canvas.getContext('2d');
  const tint = '#' + new THREE.Color(format.tint).getHexString();
  c.fillStyle = '#fff5d7'; c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#082b37'; c.fillRect(0,0,128,42);
  c.fillStyle = tint; c.fillRect(0,40,128,6);
  c.font = 'bold 36px monospace'; c.fillText(format.name, 17, 33);
  c.fillStyle = '#737c6d';
  if (format.id === 'xls' || format.id === 'csv') {
    for (let x = 12; x < 120; x += 25) c.fillRect(x, 49, 2, 65);
    for (let y = 49; y < 120; y += 16) c.fillRect(12, y, 101, 2);
  } else if (format.id === 'zip') {
    for (let y = 46; y < 119; y += 10) c.fillRect(y % 20 ? 58 : 66, y, 9, 7);
  } else if (format.id === 'iso') {
    c.beginPath(); c.arc(64, 80, 29, 0, Math.PI * 2); c.strokeStyle = tint; c.lineWidth = 9; c.stroke();
    c.beginPath(); c.arc(64, 80, 6, 0, Math.PI * 2); c.stroke();
  } else {
    for (let y = 51; y < 117; y += 13) c.fillRect(13, y, y % 3 ? 94 : 64, 4);
  }
  c.fillStyle = '#fff5df'; c.beginPath(); c.moveTo(104, 128); c.lineTo(104, 104); c.lineTo(128, 104); c.fill();
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  block(group,new THREE.MeshBasicMaterial({color:format.tint,toneMapped:false}),[0,0,0],[.407,.03,.39]);
  mount(group, sheet, new THREE.MeshStandardMaterial({
    map,
    color: 0xffffff,
    roughness: .85,
    emissive: new THREE.Color(format.tint).multiplyScalar(.25),
  }));
}

// Tiers without a silhouette yet fall back to a tinted slug rather than
// throwing, so selecting one can never break a run.
function buildGeneric(spec, group) {
  const material = metal.clone();
  material.color = new THREE.Color(spec.tint);
  mount(group, new THREE.CylinderGeometry(.19, .19, .06, 14), material);
}

const prototypes = new Map();
const pageIds = new Set(FORMATS.map(format => format.id));

export function projectileMesh(spec) {
  if (!prototypes.has(spec.id)) {
    const group = new THREE.Group();
    if (pageIds.has(spec.id)) buildPage(spec, group);
    else if (BUILD[spec.id]) BUILD[spec.id](group);
    else buildGeneric(spec, group);
    batchParts(group);
    prototypes.set(spec.id, group);
  }
  return prototypes.get(spec.id).clone();
}
