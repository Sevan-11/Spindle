import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  ZONE1_ROOM_BOUNDS,
  clampExteriorWindowBoundary,
  computeScaleSouthPanPose,
  createZone1MilestoneState,
  enforceRoomEnclosure,
  evaluateZone1Milestones,
  isZone1VictoryReached,
} from '../src/world/zone1Logic.js';

describe('Zone 1 Workbench progression & boundary logic', () => {
  it('emits lock_retracted and window_opened milestones exactly once in sequence', () => {
    let state = createZone1MilestoneState();

    const step1 = evaluateZone1Milestones({
      scalePlateActive: false,
      casementLeverActive: false,
      casementOpenT: 0,
      state,
    });
    expect(step1.events).toEqual([]);
    state = step1.state;

    const step2 = evaluateZone1Milestones({
      scalePlateActive: true,
      casementLeverActive: false,
      casementOpenT: 0,
      state,
    });
    expect(step2.events).toEqual(['lock_retracted']);
    state = step2.state;

    // Repeated evaluation while plate stays active does not re-fire toast
    const step2Repeat = evaluateZone1Milestones({
      scalePlateActive: true,
      casementLeverActive: false,
      casementOpenT: 0,
      state,
    });
    expect(step2Repeat.events).toEqual([]);

    const step3 = evaluateZone1Milestones({
      scalePlateActive: true,
      casementLeverActive: true,
      casementOpenT: 0.72,
      state,
    });
    expect(step3.events).toEqual(['window_opened']);
  });

  it('triggers Zone 1 victory only when casement is open and spider reaches exterior sill', () => {
    const sillTopY = 10.4;

    // Closed window -> never victory even at sill X
    expect(
      isZone1VictoryReached({
        spiderPos: new Vector3(32.5, sillTopY + 0.1, 0),
        casementOpenT: 0.1,
        sillTopY,
      }),
    ).toBe(false);

    // Open window, still inside room -> not yet victory
    expect(
      isZone1VictoryReached({
        spiderPos: new Vector3(28.0, sillTopY + 0.1, 0),
        casementOpenT: 0.9,
        sillTopY,
      }),
    ).toBe(false);

    // Open window, stepped onto exterior sunlit sill -> victory!
    expect(
      isZone1VictoryReached({
        spiderPos: new Vector3(32.4, sillTopY + 0.12, 0.2),
        casementOpenT: 0.85,
        sillTopY,
      }),
    ).toBe(true);
  });

  it('clamps spider safely back onto exterior sill and detaches grapple without globals', () => {
    const sillTopY = 10.4;
    const detach = vi.fn();
    const spider = {
      pos: new Vector3(35.1, 10.6, 1.2),
      vel: new Vector3(5, -2, 1),
      surfaceNormal: new Vector3(1, 0, 0),
      grounded: false,
      isSwinging: true,
    };

    const caught = clampExteriorWindowBoundary({
      spider,
      grappleSystem: { detach },
      sillTopY,
    });

    expect(caught).toBe(true);
    expect(spider.pos.x).toBeCloseTo(32.6);
    expect(spider.pos.y).toBeCloseTo(sillTopY + 0.14);
    expect(spider.vel.length()).toBe(0);
    expect(spider.grounded).toBe(true);
    expect(detach).toHaveBeenCalledTimes(1);
  });

  it('seals the workshop as a closed box on all 6 faces when the casement window is closed', () => {
    const sillTopY = 10.45;
    const makeSpider = (x, y, z) => ({
      pos: new Vector3(x, y, z),
      vel: new Vector3(4, 4, 4),
      surfaceNormal: new Vector3(0, 1, 0),
      grounded: false,
      isSwinging: false,
    });

    const cases = [
      ['west wall', makeSpider(-40, 5, 0), 'x', ZONE1_ROOM_BOUNDS.minX],
      ['north wall', makeSpider(0, 5, -22), 'z', ZONE1_ROOM_BOUNDS.minZ],
      ['south wall', makeSpider(0, 5, 34), 'z', ZONE1_ROOM_BOUNDS.maxZ],
      ['ceiling', makeSpider(0, 42, 0), 'y', ZONE1_ROOM_BOUNDS.maxY],
      ['floor abyss', makeSpider(0, -8, 0), 'y', ZONE1_ROOM_BOUNDS.minY],
      ['closed east window', makeSpider(33.2, 14.0, 0), 'x', ZONE1_ROOM_BOUNDS.maxX],
    ];

    for (const [, spider, axis, expected] of cases) {
      const clamped = enforceRoomEnclosure({
        spider,
        grappleSystem: null,
        casementOpenT: 0,
        sillTopY,
      });
      expect(clamped).toBe(true);
      expect(spider.pos[axis]).toBeCloseTo(expected);
    }
  });

  it('allows exiting past maxX ONLY through the opened casement window portal and catches exterior falls', () => {
    const sillTopY = 10.45;
    const detach = vi.fn();

    // Even when window is open, trying to clip past maxX outside the portal (e.g. high wall or desk floor) stays clamped
    const solidEastWallSpider = {
      pos: new Vector3(31.5, 4.0, 0),
      vel: new Vector3(5, 0, 0),
      isSwinging: true,
    };
    expect(
      enforceRoomEnclosure({
        spider: solidEastWallSpider,
        grappleSystem: { detach },
        casementOpenT: 1.0,
        sillTopY,
      }),
    ).toBe(true);
    expect(solidEastWallSpider.pos.x).toBeCloseTo(ZONE1_ROOM_BOUNDS.maxX);
    expect(detach).toHaveBeenCalledTimes(1);

    // Stepping onto the sunlit sill through the opened window portal is allowed unobstructed
    const openWindowSpider = {
      pos: new Vector3(32.4, sillTopY + 0.25, 0.5),
      vel: new Vector3(2, 0, 0),
      isSwinging: false,
    };
    expect(
      enforceRoomEnclosure({
        spider: openWindowSpider,
        grappleSystem: null,
        casementOpenT: 0.9,
        sillTopY,
      }),
    ).toBe(false);
    expect(openWindowSpider.pos.x).toBeCloseTo(32.4);

    // Stepping too far past the outer sill edge catches Spindle back onto the sill
    const sillEdgeSpider = {
      pos: new Vector3(35.0, sillTopY + 0.1, 0.5),
      vel: new Vector3(3, -1, 0),
      surfaceNormal: new Vector3(1, 0, 0),
      grounded: false,
      isSwinging: false,
    };
    expect(
      enforceRoomEnclosure({
        spider: sillEdgeSpider,
        grappleSystem: null,
        casementOpenT: 1.0,
        sillTopY,
      }),
    ).toBe(true);
    expect(sillEdgeSpider.pos.x).toBeCloseTo(32.6);
  });

  it('computes physically accurate equal-chain balance scale leveling (left starts lower and rises to level with right)', () => {
    const emptyPose = computeScaleSouthPanPose(0);
    const midPose = computeScaleSouthPanPose(0.5);
    const levelPose = computeScaleSouthPanPose(1);

    expect(emptyPose.tilt).toBeCloseTo(-0.18);
    expect(levelPose.tilt).toBeCloseTo(0);

    // Unweighted (0/3): heavy left (North) pan MUST hang lower than empty right (South) pan
    expect(emptyPose.northPanFloorY).toBeLessThan(emptyPose.panFloorY);
    expect(emptyPose.panFloorY - emptyPose.northPanFloorY).toBeGreaterThan(0.75);

    // Adding weights lifts the left (North) pan while lowering the right (South) pan
    expect(emptyPose.northPanFloorY).toBeLessThan(midPose.northPanFloorY);
    expect(midPose.northPanFloorY).toBeLessThan(levelPose.northPanFloorY);
    expect(emptyPose.panFloorY).toBeGreaterThan(midPose.panFloorY);
    expect(midPose.panFloorY).toBeGreaterThan(levelPose.panFloorY);

    // At level (3/3): both pans sit at the exact same height (y = 1.05)
    expect(levelPose.panFloorY).toBeCloseTo(1.05, 2);
    expect(levelPose.northPanFloorY).toBeCloseTo(levelPose.panFloorY, 4);
    expect(levelPose.panZ).toBeCloseTo(6.45, 2);
  });
});

