import * as THREE from 'three';
import { createJerry } from './jerry.js';
import { createScenery } from './scenery.js';
import { createFile, createParticles } from './files.js';

const canvas = document.querySelector('#game');
const lean = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x554fad);
const camera = new THREE.PerspectiveCamera(39, 1, .1, 100);

scene.add(new THREE.HemisphereLight(0xfff5ff, 0x9587df, 1.48));
const sun = new THREE.DirectionalLight(0xffcc80, 5.2);
sun.position.set(-6, 7, -8);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(lean ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left:-10, right:10, top:7, bottom:-7, near:.5, far:32 });
sun.shadow.normalBias = .025;
sun.shadow.bias = -.00025;
scene.add(sun);
const key = new THREE.DirectionalLight(0xffe4c8, 2.32);
key.position.set(3, 5, 5);
const rim = new THREE.PointLight(0x68eeff, 27, 7);
rim.position.set(-.9, 3, -1.9);
scene.add(key, rim);

const jerry = createJerry(scene);
const player = jerry.group;
const scenery = createScenery(scene, {lean});
const particles = createParticles(scene);
const obstacles = [];

const byId = id => document.getElementById(id);
const ui = {
  score: byId('score'), best: byId('highScore'), lives: byId('lives'),
  start: byId('startButton'), over: byId('gameOverPanel'), final: byId('finalScore'),
  pause: byId('pausePanel'), toast: byId('toast'), sound: byId('soundButton'),
  screen: byId('fullscreenButton'), app: byId('app'),
};
let needsRender = true;
let state = 'ready';
let score = 0, lives = 3, speed = 5.8, spawnTimer = .8, elapsed = 0, stride = 0;
let soundOn = true, audioContext;
let highScore = Number(localStorage.getItem('dataDashHighScore') || 0);
const formatScore = value => String(value).padStart(6, '0');
ui.best.textContent = formatScore(highScore);

function renderLives() {
  ui.lives.innerHTML = Array.from({length:3}, (_,i) =>
    `<svg class="life${i>=lives ? ' lost' : ''}" aria-hidden="true"><use href="#heart"/></svg>`).join('');
  ui.lives.setAttribute('aria-label', lives === 1 ? '1 life' : lives+' lives');
}

function setState(next) {
  needsRender = true;
  document.body.dataset.state = state = next;
  ui.over.hidden = next !== 'over';
  ui.pause.hidden = next !== 'paused';
  ui.toast.classList.remove('show');
}

jerry.ready.then(() => {
  ui.start.querySelector('span').textContent = 'Start run';
  ui.start.disabled = false;
}).catch(error => {
  console.error('Jerry could not load', error);
  ui.start.querySelector('span').textContent = 'Retry load';
  ui.start.disabled = false;
});

function beep(frequency, duration, type = 'square', volume = .035) {
  if (!soundOn) return;
  audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.value = volume;
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  gain.gain.exponentialRampToValueAtTime(.0001, audioContext.currentTime + duration);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function resetGame() {
  for (const o of obstacles) scene.remove(o);
  obstacles.length = 0;
  particles.reset();
  score = 0;
  lives = 3;
  speed = 5.8;
  spawnTimer = .8;
  elapsed = stride = jerry.velocity = player.position.y = 0;
  player.rotation.z = 0;
  ui.score.textContent = formatScore(score);
  renderLives();
}

function startGame() {
  if (jerry.error) return location.reload();
  if (!jerry.loaded) return;
  resetGame();
  setState('running');
  beep(420, .09);
  setTimeout(() => beep(650, .12), 90);
}

function jump() {
  if (state === 'ready') return startGame();
  if (state !== 'running' || player.position.y > .04) return;
  jerry.velocity = 8.1;
  particles.burst(player.position.x, .04, 0x71fcff, 11);
  beep(520, .11, 'triangle', .04);
}

function togglePause() {
  if (state === 'running') setState('paused');
  else if (state === 'paused') setState('running');
}

function hit(file) {
  file.userData.hit = true;
  file.visible = false;
  particles.burst(file.position.x, .7, 0xff4145, 32);
  lives--;
  renderLives();
  beep(115, .28, 'sawtooth', .06);
  ui.app.classList.add('impact');
  player.rotation.z = -.18;
  if (lives <= 0) {
    highScore = Math.max(highScore, score);
    localStorage.setItem('dataDashHighScore', highScore);
    ui.best.textContent = formatScore(highScore);
    ui.final.textContent = score.toLocaleString();
    setState('over');
  }
}

function clearFile(file) {
  file.userData.cleared = true;
  file.visible = false;
  particles.burst(file.position.x, .85, file.userData.color, 26);
  score += 100;
  ui.score.textContent = formatScore(score);
  ui.toast.textContent = '+100';
  ui.toast.classList.add('show');
  beep(760, .07, 'sine', .025);
}

function update(dt) {
  elapsed += dt;
  speed = Math.min(11.5, 5.8 + elapsed * .075);
  jerry.velocity -= 20.5 * dt;
  player.position.y += jerry.velocity * dt;
  if (player.position.y <= 0) {
    if (jerry.velocity < -3) particles.burst(player.position.x, .04, 0xffcb57, 13);
    player.position.y = jerry.velocity = 0;
  }

  stride += dt * speed * 1.35;
  const step = Math.sin(stride);
  const air = Math.min(1, player.position.y*2);
  const swing = THREE.MathUtils.lerp(step, .73, air);
  jerry.legs[0].rotation.z = swing*.56;
  jerry.legs[1].rotation.z = -swing*.56;
  jerry.tail.rotation.y = Math.sin(elapsed*5)*.1;
  jerry.arms[0].rotation.z = -.5+swing*.34;
  jerry.arms[1].rotation.z = -.5-swing*.34;
  jerry.head.rotation.z = Math.sin(stride*2)*.035 + air*.11;
  jerry.jaw.rotation.z = -.32-Math.abs(step)*.1;
  jerry.propeller.rotation.y += dt*(10+speed*.8+air*13);
  player.rotation.z = THREE.MathUtils.damp(player.rotation.z, jerry.velocity*.014-.075, 8, dt);

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    const file = createFile();
    obstacles.push(file);
    scene.add(file);
    spawnTimer = Math.max(.88, 1.75 - speed*.055) + Math.random()*.48;
  }
  for (let i = obstacles.length-1; i >= 0; i--) {
    const file = obstacles[i];
    file.position.x -= speed*dt;
    file.rotation.y = -.13+Math.sin(elapsed*2+i)*.09;
    const dx = file.position.x-player.position.x;
    if (!file.userData.hit && !file.userData.cleared) {
      if (Math.abs(dx) < .75 && player.position.y < file.scale.y-.05) hit(file);
      else if (dx < -.85) clearFile(file);
    }
    if (file.position.x < -12) {
      scene.remove(file);
      obstacles.splice(i,1);
    }
  }
}

