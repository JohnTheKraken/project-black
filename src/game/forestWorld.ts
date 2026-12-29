import * as THREE from 'three';
import type { AssetLoader } from './assetLoader';
import {
  DROP_POD_POS,
  WORLD_HALF_SIZE,
  type ObstacleCircle,
} from './entities';
import {
  createForestGroundMaps,
  createImpactCraterTexture,
  createTrailPatchTexture,
} from './materials';

export interface MonsterPackSpawn {
  centerX: number;
  centerZ: number;
  normalCount: number;
  hasAlpha: boolean;
  alphaModifier?: string;
}

export interface ForestWorld {
  group: THREE.Group;
  obstacles: ObstacleCircle[];
  packs: MonsterPackSpawn[];
  populateBlenderProps: (assets: AssetLoader) => void;
  update: (time: number, dt: number) => void;
}

interface TreePlacement {
  x: number;
  z: number;
  scale: number;
  rotY: number;
  collider: boolean;
}

interface RockPlacement {
  x: number;
  z: number;
  scale: number;
  rotY: number;
}

interface BeaconPlacement {
  x: number;
  z: number;
  rotY: number;
}

const INTERIOR_TREES: TreePlacement[] = [
  // Clearing frame near Drop Pod (keeps south camera sightline wide open!)
  { x: -9.5, z: 15.5, scale: 1.05, rotY: 0.4, collider: true },
  { x: 9.8, z: 14.8, scale: 1.12, rotY: 2.1, collider: true },
  { x: -14.0, z: 8.5, scale: 1.2, rotY: 1.1, collider: true },
  { x: 13.5, z: 7.2, scale: 1.15, rotY: 3.4, collider: true },
  // Mid-forest groves creating PoE-style lanes
  { x: -15.5, z: -2.0, scale: 1.22, rotY: 0.8, collider: true },
  { x: -1.5, z: 4.5, scale: 0.92, rotY: 2.5, collider: true },
  { x: 4.5, z: -1.2, scale: 1.08, rotY: 4.2, collider: true },
  { x: 16.5, z: -3.5, scale: 1.18, rotY: 1.6, collider: true },
  // Northern ridge framing around the Alpha pack
  { x: -13.2, z: -14.0, scale: 1.25, rotY: 5.1, collider: true },
  { x: 11.8, z: -13.5, scale: 1.2, rotY: 0.3, collider: true },
  { x: -7.8, z: -20.5, scale: 1.3, rotY: 2.8, collider: true },
  { x: 7.4, z: -21.0, scale: 1.28, rotY: 3.9, collider: true },
];

const ROCK_CLUSTERS: RockPlacement[] = [
  { x: -6.2, z: 11.2, scale: 0.95, rotY: 0.7 },
  { x: 6.8, z: 9.5, scale: 1.08, rotY: 2.4 },
  { x: -11.5, z: 2.5, scale: 1.22, rotY: 1.2 },
  { x: 1.8, z: -5.8, scale: 1.05, rotY: 3.8 },
  { x: 13.2, z: -8.8, scale: 1.18, rotY: 0.5 },
  { x: -9.5, z: -9.5, scale: 1.15, rotY: 4.6 },
  { x: 5.2, z: -17.5, scale: 1.1, rotY: 1.9 },
];

const FRONTIER_BEACONS: BeaconPlacement[] = [
  { x: 4.8, z: 14.2, rotY: -0.5 },
  { x: -4.2, z: 2.5, rotY: 0.6 },
  { x: 7.6, z: -6.5, rotY: -0.9 },
  { x: -2.4, z: -13.8, rotY: 0.25 },
];

/**
 * Area 1: VERDANT DROPZONE — A dark bioluminescent exoplanet forest where the
 * player lands in an orbital Drop Pod and pushes north along corporate survey
 * beacons through prowling packs of bio-cybernetic Forest Stalkers.
 */
