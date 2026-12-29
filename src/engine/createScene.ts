import * as THREE from 'three';

export interface SceneBootstrap {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  beacon: THREE.Mesh;
}

/**
 * Builds the baseline Three.js scene graph used to verify rendering and
 * environment setup before gameplay systems are added.
 */
export function createBootstrapScene(aspect: number): SceneBootstrap {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x06090f);

  const camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 200);
  camera.position.set(0, 7, 10);
  camera.lookAt(0, 0, 0);

  const ambientLight = new THREE.AmbientLight(0x6b8cff, 0.5);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0x88d8ff, 1.4);
  keyLight.position.set(6, 12, 8);
  scene.add(keyLight);

  const grid = new THREE.GridHelper(20, 20, 0x26d0ce, 0x162238);
  scene.add(grid);

  const beaconGeometry = new THREE.OctahedronGeometry(0.9, 0);
  const beaconMaterial = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0c4a6e,
    roughness: 0.25,
    metalness: 0.75,
  });
  const beacon = new THREE.Mesh(beaconGeometry, beaconMaterial);
  beacon.position.y = 1.2;
  scene.add(beacon);

  return { scene, camera, beacon };
}
