import * as THREE from 'three';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  bladeMesh: THREE.Mesh;
  groundRing: THREE.Mesh;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
}

export interface SkeletonRig {
  root: THREE.Group;
  body: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  groundRing: THREE.Mesh;
  telegraphMesh: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  source: 'glb' | 'fallback';
}

/**
 * Stylized Cyber-Runner Player Rig: clean silhouette, matte carbon coat,
 * luminous cyan visor & spine conduit, articulated limbs, and glowing
 * Mono-Edge Katana + forearm Arc Rail emitter.
 */
export function createPlayerRig(): PlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x2b394d,
    roughness: 0.38,
    metalness: 0.56,
  });
  const coatMat = new THREE.MeshStandardMaterial({
    color: 0x1a2332,
    roughness: 0.6,
    metalness: 0.25,
  });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00e5ff,
    emissiveIntensity: 2.0,
    roughness: 0.15,
    metalness: 0.2,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfcee0a,
    emissive: 0xfcee0a,
    emissiveIntensity: 0.9,
    roughness: 0.28,
    metalness: 0.55,
  });

  // Legs
  const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.26);
  const leftLeg = new THREE.Mesh(legGeo, armorMat);
  leftLeg.position.set(-0.18, 0.36, 0);
  leftLeg.castShadow = true;
  body.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, armorMat);
  rightLeg.position.set(0.18, 0.36, 0);
  rightLeg.castShadow = true;
  body.add(rightLeg);

  // Lower trench coat tail flare
  const coatLower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 0.48, 6), coatMat);
  coatLower.position.set(0, 0.72, -0.04);
  coatLower.castShadow = true;
  body.add(coatLower);

  // Armored torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.38), armorMat);
  torso.position.set(0, 1.18, 0);
  torso.castShadow = true;
  body.add(torso);

  // Cybernetic collar + spine core strip
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.4), coatMat);
  collar.position.set(0, 1.54, -0.04);
  body.add(collar);

  const spineCore = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.08), cyanGlowMat);
  spineCore.position.set(0, 1.2, -0.2);
  body.add(spineCore);

  // Shoulder pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.26, 0.18, 0.34);
  const leftPauldron = new THREE.Mesh(pauldronGeo, armorMat);
  leftPauldron.position.set(-0.42, 1.44, 0);
  leftPauldron.rotation.z = 0.22;
  leftPauldron.castShadow = true;
  body.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, armorMat);
  rightPauldron.position.set(0.42, 1.44, 0);
  rightPauldron.rotation.z = -0.22;
  rightPauldron.castShadow = true;
  body.add(rightPauldron);

  // Stylized cyber helmet + glowing visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.38), armorMat);
  head.position.set(0, 1.76, 0.02);
  head.castShadow = true;
  body.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.08), cyanGlowMat);
  visor.position.set(0, 1.78, 0.2);
  body.add(visor);

  // Left arm + Arc Rail emitter
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.44, 1.38, 0);
  const leftArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.2), coatMat);
  leftArmMesh.position.set(0, -0.26, 0.04);
  leftArmMesh.castShadow = true;
  leftArm.add(leftArmMesh);

  const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.34), goldTrimMat);
  emitter.position.set(0, -0.46, 0.18);
  leftArm.add(emitter);
  body.add(leftArm);

  // Right arm + Mono-Edge Katana
  const rightArm = new THREE.Group();
  rightArm.position.set(0.44, 1.38, 0);
  const rightArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.2), coatMat);
  rightArmMesh.position.set(0, -0.26, 0.04);
  rightArmMesh.castShadow = true;
  rightArm.add(rightArmMesh);

  const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.32), armorMat);
  hilt.position.set(0, -0.5, 0.22);
  rightArm.add(hilt);

  const bladeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 1.38), cyanGlowMat);
  bladeMesh.position.set(0, -0.48, 1.02);
  bladeMesh.castShadow = true;
  rightArm.add(bladeMesh);
  body.add(rightArm);

  // Crisp tactical ground ring + forward chevron
  const groundRingMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const groundRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 32), groundRingMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.04;
  root.add(groundRing);

  const facingTick = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 3), groundRingMat);
  facingTick.rotation.x = Math.PI / 2;
  facingTick.position.set(0, 0.05, 0.86);
  root.add(facingTick);

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    bladeMesh,
    groundRing,
    hitFlashMaterials: [armorMat, coatMat],
  };
}