export function createForestWorld(): ForestWorld {
  const group = new THREE.Group();
  const propContainer = new THREE.Group();
  group.add(propContainer);

  const obstacles: ObstacleCircle[] = [];

  // Register deterministic gameplay colliders immediately (independent of GLB load timing)
  obstacles.push({ x: DROP_POD_POS.x, z: DROP_POD_POS.z, radius: 2.35, kind: 'pod' });
  for (const r of ROCK_CLUSTERS) {
    obstacles.push({ x: r.x, z: r.z, radius: 1.38 * r.scale, kind: 'rock' });
  }
  for (const t of INTERIOR_TREES) {
    if (t.collider) {
      obstacles.push({ x: t.x, z: t.z, radius: 0.85 * t.scale, kind: 'tree' });
    }
  }
  for (const b of FRONTIER_BEACONS) {
    obstacles.push({ x: b.x, z: b.z, radius: 0.72, kind: 'beacon' });
  }

  // 1. Stylized Exoplanet Forest Floor (Albedo + Bump + Wet-Moss Roughness)
  const groundMaps = createForestGroundMaps();
  const groundMat = new THREE.MeshStandardMaterial({
    color: groundMaps ? 0xffffff : 0x101818,
    map: groundMaps?.map ?? undefined,
    bumpMap: groundMaps?.bumpMap ?? undefined,
    bumpScale: 0.08,
    roughnessMap: groundMaps?.roughnessMap ?? undefined,
    roughness: 0.9,
    metalness: 0.08,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // 2. Winding Dirt/Basalt Forest Trail guiding player north from the Drop Pod
  const trailTex = createTrailPatchTexture();
  const trailMat = new THREE.MeshBasicMaterial({
    map: trailTex ?? undefined,
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const trailWaypoints: Array<[number, number, number]> = [
    [0.0, 13.5, 4.6],
    [-1.2, 9.2, 4.2],
    [-3.4, 4.6, 4.4],
    [-2.5, 0.0, 4.6],
    [2.4, -3.5, 4.4],
    [6.5, -5.2, 4.0],
    [-1.8, -8.0, 4.4],
    [-1.0, -13.5, 5.2],
  ];
  for (const [tx, tz, size] of trailWaypoints) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.4, size * 1.4), trailMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(tx, 0.015, tz);
    group.add(patch);
  }

  // 3. Charred Thruster Scorch Crater & Power-Dock Ring under the Drop Pod
  const craterTex = createImpactCraterTexture();
  const craterMat = new THREE.MeshBasicMaterial({
    map: craterTex ?? undefined,
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const crater = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 9.2), craterMat);
  crater.rotation.x = -Math.PI / 2;
  crater.position.set(DROP_POD_POS.x, 0.025, DROP_POD_POS.z);
  group.add(crater);

  // Local atmospheric lighting at the Drop Pod & Frontier Beacons
  const podAmberLight = new THREE.PointLight(0xff7722, 4.5, 13, 1.7);
  podAmberLight.position.set(DROP_POD_POS.x, 1.6, DROP_POD_POS.z - 1.5);
  group.add(podAmberLight);

  const podCyanBeacon = new THREE.PointLight(0x00e5ff, 3.8, 15, 1.6);
  podCyanBeacon.position.set(DROP_POD_POS.x + 0.4, 4.4, DROP_POD_POS.z);
  group.add(podCyanBeacon);

  const beaconLights: THREE.PointLight[] = [];
  for (const b of FRONTIER_BEACONS) {
    const l = new THREE.PointLight(0x00e5ff, 2.8, 12, 1.8);
    l.position.set(b.x, 2.7, b.z);
    group.add(l);
    beaconLights.push(l);
  }

  // 4. Floating Bioluminescent Forest Spores / Fireflies (ambient depth)
  const sporeCount = 70;
  const sporePositions = new Float32Array(sporeCount * 3);
  const sporeBaseY = new Float32Array(sporeCount);
  for (let i = 0; i < sporeCount; i++) {
    const angle = (i / sporeCount) * Math.PI * 2 + (i % 7) * 0.4;
    const radius = 5 + ((i * 19) % 24);
    sporePositions[i * 3] = Math.cos(angle) * radius;
    sporeBaseY[i] = 0.6 + ((i * 13) % 30) * 0.1;
    sporePositions[i * 3 + 1] = sporeBaseY[i];
    sporePositions[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePositions, 3));
  const sporeMat = new THREE.PointsMaterial({
    color: 0x38f8c4,
    size: 0.18,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const spores = new THREE.Points(sporeGeo, sporeMat);
  group.add(spores);

  // 5. Populate 100% Blender-exported GLB Environment Props once preloaded
  let populated = false;
  const populateBlenderProps = (assets: AssetLoader): void => {
    if (populated) return;
    populated = true;

    // Orbital Drop Pod at South Landing Clearing (ramp facing North toward forest trail!)
    const pod = assets.instantiate('drop_pod', false);
    if (pod) {
      pod.position.set(DROP_POD_POS.x, 0, DROP_POD_POS.z);
      // Drop pod ramp faces +Z in Three.js by default; rotate PI so ramp opens North (-Z) toward forest!
      pod.rotation.y = Math.PI;
      propContainer.add(pod);
    }

    // Interior Cyber Pines
    for (const t of INTERIOR_TREES) {
      const tree = assets.instantiate('cyber_pine', false);
      if (!tree) continue;
      tree.position.set(t.x, 0, t.z);
      tree.scale.setScalar(t.scale);
      tree.rotation.y = t.rotY;
      propContainer.add(tree);
    }

    // Dense Perimeter Forest Ring (framing the North, West, and East edges; sparser on South so camera never blocks)
    const rim = WORLD_HALF_SIZE + 1.8;
    for (let i = 0; i < 38; i++) {
      const angle = (i / 38) * Math.PI * 2;
      const px = Math.cos(angle) * (rim + (i % 3) * 1.6);
      const pz = Math.sin(angle) * (rim + ((i + 1) % 3) * 1.6);
      // Keep southern camera sightline corridor open
      if (pz > WORLD_HALF_SIZE - 2 && Math.abs(px) < 11) continue;

      const tree = assets.instantiate('cyber_pine', false);
      if (!tree) continue;
      tree.position.set(px, 0, pz);
      tree.scale.setScalar(1.15 + (i % 4) * 0.14);
      tree.rotation.y = i * 1.1;
      propContainer.add(tree);
    }

    // Mossy Basalt Rock Clusters
    for (const r of ROCK_CLUSTERS) {
      const rock = assets.instantiate('moss_rock', false);
      if (!rock) continue;
      rock.position.set(r.x, 0, r.z);
      rock.scale.setScalar(r.scale);
      rock.rotation.y = r.rotY;
      propContainer.add(rock);
    }

    // Corporate Frontier Survey Beacons
    for (const b of FRONTIER_BEACONS) {
      const beacon = assets.instantiate('frontier_beacon', false);
      if (!beacon) continue;
      beacon.position.set(b.x, 0, b.z);
      beacon.rotation.y = b.rotY;
      propContainer.add(beacon);
    }
  };

  // Path of Exile style Monster Packs distributed across the forest clearing
  const packs: MonsterPackSpawn[] = [
    { centerX: -5.8, centerZ: 1.2, normalCount: 3, hasAlpha: false },
    { centerX: 8.8, centerZ: -4.2, normalCount: 3, hasAlpha: false },
    {
      centerX: -1.2,
      centerZ: -15.4,
      normalCount: 3,
      hasAlpha: true,
      alphaModifier: 'BIO-OVERCLOCKED // PACK LEADER',
    },
  ];

  const update = (time: number, _dt: number): void => {
    podCyanBeacon.intensity = 3.2 + Math.sin(time * 2.8) * 1.1;
    podAmberLight.intensity = 4.2 + Math.sin(time * 5.2) * 0.45;

    for (let i = 0; i < beaconLights.length; i++) {
      beaconLights[i].intensity = 2.4 + Math.sin(time * 2.2 + i * 1.4) * 0.55;
    }

    // Gentle drift of bioluminescent forest spores
    const posAttr = sporeGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sporeCount; i++) {
      posAttr.setY(i, sporeBaseY[i] + Math.sin(time * 0.9 + i) * 0.35);
    }
    posAttr.needsUpdate = true;
  };

  return {
    group,
    obstacles,
    packs,
    populateBlenderProps,
    update,
  };
}
