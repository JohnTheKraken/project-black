import * as THREE from 'three';
import { ARENA_HALF_SIZE, ENEMY_SPAWN_CENTER, PLAYER_SPAWN } from './entities';
import {
  createArenaFloorTexture,
  createPadDecalTexture,
  createWallPanelTexture,
} from './materials';

export interface TestingArena {
  group: THREE.Group;
  floorMesh: THREE.Mesh;
  playerRing: THREE.Mesh;
  enemyRing: THREE.Mesh;
  pulseMaterials: THREE.MeshStandardMaterial[];
  update: (time: number) => void;
}

/**
 * Builds the single open cyberpunk testing room: a stylized high-contrast
 * Shadowrun / Night City combat proving ground with clean architectural
 * framing, unobstructed isometric sightlines, a dedicated Player Spawn Pad,
 * a Hostile Simulation Pad, and tactical range calibration arcs.
 */
export function createTestingArena(): TestingArena {
  const group = new THREE.Group();
  const pulseMaterials: THREE.MeshStandardMaterial[] = [];
  const fullSize = ARENA_HALF_SIZE * 2;

  // 1. Stylized Industrial Carbon-Slate Floor
  const floorTex = createArenaFloorTexture();
  const floorMat = new THREE.MeshStandardMaterial({
    color: floorTex ? 0xffffff : 0x131a24,
    map: floorTex ?? undefined,
    roughness: 0.62,
    metalness: 0.28,
  });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(fullSize + 1.2, fullSize + 1.2), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  floorMesh.name = 'arena-floor';
  group.add(floorMesh);

  // Subtle exterior dark void skirt so edges never show raw sky
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x070a0f,
    roughness: 0.95,
    metalness: 0.05,
  });
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), skirtMat);
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = -0.06;
  group.add(skirt);

  // 2. Tactical Range Calibration Arcs (5m, 10m, 14m from room center)
  const rangeMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.14,
  });
  for (const radius of [5, 10, 14]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.04, radius + 0.04, 72), rangeMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.015;
    group.add(ring);
  }

  // Centerline tactical axis stripes
  const axisMat = new THREE.MeshBasicMaterial({
    color: 0xfcee0a,
    transparent: true,
    opacity: 0.12,
  });
  const axisNS = new THREE.Mesh(new THREE.PlaneGeometry(0.08, fullSize - 4), axisMat);
  axisNS.rotation.x = -Math.PI / 2;
  axisNS.position.y = 0.014;
  group.add(axisNS);

  const axisEW = new THREE.Mesh(new THREE.PlaneGeometry(fullSize - 4, 0.08), axisMat);
  axisEW.rotation.x = -Math.PI / 2;
  axisEW.position.y = 0.014;
  group.add(axisEW);

  // 3. Brutalist Cyber Perimeter Walls
  // North, West, East walls are full height for atmospheric framing;
  // South wall is a sleek low retaining barrier so the isometric camera never clips.
  const wallTex = createWallPanelTexture();
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallTex ? 0xffffff : 0x161e2b,
    map: wallTex ?? undefined,
    roughness: 0.54,
    metalness: 0.42,
  });
  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0d121a,
    roughness: 0.45,
    metalness: 0.65,
  });
  const cyanStripMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00e5ff,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.2,
  });
  const amberStripMat = new THREE.MeshStandardMaterial({
    color: 0xfcee0a,
    emissive: 0xfcee0a,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.2,
  });
  pulseMaterials.push(cyanStripMat, amberStripMat);

  const wallThick = 1.2;
  const wallHeight = 5.2;
  const wallSpan = fullSize + wallThick * 2;
  const offset = ARENA_HALF_SIZE + wallThick / 2;

  // North wall
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(wallSpan, wallHeight, wallThick), wallMat);
  northWall.position.set(0, wallHeight / 2, -offset);
  northWall.castShadow = true;
  northWall.receiveShadow = true;
  group.add(northWall);

  // West & East walls
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, wallSpan), wallMat);
  westWall.position.set(-offset, wallHeight / 2, 0);
  westWall.castShadow = true;
  westWall.receiveShadow = true;
  group.add(westWall);

  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, wallSpan), wallMat);
  eastWall.position.set(offset, wallHeight / 2, 0);
  eastWall.castShadow = true;
  eastWall.receiveShadow = true;
  group.add(eastWall);

  // South low retaining curb (clean sightline)
  const southCurb = new THREE.Mesh(new THREE.BoxGeometry(wallSpan, 0.72, wallThick), trimDarkMat);
  southCurb.position.set(0, 0.36, offset);
  southCurb.receiveShadow = true;
  group.add(southCurb);

  // Recessed glowing architectural accent strips along walls
  const northLightStrip = new THREE.Mesh(new THREE.BoxGeometry(fullSize - 2, 0.14, 0.1), cyanStripMat);
  northLightStrip.position.set(0, 3.65, -ARENA_HALF_SIZE + 0.04);
  group.add(northLightStrip);

  const northLowerStrip = new THREE.Mesh(new THREE.BoxGeometry(fullSize - 4, 0.08, 0.08), amberStripMat);
  northLowerStrip.position.set(0, 0.42, -ARENA_HALF_SIZE + 0.04);
  group.add(northLowerStrip);

  for (const side of [-1, 1]) {
    const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, fullSize - 2), cyanStripMat);
    sideStrip.position.set(side * (ARENA_HALF_SIZE - 0.04), 3.65, 0);
    group.add(sideStrip);

    // Architectural steel buttress columns along West & East walls
    for (const z of [-12, -4, 4, 12]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, wallHeight + 0.5, 1.3), trimDarkMat);
      pillar.position.set(side * (ARENA_HALF_SIZE + 0.15), (wallHeight + 0.5) / 2, z);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);

      const vStrip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.9, 0.16), cyanStripMat);
      vStrip.position.set(side * (ARENA_HALF_SIZE - 0.32), 2.3, z);
      group.add(vStrip);
    }
  }

  // North wall structural pillars with subtle amber vertical accents
  for (const x of [-12, -4, 4, 12]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, wallHeight + 0.6, 0.9), trimDarkMat);
    pillar.position.set(x, (wallHeight + 0.6) / 2, -ARENA_HALF_SIZE - 0.15);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    const vStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 0.1), amberStripMat);
    vStrip.position.set(x, 2.35, -ARENA_HALF_SIZE + 0.32);
    group.add(vStrip);
  }

  // Corner monoliths for crisp room silhouette
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const h = sz < 0 ? wallHeight + 1.2 : 1.5;
      const corner = new THREE.Mesh(new THREE.BoxGeometry(2.0, h, 2.0), trimDarkMat);
      corner.position.set(sx * (ARENA_HALF_SIZE + 0.45), h / 2, sz * (ARENA_HALF_SIZE + 0.45));
      corner.castShadow = true;
      corner.receiveShadow = true;
      group.add(corner);
    }
  }

  // 4. Dedicated PLAYER SPAWN PAD (Cyan holographic projection platform)
  const playerPad = buildSpawnPad(PLAYER_SPAWN.x, PLAYER_SPAWN.z, 0x00e5ff, '#00e5ff', 'SPAWN // 01');
  group.add(playerPad.group);

  // 5. Dedicated HOSTILE SIMULATION PAD (Crimson/Amber target zone)
  const enemyPad = buildSpawnPad(
    ENEMY_SPAWN_CENTER.x,
    ENEMY_SPAWN_CENTER.z,
    0xff2e4c,
    '#ff2e4c',
    'HOSTILE // SIM',
  );
  group.add(enemyPad.group);

  // Subtle floor point lights above each pad to ground characters visually
  const playerPadLight = new THREE.PointLight(0x00e5ff, 3.2, 11, 1.8);
  playerPadLight.position.set(PLAYER_SPAWN.x, 1.8, PLAYER_SPAWN.z);
  group.add(playerPadLight);

  const enemyPadLight = new THREE.PointLight(0xff2e4c, 2.8, 12, 1.8);
  enemyPadLight.position.set(ENEMY_SPAWN_CENTER.x, 1.8, ENEMY_SPAWN_CENTER.z);
  group.add(enemyPadLight);

  const update = (time: number): void => {
    playerPad.holoRing.rotation.z = time * 0.42;
    enemyPad.holoRing.rotation.z = -time * 0.34;

    const pulse = 1.15 + Math.sin(time * 2.1) * 0.22;
    cyanStripMat.emissiveIntensity = 1.35 * pulse;
    amberStripMat.emissiveIntensity = 1.1 * pulse;
  };

  return {
    group,
    floorMesh,
    playerRing: playerPad.holoRing,
    enemyRing: enemyPad.holoRing,
    pulseMaterials,
    update,
  };
}