function attachSkeletonOverlays(root: THREE.Group): {
  groundRing: THREE.Mesh;
  telegraphMesh: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
} {
  // Hostile ground selection ring
  const groundRingMat = new THREE.MeshBasicMaterial({
    color: 0xff2e4c,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const groundRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.66, 28), groundRingMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.035;
  root.add(groundRing);

  // Readable ARPG Attack Telegraph Cone (only visible during windup)
  const telegraphMat = new THREE.MeshBasicMaterial({
    color: 0xff2e4c,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const telegraphGeo = new THREE.CircleGeometry(2.55, 24, -Math.PI / 3, (Math.PI * 2) / 3);
  const telegraphMesh = new THREE.Mesh(telegraphGeo, telegraphMat);
  telegraphMesh.rotation.x = -Math.PI / 2;
  telegraphMesh.rotation.z = -Math.PI / 2;
  telegraphMesh.position.y = 0.19;
  telegraphMesh.visible = false;
  root.add(telegraphMesh);

  return { groundRing, telegraphMesh, telegraphMat };
}

/**
 * Default Cyber-Skeleton ("CHROME SKELETON") Rig.
 * When `gltfModel` (exported from Blender via tools/blender/build_chrome_skeleton.py)
 * is provided, binds directly to its articulated pivot hierarchy (Body, LeftArm,
 * RightArm, LeftLeg, RightLeg). Falls back to procedural geometry if not yet loaded.
 */
export function createSkeletonRig(gltfModel?: THREE.Group | null): SkeletonRig {
  const root = new THREE.Group();

  if (gltfModel) {
    const body = gltfModel.getObjectByName('Body') ?? gltfModel;
    const leftLeg = gltfModel.getObjectByName('LeftLeg') ?? new THREE.Group();
    const rightLeg = gltfModel.getObjectByName('RightLeg') ?? new THREE.Group();
    const leftArm = gltfModel.getObjectByName('LeftArm') ?? new THREE.Group();
    const rightArm = gltfModel.getObjectByName('RightArm') ?? new THREE.Group();

    const hitFlashSet = new Set<THREE.MeshStandardMaterial>();
    gltfModel.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          // Only flash structural bone/chassis/chrome materials so glowing crimson eyes/edge stay vivid
          const isEmissiveAccent =
            mat.name.includes('Crimson') ||
            mat.name.includes('Amber') ||
            (mat.emissive.getHex() !== 0x000000 && mat.emissiveIntensity > 0.2);
          if (!isEmissiveAccent) {
            hitFlashSet.add(mat);
          }
        }
      }
    });

    root.add(gltfModel);
    const { groundRing, telegraphMesh, telegraphMat } = attachSkeletonOverlays(root);
    return {
      root,
      body,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      groundRing,
      telegraphMesh,
      telegraphMat,
      hitFlashMaterials: Array.from(hitFlashSet),
      source: 'glb',
    };
  }

  const body = new THREE.Group();
  root.add(body);

  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee9,
    roughness: 0.45,
    metalness: 0.22,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x1e2633,
    roughness: 0.4,
    metalness: 0.72,
  });
  const crimsonGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff2e4c,
    emissive: 0xff2e4c,
    emissiveIntensity: 2.1,
    roughness: 0.18,
    metalness: 0.2,
  });

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), boneMat);
  pelvis.position.set(0, 0.82, 0);
  pelvis.castShadow = true;
  body.add(pelvis);

  // Segmented Spine
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.68, 6), jointMat);
  spine.position.set(0, 1.2, -0.02);
  spine.castShadow = true;
  body.add(spine);

  // Glowing crimson reactor core inside ribcage
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), crimsonGlowMat);
  core.position.set(0, 1.24, 0.03);
  body.add(core);

  // Layered geometric ribcage
  for (let i = 0; i < 3; i++) {
    const width = 0.46 - i * 0.05;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, 0.28), boneMat);
    rib.position.set(0, 1.38 - i * 0.14, 0.01);
    rib.castShadow = true;
    body.add(rib);
  }

  // Clavicle / shoulder bar
  const clavicle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.16), boneMat);
  clavicle.position.set(0, 1.5, 0);
  clavicle.castShadow = true;
  body.add(clavicle);

  // Stylized Skull
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.34), boneMat);
  cranium.position.set(0, 1.78, 0.02);
  cranium.castShadow = true;
  body.add(cranium);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.24), boneMat);
  jaw.position.set(0, 1.6, 0.06);
  body.add(jaw);

  // Recessed socket visor + glowing crimson eyes
  const socketBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.06), jointMat);
  socketBar.position.set(0, 1.78, 0.18);
  body.add(socketBar);

  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.06), crimsonGlowMat);
  leftEye.position.set(-0.075, 1.78, 0.2);
  body.add(leftEye);

  const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.06), crimsonGlowMat);
  rightEye.position.set(0.075, 1.78, 0.2);
  body.add(rightEye);

  // Articulated Legs
  const buildBoneLeg = (xOffset: number): THREE.Group => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xOffset, 0.8, 0);

    const hip = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), jointMat);
    legGroup.add(hip);

    const femur = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.38, 0.11), boneMat);
    femur.position.set(0, -0.2, 0);
    femur.castShadow = true;
    legGroup.add(femur);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), jointMat);
    knee.position.set(0, -0.4, 0);
    legGroup.add(knee);

    const tibia = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.09), boneMat);
    tibia.position.set(0, -0.6, 0);
    tibia.castShadow = true;
    legGroup.add(tibia);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), jointMat);
    foot.position.set(0, -0.76, 0.05);
    legGroup.add(foot);
    return legGroup;
  };

  const leftLeg = buildBoneLeg(-0.16);
  const rightLeg = buildBoneLeg(0.16);
  body.add(leftLeg, rightLeg);

  // Articulated Arms
  const buildBoneArm = (xOffset: number, withWeapon: boolean): THREE.Group => {
    const armGroup = new THREE.Group();
    armGroup.position.set(xOffset, 1.48, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), jointMat);
    armGroup.add(shoulder);

    const humerus = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.09), boneMat);
    humerus.position.set(0, -0.18, 0);
    humerus.castShadow = true;
    armGroup.add(humerus);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), jointMat);
    elbow.position.set(0, -0.34, 0);
    armGroup.add(elbow);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), boneMat);
    forearm.position.set(0, -0.48, 0.08);
    forearm.rotation.x = -0.35;
    forearm.castShadow = true;
    armGroup.add(forearm);

    if (withWeapon) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.3), jointMat);
      handle.position.set(0, -0.58, 0.26);
      armGroup.add(handle);

      const cleaver = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.19, 1.05), jointMat);
      cleaver.position.set(0, -0.54, 0.86);
      cleaver.castShadow = true;
      armGroup.add(cleaver);

      const heatedEdge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.02), crimsonGlowMat);
      heatedEdge.position.set(0, -0.62, 0.86);
      armGroup.add(heatedEdge);
    }

    return armGroup;
  };

  const leftArm = buildBoneArm(-0.38, false);
  const rightArm = buildBoneArm(0.38, true);
  body.add(leftArm, rightArm);

  const { groundRing, telegraphMesh, telegraphMat } = attachSkeletonOverlays(root);

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    groundRing,
    telegraphMesh,
    telegraphMat,
    hitFlashMaterials: [boneMat, jointMat],
    source: 'fallback',
  };
}
