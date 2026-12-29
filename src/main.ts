import * as THREE from 'three';
import { createBootstrapScene } from './engine/createScene';
import './style.css';

const container = document.getElementById('app');
if (!container) {
  throw new Error('Missing #app mount container');
}

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

const { scene, camera, beacon } = createBootstrapScene(
  window.innerWidth / window.innerHeight,
);

const clock = new THREE.Clock();

function onResize(): void {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', onResize);

function animate(): void {
  const delta = clock.getDelta();
  beacon.rotation.y += delta * 0.9;
  beacon.rotation.x += delta * 0.35;
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

animate();
