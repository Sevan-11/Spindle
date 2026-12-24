import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SettingsStore } from '../src/state/SettingsStore.js';
import { applyWindDraftForces } from '../src/world/zoneKit.js';
import {
  CAMPAIGN_TOTAL_MEMORIES,
  CAMPAIGN_TOTAL_SPOOLS,
  ZONE_ORDER,
  getZoneMeta,
  resolveInitialZoneFromQuery,
} from '../src/world/zoneRegistry.js';
import {
  ZONE2_ROOM_BOUNDS,
  createZone2MilestoneState,
  enforceZone2Enclosure,
  evaluateZone2Milestones,
  isZone2VictoryReached,
} from '../src/world/zone2Logic.js';
import {
  ZONE3_ROOM_BOUNDS,
  createZone3MilestoneState,
  enforceZone3Enclosure,
  evaluateZone3Milestones,
  isZone3VictoryReached,
} from '../src/world/zone3Logic.js';
import {
  ZONE4_ROOM_BOUNDS,
  createZone4MilestoneState,
  enforceZone4Enclosure,
  evaluateZone4Milestones,
  isZone4VictoryReached,
} from '../src/world/zone4Logic.js';

describe('SPINDLE v1.0 Full 4-Zone Campaign Logic', () => {
  it('defines all 4 campaign zones with 40 total Golden Spools and 12 Story Memories', () => {
    expect(ZONE_ORDER).toEqual([
      'zone1_workbench',
      'zone2_garden',
      'zone3_windmill',
      'zone4_clocktower',
    ]);
    expect(CAMPAIGN_TOTAL_SPOOLS).toBe(40);
    expect(CAMPAIGN_TOTAL_MEMORIES).toBe(12);
    expect(getZoneMeta('zone1_workbench').nextZoneId).toBe('zone2_garden');
    expect(getZoneMeta('zone2_garden').nextZoneId).toBe('zone3_windmill');
    expect(getZoneMeta('zone3_windmill').nextZoneId).toBe('zone4_clocktower');
    expect(getZoneMeta('zone4_clocktower').nextZoneId).toBeNull();
    expect(resolveInitialZoneFromQuery('?zone=2')).toBe('zone2_garden');
    expect(resolveInitialZoneFromQuery('?zone=windmill')).toBe('zone3_windmill');
    expect(resolveInitialZoneFromQuery('?zone=4')).toBe('zone4_clocktower');
    expect(resolveInitialZoneFromQuery('')).toBe('zone1_workbench');
  });

  it('tracks Zone II Garden Trellis latches, gate exit, and airtight courtyard walls', () => {
    let state = createZone2MilestoneState();
    let res = evaluateZone2Milestones({ activeLatches: 1, gateOpenT: 0, state });
    expect(res.events).toEqual(['latch_1']);
    state = res.state;
    res = evaluateZone2Milestones({ activeLatches: 2, gateOpenT: 0, state });
    expect(res.events).toEqual(['latch_2']);
    state = res.state;
    res = evaluateZone2Milestones({ activeLatches: 3, gateOpenT: 0.6, state });
    expect(res.events).toEqual(['gate_opened']);

    const closedSpider = { pos: new Vector3(29, 2, 0), vel: new Vector3(4, 0, 0), isSwinging: false };
    expect(enforceZone2Enclosure({ spider: closedSpider, grappleSystem: null, gateOpenT: 0 })).toBe(true);
    expect(closedSpider.pos.x).toBeCloseTo(ZONE2_ROOM_BOUNDS.maxX);
    expect(isZone2VictoryReached({ spiderPos: new Vector3(27.5, 1.0, 0), gateOpenT: 0.1 })).toBe(false);
    expect(isZone2VictoryReached({ spiderPos: new Vector3(27.5, 1.0, 0), gateOpenT: 0.8 })).toBe(true);
  });

  it('tracks Zone III Valley Windmill brakes, updraft wind forces, and high skyway shutter', () => {
    let state = createZone3MilestoneState();
    let res = evaluateZone3Milestones({ activeBrakes: 1, shutterOpenT: 0, state });
    expect(res.events).toEqual(['brake_1']);
    state = res.state;
    res = evaluateZone3Milestones({ activeBrakes: 3, shutterOpenT: 0.7, state });
    expect(res.events).toEqual(['shutter_opened']);

    const lowWallSpider = { pos: new Vector3(22, 4, 0), vel: new Vector3(3, 0, 0), isSwinging: false };
    expect(enforceZone3Enclosure({ spider: lowWallSpider, grappleSystem: null, shutterOpenT: 1 })).toBe(true);
    expect(lowWallSpider.pos.x).toBeCloseTo(ZONE3_ROOM_BOUNDS.maxX);
    expect(isZone3VictoryReached({ spiderPos: new Vector3(22.5, 30.0, 0), shutterOpenT: 0.9 })).toBe(true);

    // Updraft column lifts airborne Spider upward and drifts laterally
    const airborne = { pos: new Vector3(0, 15, 9), vel: new Vector3(0, -1, 0), grounded: false, isSwinging: false };
    const pushed = applyWindDraftForces(
      airborne,
      [{ x: 0, z: 9, radius: 4, minY: 12, maxY: 32, liftAccel: 30, driftX: 2, active: true }],
      0.1,
    );
    expect(pushed).toBe(true);
    expect(airborne.vel.y).toBeGreaterThan(-1);
    expect(airborne.vel.x).toBeGreaterThan(0);

    // Grounded Spider is unaffected by updrafts
    const grounded = { pos: new Vector3(0, 15, 9), vel: new Vector3(0, 0, 0), grounded: true, isSwinging: false };
    expect(
      applyWindDraftForces(
        grounded,
        [{ x: 0, z: 9, radius: 4, minY: 12, maxY: 32, liftAccel: 30, active: true }],
        0.1,
      ),
    ).toBe(false);
  });

  it('tracks Zone IV Clock Tower Escapement Rings, Great Bell Noon Finale, and enclosure', () => {
    let state = createZone4MilestoneState();
    let res = evaluateZone4Milestones({ activeRings: 1, bellLeverActive: false, state });
    expect(res.events).toEqual(['ring_1']);
    state = res.state;
    res = evaluateZone4Milestones({ activeRings: 2, bellLeverActive: false, state });
    expect(res.events).toEqual(['ring_2']);
    state = res.state;
    res = evaluateZone4Milestones({ activeRings: 3, bellLeverActive: false, state });
    expect(res.events).toEqual(['bell_unlocked']);
    state = res.state;
    res = evaluateZone4Milestones({ activeRings: 3, bellLeverActive: true, state });
    expect(res.events).toEqual(['noon_restored']);

    expect(isZone4VictoryReached({ noonRestored: true, finaleElapsedSec: 0.5 })).toBe(false);
    expect(isZone4VictoryReached({ noonRestored: true, finaleElapsedSec: 2.5 })).toBe(true);

    const roofSpider = { pos: new Vector3(0, 60, 0), vel: new Vector3(0, 5, 0), isSwinging: false };
    expect(enforceZone4Enclosure({ spider: roofSpider, grappleSystem: null })).toBe(true);
    expect(roofSpider.pos.y).toBeCloseTo(ZONE4_ROOM_BOUNDS.maxY);
  });

  it('persists multi-zone unlocks, best times, total spools, and total memories in SettingsStore', () => {
    const storeMap = new Map();
    const mockStorage = {
      getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
      setItem: (k, v) => storeMap.set(k, String(v)),
    };
    const store = new SettingsStore(mockStorage);
    expect(store.isZoneUnlocked('zone1_workbench')).toBe(true);
    expect(store.isZoneUnlocked('zone2_garden')).toBe(false);

    store.unlockZone('zone2_garden');
    store.recordZoneTime('zone2_garden', 84.5);
    store.markZoneEchoCollected('zone1_workbench', 'z1_spool_1');
    store.markZoneEchoCollected('zone2_garden', 'z2_spool_1');
    store.markZoneMemoryUnlocked('zone1_workbench', 'm1');
    store.markZoneMemoryUnlocked('zone4_clocktower', 'm12');
    store.markCampaignCompleted();

    const reloaded = new SettingsStore(mockStorage);
    expect(reloaded.isZoneUnlocked('zone2_garden')).toBe(true);
    expect(reloaded.getProgress().campaignCompleted).toBe(true);
    expect(reloaded.getTotalSpoolsCollected()).toBe(2);
    expect(reloaded.getTotalMemoriesUnlocked()).toBe(2);
    expect(reloaded.getProgress().zoneBestTimes.zone2_garden).toBe(84.5);
  });
});
