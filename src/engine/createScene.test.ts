import { describe, expect, it } from 'vitest';
import { createBootstrapScene } from './createScene';

describe('createBootstrapScene', () => {
  it('initializes camera aspect ratio and baseline scene objects', () => {
    const { scene, camera, beacon } = createBootstrapScene(16 / 9);

    expect(camera.aspect).toBeCloseTo(16 / 9);
    expect(scene.children.length).toBeGreaterThanOrEqual(4);
    expect(beacon.position.y).toBeCloseTo(1.2);
  });
});
