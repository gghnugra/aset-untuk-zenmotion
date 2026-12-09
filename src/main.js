import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { createTreeOfLife } from './tree/treeBuilder.js';
import { createAtmosphere, MOOD_PRESETS } from './environment/atmosphere.js';

const container = document.getElementById('canvas-container');
const loadingOverlay = document.getElementById('loading-overlay');

// Scene & Fog
const scene = new THREE.Scene();
const initialMood = MOOD_PRESETS.golden;
scene.fog = new THREE.FogExp2(initialMood.fogColor, initialMood.fogDensity);

// Camera
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.2, 400);
camera.position.set(0, 7.4, 48);

// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

// OrbitControls
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 5.4, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 8;
controls.maxDistance = 85;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.38;

// Lighting
const hemiLight = new THREE.HemisphereLight(
  initialMood.hemiSky,
  initialMood.hemiGround,
  initialMood.hemiIntensity
);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(initialMood.sunColor, initialMood.sunIntensity);
sunLight.position.copy(initialMood.sunDir).multiplyScalar(42);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 110;
const d = 24;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Subtle warm rim/fill light from opposite side so bark & under-canopy details shine
const fillLight = new THREE.DirectionalLight(0x88b88a, 0.55);
fillLight.position.set(-22, 10, 24);
scene.add(fillLight);

// Post-processing (Anime Glow / Bloom)
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.35, // strength
  0.65, // radius
  0.76  // threshold
);
composer.addPass(bloomPass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

// Build Tree of Life & Atmosphere
const atmosphere = createAtmosphere(scene);
const tree = createTreeOfLife();
scene.add(tree.group);

// Camera transition state
const CAM_PRESETS = {
  reference: { pos: new THREE.Vector3(0, 7.4, 48), target: new THREE.Vector3(0, 5.4, 0) },
  under: { pos: new THREE.Vector3(4.5, 1.35, 11.5), target: new THREE.Vector3(0, 6.5, -2) },
  roots: { pos: new THREE.Vector3(6.2, 2.1, 8.8), target: new THREE.Vector3(0, 2.0, 0) },
};

let camTransition = null;
function goToCameraPreset(key) {
  const preset = CAM_PRESETS[key];
  if (!preset) return;
  camTransition = {
    startPos: camera.position.clone(),
    endPos: preset.pos.clone(),
    startTarget: controls.target.clone(),
    endTarget: preset.target.clone(),
    progress: 0,
  };
}

// UI Bindings
const moodButtons = document.querySelectorAll('#mood-buttons button');
moodButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    moodButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const preset = MOOD_PRESETS[btn.dataset.mood];
    if (!preset) return;

    atmosphere.applyMood(preset);
    scene.fog.color.copy(preset.fogColor);
    scene.fog.density = preset.fogDensity;

    hemiLight.color.copy(preset.hemiSky);
    hemiLight.groundColor.copy(preset.hemiGround);
    hemiLight.intensity = preset.hemiIntensity;

    sunLight.color.copy(preset.sunColor);
    sunLight.intensity = preset.sunIntensity;
    sunLight.position.copy(preset.sunDir).multiplyScalar(42);
  });
});

const camButtons = document.querySelectorAll('#cam-buttons button');
camButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    camButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    goToCameraPreset(btn.dataset.cam);
  });
});

let windStrength = 1.0;
const windSlider = document.getElementById('wind-slider');
const windVal = document.getElementById('wind-val');
windSlider.addEventListener('input', (e) => {
  windStrength = parseFloat(e.target.value);
  tree.windUniforms.uWindStrength.value = windStrength;
  windVal.textContent = `${windStrength.toFixed(1)}x`;
});

const bloomSlider = document.getElementById('bloom-slider');
const bloomVal = document.getElementById('bloom-val');
bloomSlider.addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  bloomPass.strength = v;
  bloomVal.textContent = v.toFixed(2);
});

const orbitToggle = document.getElementById('orbit-toggle');
orbitToggle.addEventListener('change', (e) => {
  controls.autoRotate = e.target.checked;
});

const hud = document.getElementById('hud');
const toggleHudBtn = document.getElementById('toggle-hud');
const showHudBtn = document.getElementById('show-hud-btn');
toggleHudBtn.addEventListener('click', () => {
  hud.classList.add('hidden');
  showHudBtn.classList.remove('hidden');
});
showHudBtn.addEventListener('click', () => {
  hud.classList.remove('hidden');
  showHudBtn.classList.add('hidden');
});

// Resize
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
});

// Animation Loop
const clock = new THREE.Clock();
let firstFrame = true;

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  tree.windUniforms.uTime.value = elapsed;
  atmosphere.update(elapsed, windStrength);

  if (camTransition) {
    camTransition.progress = Math.min(1, camTransition.progress + delta * 1.4);
    const t = 1 - Math.pow(1 - camTransition.progress, 3);
    camera.position.lerpVectors(camTransition.startPos, camTransition.endPos, t);
    controls.target.lerpVectors(camTransition.startTarget, camTransition.endTarget, t);
    if (camTransition.progress >= 1) camTransition = null;
  }

  controls.update();
  composer.render();

  if (firstFrame) {
    firstFrame = false;
    setTimeout(() => loadingOverlay.classList.add('fade-out'), 250);
  }
}

animate();
