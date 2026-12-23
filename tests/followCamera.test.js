import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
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

  it('applies dynamic velocity look-ahead, elastic swing lag, lower-third lift, and capped turn banking', () => {
    const cam = new PerspectiveCamera(62, 16 / 9, 0.08, 300);
    const world = new CollisionWorld();
    const follow = new FollowCamera(cam, world, { cameraMode: 'surface-aligned' });
    follow.snapToStart(new Vector3(0, 6, 0), new Vector3(0, 1, 0), new Vector3(0, 0, -1));

    const swingingSpider = {
      pos: new Vector3(0, 6, 0),
      vel: new Vector3(9, 2, -12),
      forward: new Vector3(0, 0, -1),
      surfaceNormal: new Vector3(0, 1, 0),
      grounded: false,
      isSwinging: true,
      isSprinting: false,
    };

    for (let i = 0; i < 20; i++) {
      follow.update(0.03, swingingSpider, false, false);
    }

    // Look-ahead leads forward/right into the swing arc, lag drags gently behind, and vertical lift frames Spindle lower-third
    expect(follow._lookAheadOffset.length()).toBeGreaterThan(0.8);
    expect(follow._swingLagOffset.length()).toBeGreaterThan(0.15);
    expect(follow._swingLagOffset.length()).toBeLessThanOrEqual(0.73);
    expect(follow._verticalFrameLift).toBeGreaterThan(0.2);
    expect(Math.abs(follow._turnBankAngle)).toBeGreaterThan(0.01);
    expect(Math.abs(follow._turnBankAngle)).toBeLessThanOrEqual((4.6 * Math.PI) / 180);

    // Switching to world-horizon comfort mode zeroes turn banking cleanly
    follow.setMode('world-horizon');
    follow.update(0.03, swingingSpider, false, false);
    expect(follow._turnBankAngle).toBe(0);
  });

  it('peels the camera outward off vertical walls and settles back to zero on flat floors', () => {
    const cam = new PerspectiveCamera(62, 16 / 9, 0.08, 300);
    const world = new CollisionWorld();
    const follow = new FollowCamera(cam, world);
    follow.snapToStart(new Vector3(0, 5, 0), new Vector3(0, 1, 0), new Vector3(0, 0, -1));

    const wallSpider = {
      pos: new Vector3(0, 5, 0),
      vel: new Vector3(0, 2, 0),
      forward: new Vector3(0, 1, 0),
      surfaceNormal: new Vector3(1, 0, 0),
      grounded: true,
      isSwinging: false,
      groundSpeed: 2.0,
    };

    for (let i = 0; i < 20; i++) {
      follow.update(0.03, wallSpider, false, false);
    }
    expect(follow._wallPeelOffset.x).toBeGreaterThan(0.5);
    expect(follow._wallLookOffset.y).toBeGreaterThan(0.3);

    // Return to flat floor -> wall peel decays back toward zero
    wallSpider.surfaceNormal.set(0, 1, 0);
    wallSpider.forward.set(0, 0, -1);
    for (let i = 0; i < 40; i++) {
      follow.update(0.03, wallSpider, false, false);
    }
    expect(follow._wallPeelOffset.length()).toBeLessThan(0.05);
  });

  it('decays landing trauma, bounce, and launch FOV surges smoothly back to rest', () => {
    const cam = new PerspectiveCamera(62, 16 / 9, 0.08, 300);
    const world = new CollisionWorld();
    const follow = new FollowCamera(cam, world);
    follow.snapToStart(new Vector3(0, 1, 0), new Vector3(0, 1, 0), new Vector3(0, 0, -1));

    const idleSpider = {
      pos: new Vector3(0, 1, 0),
      vel: new Vector3(0, 0, 0),
      forward: new Vector3(0, 0, -1),
      surfaceNormal: new Vector3(0, 1, 0),
      grounded: true,
      isSwinging: false,
      groundSpeed: 0,
    };

    follow.triggerLaunchPulse(5.5, 0.14);
    follow.addTrauma(0.35, 0.14);
    follow.update(0.03, idleSpider, false, false);

    expect(cam.fov).toBeGreaterThan(62.2);
    expect(follow._landingBounce).toBeLessThan(0);

    for (let i = 0; i < 60; i++) {
      follow.update(0.04, idleSpider, false, false);
    }
    expect(follow._trauma).toBe(0);
    expect(follow._fovPulse).toBe(0);
    expect(Math.abs(follow._landingBounce)).toBeLessThan(0.005);
    expect(cam.fov).toBeCloseTo(62, 1);
  });

  it('peeks laterally around a thin foreground pillar instead of snapping straight into Spindle', () => {
    const cam = new PerspectiveCamera(62, 16 / 9, 0.08, 300);
    const world = new CollisionWorld();
    // Place a narrow vertical pillar directly on the center ray behind Spindle (+Z)
    const pillar = new Mesh(new BoxGeometry(0.3, 6, 0.3), new MeshBasicMaterial());
    pillar.position.set(0, 2, 1.5);
    pillar.updateMatrixWorld(true);
    world.cameraOccluders.push(pillar);

    const follow = new FollowCamera(cam, world);
    follow.snapToStart(new Vector3(0, 1, 0), new Vector3(0, 1, 0), new Vector3(0, 0, -1));

    const spider = {
      pos: new Vector3(0, 1, 0),
      vel: new Vector3(0, 0, 0),
      forward: new Vector3(0, 0, -1),
      surfaceNormal: new Vector3(0, 1, 0),
      grounded: true,
      isSwinging: false,
      groundSpeed: 0,
    };

    for (let i = 0; i < 15; i++) {
      follow.update(0.03, spider, false, false);
    }
    expect(Math.abs(follow._sidePeekOffset)).toBeGreaterThan(0.25);
    expect(follow.currentDist).toBeGreaterThan(2.0);
  });
});

