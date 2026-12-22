export const SpiderState = Object.freeze({
  GROUNDED: 'GROUNDED',
  AIRBORNE: 'AIRBORNE',
  SWINGING: 'SWINGING',
  ZIPPING: 'ZIPPING',
  RAPPELLING: 'RAPPELLING',
  POUNCE_AIM: 'POUNCE_AIM',
  POUNCE_FLIGHT: 'POUNCE_FLIGHT',
  FOCUS_AIM: 'FOCUS_AIM',
  IMPACT_ROLL: 'IMPACT_ROLL',
  RESPAWNING: 'RESPAWNING',
} as const);

export type SpiderStateName = (typeof SpiderState)[keyof typeof SpiderState];

export interface SpiderStateSnapshot {
  respawnPhase: string;
  isRappelling: boolean;
  isZipping: boolean;
  isSwinging: boolean;
  pounceState: string;
  impactRollTimer: number;
  focusActive: boolean;
  grounded: boolean;
}

export interface StateTransitionRecord {
  from: SpiderStateName;
  to: SpiderStateName;
  prevDuration: number;
}

/**
 * Pure priority resolver turning locomotion flags into a single mutually exclusive
 * SpiderState. Priority matches Spindle's traversal hierarchy.
 */
export function resolveSpiderState(snap: SpiderStateSnapshot): SpiderStateName {
  if (snap.respawnPhase !== 'none') return SpiderState.RESPAWNING;
  if (snap.isRappelling) return SpiderState.RAPPELLING;
  if (snap.isZipping) return SpiderState.ZIPPING;
  if (snap.isSwinging) return SpiderState.SWINGING;
  if (snap.pounceState === 'flight') return SpiderState.POUNCE_FLIGHT;
  if (snap.pounceState === 'aim' && snap.grounded) return SpiderState.POUNCE_AIM;
  if (snap.impactRollTimer > 0 && snap.grounded) return SpiderState.IMPACT_ROLL;
  if (snap.focusActive && snap.grounded) return SpiderState.FOCUS_AIM;
  if (snap.grounded) return SpiderState.GROUNDED;
  return SpiderState.AIRBORNE;
}

const MAX_HISTORY = 16;

/**
 * Explicit Finite State Machine tracking Spindle's active locomotion state,
 * duration in state, and recent transitions for debugging and testing.
 */
export class SpiderStateMachine {
  public current: SpiderStateName;
  public previous: SpiderStateName;
  public timeInState = 0;
  public readonly history: StateTransitionRecord[] = [];
  private onTransition: ((from: SpiderStateName, to: SpiderStateName) => void) | null;

  constructor(
    initial: SpiderStateName = SpiderState.GROUNDED,
    onTransition: ((from: SpiderStateName, to: SpiderStateName) => void) | null = null,
  ) {
    this.current = initial;
    this.previous = initial;
    this.onTransition = onTransition;
  }

  public transitionTo(next: SpiderStateName): boolean {
    if (next === this.current) return false;
    const prev = this.current;
    const prevDuration = this.timeInState;
    this.previous = prev;
    this.current = next;
    this.timeInState = 0;
    this.history.push({ from: prev, to: next, prevDuration });
    if (this.history.length > MAX_HISTORY) {
      this.history.shift();
    }
    if (this.onTransition) {
      this.onTransition(prev, next);
    }
    return true;
  }

  public sync(snapshot: SpiderStateSnapshot, dt: number): SpiderStateName {
    const resolved = resolveSpiderState(snapshot);
    if (!this.transitionTo(resolved)) {
      this.timeInState += Math.max(0, dt);
    }
    return this.current;
  }

  public reset(initial: SpiderStateName = SpiderState.GROUNDED): void {
    this.current = initial;
    this.previous = initial;
    this.timeInState = 0;
    this.history.length = 0;
  }
}
