import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createSkeletonRig } from './models';

describe('createSkeletonRig', () => {
  it('binds Blender GLB pivot nodes and excludes emissive accents from hit-flash materials', () => {
    const mockGlb = new THREE.Group();
    const body = new THREE.Group();
    body.name = 'Body';

    const leftLeg = new THREE.Group();
    leftLeg.name = 'LeftLeg';
    const rightLeg = new THREE.Group();
    rightLeg.name = 'RightLeg';
    const leftArm = new THREE.Group();
    leftArm.name = 'LeftArm';
    const rightArm = new THREE.Group();
    rightArm.name = 'RightArm';

    const boneMat = new THREE.MeshStandardMaterial({ name: 'Mat_BoneCeramic', color: 0xd8dee9 });
    const crimsonMat = new THREE.MeshStandardMaterial({
      name: 'Mat_CrimsonCore',
      color: 0xff2244,
      emissive: 0xff2244,
      emissiveIntensity: 2.5,
    });

    body.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), boneMat));
    body.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), crimsonMat));
    body.add(leftLeg, rightLeg, leftArm, rightArm);
    mockGlb.add(body);

    const rig = createSkeletonRig(mockGlb);

    expect(rig.source).toBe('glb');
    expect(rig.body).toBe(body);
    expect(rig.leftLeg).toBe(leftLeg);
    expect(rig.rightLeg).toBe(rightLeg);
    expect(rig.leftArm).toBe(leftArm);
    expect(rig.rightArm).toBe(rightArm);
    expect(rig.hitFlashMaterials).toContain(boneMat);
    expect(rig.hitFlashMaterials).not.toContain(crimsonMat);
  });

  it('falls back gracefully to procedural geometry when GLB is not loaded yet', () => {
    const rig = createSkeletonRig(null);
    expect(rig.source).toBe('fallback');
    expect(rig.hitFlashMaterials.length).toBeGreaterThan(0);
  });
});
