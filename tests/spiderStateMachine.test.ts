import { describe, expect, it, vi } from 'vitest';
import {
  resolveSpiderState,
  SpiderState,
  SpiderStateMachine,
} from '../src/spider/SpiderStateMachine.ts';

function baseSnapshot(overrides = {}) {
  return {
    respawnPhase: 'none',
    isRappelling: false,
    isZipping: false,
    isSwinging: false,
    pounceState: 'none',
    impactRollTimer: 0,
    focusActive: false,
    grounded: false,
    ...overrides,
  };
}

describe('SpiderStateMachine', () => {
  it('resolves all 10 states strictly according to Spindle traversal priority', () => {
    // 1. RESPAWNING overrides everything
    expect(
      resolveSpiderState(
        baseSnapshot({
          respawnPhase: 'fade',
          isRappelling: true,
          isZipping: true,
          isSwinging: true,
          pounceState: 'flight',
          grounded: true,
        }),
      ),
    ).toBe(SpiderState.RESPAWNING);

    // 2. RAPPELLING beats zipping/swinging
    expect(
      resolveSpiderState(baseSnapshot({ isRappelling: true, isZipping: true, isSwinging: true })),
    ).toBe(SpiderState.RAPPELLING);

    // 3. ZIPPING beats swinging
    expect(resolveSpiderState(baseSnapshot({ isZipping: true, isSwinging: true }))).toBe(
      SpiderState.ZIPPING,
    );

    // 4. SWINGING beats pounce flight
    expect(resolveSpiderState(baseSnapshot({ isSwinging: true, pounceState: 'flight' }))).toBe(
      SpiderState.SWINGING,
    );

    // 5. POUNCE_FLIGHT
    expect(resolveSpiderState(baseSnapshot({ pounceState: 'flight' }))).toBe(
      SpiderState.POUNCE_FLIGHT,
    );

    // 6. POUNCE_AIM requires grounded
    expect(resolveSpiderState(baseSnapshot({ pounceState: 'aim', grounded: true }))).toBe(
      SpiderState.POUNCE_AIM,
    );
    expect(resolveSpiderState(baseSnapshot({ pounceState: 'aim', grounded: false }))).toBe(
      SpiderState.AIRBORNE,
    );

    // 7. IMPACT_ROLL requires grounded & timer > 0
    expect(
      resolveSpiderState(baseSnapshot({ impactRollTimer: 0.2, focusActive: true, grounded: true })),
    ).toBe(SpiderState.IMPACT_ROLL);

    // 8. FOCUS_AIM requires grounded
    expect(resolveSpiderState(baseSnapshot({ focusActive: true, grounded: true }))).toBe(
      SpiderState.FOCUS_AIM,
    );

    // 9. GROUNDED
    expect(resolveSpiderState(baseSnapshot({ grounded: true }))).toBe(SpiderState.GROUNDED);

    // 10. AIRBORNE fallback
    expect(resolveSpiderState(baseSnapshot())).toBe(SpiderState.AIRBORNE);
  });

  it('tracks state durations, transition callbacks, and caps history at 16 entries', () => {
    const onTransition = vi.fn();
    const fsm = new SpiderStateMachine(SpiderState.GROUNDED, onTransition);

    fsm.sync(baseSnapshot({ grounded: true }), 0.25);
    fsm.sync(baseSnapshot({ grounded: true }), 0.15);
    expect(fsm.current).toBe(SpiderState.GROUNDED);
    expect(fsm.timeInState).toBeCloseTo(0.4, 5);

    fsm.sync(baseSnapshot({ grounded: false }), 0.016);
    expect(fsm.current).toBe(SpiderState.AIRBORNE);
    expect(fsm.previous).toBe(SpiderState.GROUNDED);
    expect(fsm.timeInState).toBe(0);
    expect(onTransition).toHaveBeenCalledWith(SpiderState.GROUNDED, SpiderState.AIRBORNE);
    expect(fsm.history[0]).toEqual({
      from: SpiderState.GROUNDED,
      to: SpiderState.AIRBORNE,
      prevDuration: expect.closeTo(0.4, 5),
    });

    for (let idx = 0; idx < 24; idx++) {
      fsm.transitionTo(idx % 2 === 0 ? SpiderState.SWINGING : SpiderState.AIRBORNE);
    }
    expect(fsm.history.length).toBe(16);

    fsm.reset(SpiderState.GROUNDED);
    expect(fsm.current).toBe(SpiderState.GROUNDED);
    expect(fsm.previous).toBe(SpiderState.GROUNDED);
    expect(fsm.timeInState).toBe(0);
    expect(fsm.history.length).toBe(0);
  });
});
