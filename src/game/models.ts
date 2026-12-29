import * as THREE from 'three';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Object3D;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  pistolNode: THREE.Object3D;
  bladeHandNode: THREE.Object3D;
  bladeBackNode: THREE.Object3D;
  groundRing: THREE.Mesh;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  source: 'glb' | 'empty';
}

export interface StalkerRig {
  root: THREE.Group;
  body: THREE.Object3D;
  head: THREE.Object3D;
  jaw: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  tail: THREE.Object3D;
  groundRing: THREE.Mesh;
  telegraphMesh: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  source: 'glb' | 'empty';
}

function collectFlashableMaterials(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const set = new Set<THREE.MeshStandardMaterial>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        const isEmissive =
          mat.name.includes('Cyan') ||
          mat.name.includes('Amber') ||
          mat.name.includes('Bio') ||
          mat.name.includes('Crimson') ||
          (mat.emissive.getHex() !== 0x000000 && mat.emissiveIntensity > 0.2);
        if (!isEmissive) {
          set.add(mat);
        }
      }
    }
  });
  return Array.from(set);
}

/**
 * Binds the Blender-exported Cyberpunk 2077 Edgerunner player GLB (`cyber_runner.glb`)
 * to articulated animation pivots and dual-weapon visibility nodes (Laser Pistol vs.
 * Large Thermal Greatsword in-hand / slung on back).
 */
export function createPlayerRig(gltfModel?: THREE.Group | null): PlayerRig {
  const root = new THREE.Group();

  // Subtle tactical ground ring + forward directional chevron
  const groundRingMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const groundRing = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.67, 32), groundRingMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.04;
  root.add(groundRing);

  const facingTick = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 3), groundRingMat);
  facingTick.rotation.x = Math.PI / 2;
  facingTick.position.set(0, 0.05, 0.80);
  root.add(facingTick);

  if (gltfModel) {
    const body = gltfModel.getObjectByName('Body') ?? gltfModel;
    const torso = gltfModel.getObjectByName('Torso') ?? body;
    const head = gltfModel.getObjectByName('Head') ?? new THREE.Group();
    const leftLeg = gltfModel.getObjectByName('LeftLeg') ?? new THREE.Group();
    const rightLeg = gltfModel.getObjectByName('RightLeg') ?? new THREE.Group();
    const leftArm = gltfModel.getObjectByName('LeftArm') ?? new THREE.Group();
    const rightArm = gltfModel.getObjectByName('RightArm') ?? new THREE.Group();
    const pistolNode = gltfModel.getObjectByName('PistolNode') ?? new THREE.Group();
    const bladeHandNode = gltfModel.getObjectByName('BladeHandNode') ?? new THREE.Group();
    const bladeBackNode = gltfModel.getObjectByName('BladeBackNode') ?? new THREE.Group();

    // Default landing stance: Laser Pistol drawn, Large Blade slung on back
    pistolNode.visible = true;
    bladeHandNode.visible = false;
    bladeBackNode.visible = true;

    root.add(gltfModel);
    return {
      root,
      body,
      torso,
      head,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      pistolNode,
      bladeHandNode,
      bladeBackNode,
      groundRing,
      hitFlashMaterials: collectFlashableMaterials(gltfModel),
      source: 'glb',
    };
  }

  // Empty placeholder container until async GLB preload completes (zero primitive boxes)
  const empty = new THREE.Group();
  root.add(empty);
  return {
    root,
    body: empty,
    torso: empty,
    head: empty,
    leftLeg: new THREE.Group(),
    rightLeg: new THREE.Group(),
    leftArm: new THREE.Group(),
    rightArm: new THREE.Group(),
    pistolNode: new THREE.Group(),
    bladeHandNode: new THREE.Group(),
    bladeBackNode: new THREE.Group(),
    groundRing,
    hitFlashMaterials: [],
    source: 'empty',
  };
}

