import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FollowCamera } from '../src/camera/FollowCamera.js';
import { CollisionWorld } from '../src/physics/CollisionWorld.js';

describe('FollowCamera', () => {
  it('switches modes cleanly and updates FOV/aspect on portrait vs landscape viewports', () => {
    const cam = new PerspectiveCamera(62, 16 / 9, 0.08, 300);
    const world = new CollisionWorld();
    const follow = new FollowCamera(cam, world);

    expect(follow.cameraMode).toBe('surface-aligned');
    follow.setMode('world-horizon');
    expect(follow.cameraMode).toBe('world-horizon');
    follow.setMode('invalid-mode');
    expect(follow.cameraMode).toBe('world-horizon');
    follow.setMode('surface-aligned');
    expect(follow.cameraMode).toBe('surface-aligned');

    follow.applyViewport(400, 800);
    expect(follow.isPortrait).toBe(true);
    expect(cam.fov).toBe(68);
    expect(cam.aspect).toBeCloseTo(0.5, 5);

    follow.applyViewport(1280, 720);
    expect(follow.isPortrait).toBe(false);
    expect(cam.fov).toBe(62);
    expect(cam.aspect).toBeCloseTo(1280 / 720, 5);
  });

  it('clamps pitch during orbitBy and snaps cleanly to spider start pose', () => {
    const cam = new PerspectiveCamera(62, 16 / 9, 0.08, 300);
    const world = new CollisionWorld();
    const follow = new FollowCamera(cam, world);

    follow.orbitBy(0.5, 10);
    expect(follow.pitchAngle).toBeCloseTo((75 * Math.PI) / 180, 5);
    follow.orbitBy(0, -10);
    expect(follow.pitchAngle).toBeCloseTo((-55 * Math.PI) / 180, 5);

    follow.snapToStart(new Vector3(0, 1, 0), new Vector3(0, 1, 0), new Vector3(0, 0, -1));
    expect(follow.currentPos.z).toBeGreaterThan(0);
    expect(cam.position.z).toBeGreaterThan(0);
    expect(Number.isFinite(follow.currentPos.x)).toBe(true);
    expect(Number.isFinite(follow.currentPos.y)).toBe(true);
  });

  it('completes and skips intro entry glides deterministically', () => {
    const cam = new PerspectiveCamera(62, 16 / 9, 0.08, 300);
    const world = new CollisionWorld();
    const follow = new FollowCamera(cam, world);

    follow.startEntryGlide(new Vector3(0, 1, 0), new Vector3(0, 1, 0), new Vector3(0, 0, -1), {
      duration: 1.0,
    });
    expect(follow.isGliding).toBe(true);
    expect(follow.stepEntryGlide(0.4)).toBe(false);
    expect(follow.isGliding).toBe(true);
    expect(follow.stepEntryGlide(0.7)).toBe(true);
    expect(follow.isGliding).toBe(false);

    follow.startEntryGlide(new Vector3(0, 1, 0), new Vector3(0, 1, 0), new Vector3(0, 0, -1), {
      duration: 2.0,
    });
    follow.skipEntryGlide();
    expect(follow.isGliding).toBe(false);
  });
});