function idle(dt) {
  elapsed += dt;
  const breath = Math.sin(elapsed*2.3);
  jerry.legs[0].rotation.z = jerry.legs[1].rotation.z = 0;
  jerry.arms[0].rotation.z = -.6+breath*.08;
  jerry.arms[1].rotation.z = -.4-breath*.08;
  jerry.tail.rotation.y = Math.sin(elapsed*3)*.2;
  jerry.head.rotation.z = breath*.048;
  jerry.jaw.rotation.z = -.32-breath*.04;
  jerry.propeller.rotation.y += dt*3.6;
}

ui.start.addEventListener('click', startGame);
byId('restartButton').addEventListener('click', startGame);
byId('pauseButton').addEventListener('click', togglePause);
byId('resumeButton').addEventListener('click', togglePause);
ui.app.addEventListener('animationend', e => {
  if (e.animationName === 'flash') ui.app.classList.remove('impact');
  if (e.animationName === 'reward') ui.toast.classList.remove('show');
});
document.querySelectorAll('.menu').forEach(button => button.addEventListener('click', () => {
  resetGame();
  setState('ready');
}));
ui.sound.addEventListener('click', () => {
  soundOn = !soundOn;
  ui.sound.setAttribute('aria-pressed', soundOn);
  if (soundOn) beep(500, .08);
});
ui.screen.hidden = !document.fullscreenEnabled;
ui.screen.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    ui.screen.hidden = true;
  }
});
document.addEventListener('fullscreenchange', () => {
  ui.screen.setAttribute('aria-pressed', !!document.fullscreenElement);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'running') togglePause();
});
window.addEventListener('keydown', e => {
  if (e.code === 'Space' && e.target.matches('button:focus-visible') && state !== 'running') return;
  if (['Space','ArrowUp','KeyW'].includes(e.code)) {
    e.preventDefault();
    jump();
  }
  if (e.code === 'KeyP' && !e.repeat) togglePause();
});
canvas.addEventListener('pointerdown', jump);

// Off-axis projection keeps verticals straight and places Jerry independently
// of the camera pitch. Pull back and pan to the left lane as the run starts.
function resize() {
  needsRender = true;
  camera.aspect = innerWidth/innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, lean ? 1.5 : 2));
  renderer.setSize(innerWidth,innerHeight);
}
resize();
window.addEventListener('resize', resize);

let blend = 0;
function frameCamera(dt) {
  const portrait = camera.aspect <= 1;
  blend = THREE.MathUtils.damp(blend, state === 'ready' ? 0 : 1, 4.7, dt);
  const mix = (a,b) => THREE.MathUtils.lerp(a,b,blend);
  const menuHeight = portrait ? Math.max(9.35,4.35/camera.aspect) : Math.max(5.42,6.55/camera.aspect);
  const height = mix(menuHeight, Math.max(9.2,8.85/camera.aspect));
  const distance = height/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  const focus = mix(1.8, height*.265);
  const pitch = mix(.13,.18);
  const x = mix(portrait ? .5 : .72, .245);
  const y = mix(portrait ? .553 : .487, .5);
  camera.position.set(player.position.x, focus+Math.sin(pitch)*distance+player.position.y*.06, Math.cos(pitch)*distance);
  camera.lookAt(player.position.x, focus, 0);
  camera.setViewOffset(innerWidth,innerHeight, (.5-x)*innerWidth, (.5-y)*innerHeight,innerWidth,innerHeight);
  player.rotation.y = mix(-2.19+.085*Math.sin(elapsed*1.25), -.32);
  jerry.contact.material.opacity = .87-player.position.y*.35;
}

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), .04);
  if (!needsRender && (state === 'paused' || state === 'over')) return;
  needsRender = false;
  if (state === 'running') update(dt);
  else if (state === 'ready') idle(dt);
  const active = state === 'running' || state === 'ready';
  scenery.update(active ? dt : 0, state === 'running' ? speed : 0, camera.aspect);
  if (active) particles.update(dt, speed);
  frameCamera(dt);
  jerry.update();
  renderer.render(scene,camera);
}
animate();
