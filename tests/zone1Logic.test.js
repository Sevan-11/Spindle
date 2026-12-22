import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  clampExteriorWindowBoundary,
  createZone1MilestoneState,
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
});