function buildSpawnPad(
  x: number,
  z: number,
  colorHex: number,
  cssHex: string,
  label: string,
): { group: THREE.Group; holoRing: THREE.Mesh } {
  const padGroup = new THREE.Group();
  padGroup.position.set(x, 0, z);

  // Low beveled octagonal steel plinth
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x161f2c,
    roughness: 0.42,
    metalness: 0.68,
  });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.65, 0.14, 8), plinthMat);
  plinth.position.y = 0.07;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  padGroup.add(plinth);

  // Emissive bevel rim around plinth
  const rimMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.2,
  });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.32, 0.045, 8, 8), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.rotation.z = Math.PI / 8;
  rim.position.y = 0.145;
  padGroup.add(rim);

  // Crisp holographic decal plane
  const decalTex = createPadDecalTexture(cssHex, label);
  const decalMat = new THREE.MeshBasicMaterial({
    map: decalTex ?? undefined,
    color: decalTex ? 0xffffff : colorHex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), decalMat);
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.155;
  padGroup.add(decal);

  // Rotating elevated projection ring
  const holoRingMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const holoRing = new THREE.Mesh(new THREE.RingGeometry(2.02, 2.12, 32), holoRingMat);
  holoRing.rotation.x = -Math.PI / 2;
  holoRing.position.y = 0.22;
  padGroup.add(holoRing);

  // 4 corner micro-emitter pylons
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x0d121a,
    roughness: 0.35,
    metalness: 0.78,
  });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const px = Math.cos(angle) * 2.55;
    const pz = Math.sin(angle) * 2.55;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.24), pylonMat);
    pylon.position.set(px, 0.21, pz);
    pylon.rotation.y = -angle;
    pylon.castShadow = true;
    padGroup.add(pylon);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), rimMat);
    tip.position.set(px, 0.44, pz);
    tip.rotation.y = -angle;
    padGroup.add(tip);
  }

  return { group: padGroup, holoRing };
}
