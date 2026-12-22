import { Group, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { FollowCamera } from '../src/camera/FollowCamera.js';
import { SPAWN_POSITION } from '../src/config/constants.js';
import { CollisionWorld } from '../src/physics/CollisionWorld.js';
import { SpiderController } from '../src/spider/SpiderController.js';
import { SpiderState } from '../src/spider/SpiderStateMachine.ts';

function createMockHarness() {
  const world = new CollisionWorld();
  world.shaftBounds = { minX: -25, maxX: 25, minZ: -25, maxZ: 25, abyssY: -6 };
  world.addBox({
    minX: -12,
    maxX: 12,
    minY: SPAWN_POSITION.y - 1,
    maxY: SPAWN_POSITION.y,
    minZ: -12,
    maxZ: 22,
    climbable: true,
    surfaceMaterial: 'wood',
  });

  const rig = {
    root: new Group(),
    bodyGroup: new Group(),
    update: vi.fn(),
    updateShadow: vi.fn(),
    triggerLandPulse: vi.fn(),
    getSpinneretWorldPos: vi.fn((out) => out.set(0, 0, 0)),
  };
  const focusPounce = {
    isActive: false,
    launchVel: new Vector3(),
    timeScale: 1,
    update: vi.fn(),
    cancel: vi.fn(),
  };
  const silkSystem = { reset: vi.fn() };
  const grappleSystem = {
    isSwinging: false,
    isZipping: false,
    isReady: false,
    activeAnchor: null,
    activeNormal: new Vector3(0, 1, 0),
    ropeLength: 4,
    swingElapsed: 0,
    zipElapsed: 0,
    reset: vi.fn(),
    detach: vi.fn(),
    updateAvailability: vi.fn(),
    updateTetherVisual: vi.fn(),
    updateRappelVisual: vi.fn(),
    checkBounceStrands: vi.fn(() => null),
    hideAnchorPreview: vi.fn(),
    createStrand: vi.fn(),
    stepReel: vi.fn(),
  };

  const cam = new PerspectiveCamera(62, 16 / 9, 0.08, 300);
  const followCam = new FollowCamera(cam, world);
  const spider = new SpiderController(rig, world, focusPounce, silkSystem, grappleSystem);
  followCam.snapToStart(spider.pos, spider.surfaceNormal, spider.forward);

  return { spider, world, followCam, rig, grappleSystem };
}

describe('SpiderController FSM & Locomotion', () => {
  it('crawls across a climbable box and remains in GROUNDED state', () => {
    const { spider, followCam } = createMockHarness();
    const startZ = spider.pos.z;

    for (let frame = 0; frame < 30; frame++) {
      spider.update(1 / 60, 1 / 60, { moveX: 0, moveZ: -1, sprint: false }, followCam);
    }

    expect(spider.locomotionState).toBe(SpiderState.GROUNDED);
    expect(spider.grounded).toBe(true);
    expect(spider.pos.z).toBeLessThan(startZ - 1.0);
    expect(spider.pos.y).toBeCloseTo(SPAWN_POSITION.y, 1);
  });

  it('transitions GROUNDED -> AIRBORNE on triggerJump and lands back on GROUNDED', () => {
    const { spider, followCam } = createMockHarness();

    expect(spider.locomotionState).toBe(SpiderState.GROUNDED);
    const jumped = spider.triggerJump();
    expect(jumped).toBe(true);

    spider.update(1 / 60, 1 / 60, { moveX: 0, moveZ: 0, sprint: false }, followCam);
    expect(spider.locomotionState).toBe(SpiderState.AIRBORNE);
    expect(spider.grounded).toBe(false);

    // Step enough frames for gravity to bring Spindle back onto the tabletop
    for (let frame = 0; frame < 90; frame++) {
      spider.update(1 / 60, 1 / 60, { moveX: 0, moveZ: 0, sprint: false }, followCam);
      if (spider.grounded) break;
    }

    expect(spider.grounded).toBe(true);
    expect(spider.locomotionState).toBe(SpiderState.GROUNDED);
  });

  it('triggers RESPAWNING when falling below abyssY and restores lastCheckpoint', () => {
    const { spider, followCam } = createMockHarness();
    const onRespawnVisual = vi.fn();
    spider.onRespawnVisual = onRespawnVisual;

    spider.grounded = false;
    spider.pos.set(0, -8, 0);
    spider.update(1 / 60, 1 / 60, { moveX: 0, moveZ: 0, sprint: false }, followCam);

    expect(spider.fallCount).toBe(1);
    expect(spider.locomotionState).toBe(SpiderState.RESPAWNING);
    expect(onRespawnVisual).toHaveBeenCalledWith('fade');

    // Step past the 0.24s respawn timer
    spider.update(0.3, 0.3, { moveX: 0, moveZ: 0, sprint: false }, followCam);
    expect(spider.locomotionState).toBe(SpiderState.GROUNDED);
    expect(spider.pos.distanceTo(SPAWN_POSITION)).toBeLessThan(0.01);
    expect(onRespawnVisual).toHaveBeenCalledWith('none');

    spider.reset();
    expect(spider.fallCount).toBe(0);
    expect(spider.locomotionState).toBe(SpiderState.GROUNDED);
  });
});