export function setPlayerWeaponVisual(rig: PlayerRig, weapon: 'pistol' | 'blade'): void {
  const showPistol = weapon === 'pistol';
  rig.pistolNode.visible = showPistol;
  rig.bladeHandNode.visible = !showPistol;
  rig.bladeBackNode.visible = showPistol;
}

/**
 * Binds the Blender-exported Exoplanet Forest Stalker GLB (`stalker.glb`) with
 * articulated predatory limbs, jaw, tail, PoE rarity ground ring, and attack telegraph cone.
 */
export function createStalkerRig(
  gltfModel?: THREE.Group | null,
  rarity: 'normal' | 'rare' = 'normal',
): StalkerRig {
  const root = new THREE.Group();
  const isRare = rarity === 'rare';
  const scale = isRare ? 1.28 : 1.0;

  // Ground hostile / PoE rare aura ring
  const ringColor = isRare ? 0xfcee0a : 0xff2e4c;
  const groundRingMat = new THREE.MeshBasicMaterial({
    color: ringColor,
    transparent: true,
    opacity: isRare ? 0.72 : 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const groundRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62 * scale, (isRare ? 0.78 : 0.71) * scale, 28),
    groundRingMat,
  );
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.04;
  root.add(groundRing);

  // Readable PoE melee strike telegraph cone
  const telegraphMat = new THREE.MeshBasicMaterial({
    color: isRare ? 0xffaa1d : 0xff2e4c,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const telegraphGeo = new THREE.CircleGeometry(2.65 * scale, 24, -Math.PI / 3, (Math.PI * 2) / 3);
  const telegraphMesh = new THREE.Mesh(telegraphGeo, telegraphMat);
  telegraphMesh.rotation.x = -Math.PI / 2;
  telegraphMesh.rotation.z = -Math.PI / 2;
  telegraphMesh.position.y = 0.08;
  telegraphMesh.visible = false;
  root.add(telegraphMesh);

  if (gltfModel) {
    gltfModel.scale.setScalar(scale);

    // Give Rare Alpha Stalkers a distinct golden-amber bioluminescent tint on their spines/claws
    if (isRare) {
      gltfModel.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial && mat.name.includes('BioTeal')) {
            mat.color.setHex(0xffb01f);
            mat.emissive.setHex(0xff8c00);
            mat.emissiveIntensity = 2.8;
          }
        }
      });
    }

    const body = gltfModel.getObjectByName('Body') ?? gltfModel;
    const head = gltfModel.getObjectByName('Head') ?? new THREE.Group();
    const jaw = gltfModel.getObjectByName('Jaw') ?? new THREE.Group();
    const leftLeg = gltfModel.getObjectByName('LeftLeg') ?? new THREE.Group();
    const rightLeg = gltfModel.getObjectByName('RightLeg') ?? new THREE.Group();
    const leftArm = gltfModel.getObjectByName('LeftArm') ?? new THREE.Group();
    const rightArm = gltfModel.getObjectByName('RightArm') ?? new THREE.Group();
    const tail = gltfModel.getObjectByName('Tail') ?? new THREE.Group();

    root.add(gltfModel);
    return {
      root,
      body,
      head,
      jaw,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      tail,
      groundRing,
      telegraphMesh,
      telegraphMat,
      hitFlashMaterials: collectFlashableMaterials(gltfModel),
      source: 'glb',
    };
  }

  const empty = new THREE.Group();
  root.add(empty);
  return {
    root,
    body: empty,
    head: new THREE.Group(),
    jaw: new THREE.Group(),
    leftLeg: new THREE.Group(),
    rightLeg: new THREE.Group(),
    leftArm: new THREE.Group(),
    rightArm: new THREE.Group(),
    tail: new THREE.Group(),
    groundRing,
    telegraphMesh,
    telegraphMat,
    hitFlashMaterials: [],
    source: 'empty',
  };
}
