import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPlayerRig, createStalkerRig, setPlayerWeaponVisual } from './models';

describe('Blender GLB character rig bindings', () => {
  it('binds Cyber-Runner GLB pivots and toggles Laser Pistol vs Large Blade visibility', () => {
    const mockGlb = new THREE.Group();
    const body = new THREE.Group();
    body.name = 'Body';
    const torso = new THREE.Group();
    torso.name = 'Torso';
    const rightArm = new THREE.Group();
    rightArm.name = 'RightArm';
    const pistolNode = new THREE.Group();
    pistolNode.name = 'PistolNode';
    const bladeHandNode = new THREE.Group();
    bladeHandNode.name = 'BladeHandNode';
    const bladeBackNode = new THREE.Group();
    bladeBackNode.name = 'BladeBackNode';

    rightArm.add(pistolNode, bladeHandNode);
    torso.add(rightArm, bladeBackNode);
    body.add(torso);
    mockGlb.add(body);

    const rig = createPlayerRig(mockGlb);
    expect(rig.source).toBe('glb');
    expect(rig.pistolNode.visible).toBe(true);
    expect(rig.bladeHandNode.visible).toBe(false);
    expect(rig.bladeBackNode.visible).toBe(true);

    setPlayerWeaponVisual(rig, 'blade');
    expect(rig.pistolNode.visible).toBe(false);
    expect(rig.bladeHandNode.visible).toBe(true);
    expect(rig.bladeBackNode.visible).toBe(false);
  });

  it('binds Forest Stalker GLB pivots and excludes emissive bioluminescent materials from hit-flash', () => {
    const mockGlb = new THREE.Group();
    const body = new THREE.Group();
    body.name = 'Body';
    const head = new THREE.Group();
    head.name = 'Head';
    const jaw = new THREE.Group();
    jaw.name = 'Jaw';
    const tail = new THREE.Group();
    tail.name = 'Tail';

    const chitinMat = new THREE.MeshStandardMaterial({ name: 'Mat_StalkerChitin', color: 0x1a2224 });
    const bioMat = new THREE.MeshStandardMaterial({
      name: 'Mat_BioTeal',
      color: 0x05f5ad,
      emissive: 0x05f5ad,
      emissiveIntensity: 3.0,
    });

    body.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), chitinMat));
    body.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), bioMat));
    head.add(jaw);
    body.add(head, tail);
    mockGlb.add(body);

    const rig = createStalkerRig(mockGlb, 'rare');
    expect(rig.source).toBe('glb');
    expect(rig.head).toBe(head);
    expect(rig.jaw).toBe(jaw);
    expect(rig.tail).toBe(tail);
    expect(rig.hitFlashMaterials).toContain(chitinMat);
    expect(rig.hitFlashMaterials).not.toContain(bioMat);
  });
});
