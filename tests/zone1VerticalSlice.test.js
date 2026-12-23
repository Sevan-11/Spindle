import { MeshStandardMaterial, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CollisionWorld } from '../src/physics/CollisionWorld.js';
import {
  clampExteriorWindowBoundary,
  createZone1MilestoneState,
  evaluateZone1Milestones,
  isZone1VictoryReached,
} from '../src/world/zone1Logic.js';

vi.mock('../src/render/watercolorToolkit.js', () => {
  const mat = () => new MeshStandardMaterial();
  return {
    getStorybookMaterials: () => ({
      oakWood: mat(),
      cedarWood: mat(),
      agedBrass: mat(),
      darkIron: mat(),
      windowGlass: mat(),
    }),
  };
});

import { PuzzleSystem } from '../src/world/PuzzleSystem.js';

describe('Zone 1 Vertical Slice v0.6 — 3-Wing Contraption Chain & 10 Golden Spools', () => {
  it('requires all 3 Wing contraptions (3 mandatory Story Memories + 3 Brass Weights) to tip the Balance Scale 1/3 -> 2/3 -> 3/3 and tracks 10 Golden Silk Spools', () => {
    const scene = new Scene();
    const world = new CollisionWorld();
    world.addBox({
      minX: -35,
      maxX: 40,
      minY: -1,
      maxY: 0,
      minZ: -20,
      maxZ: 20,
      climbable: true,
    });

    const puzzle = new PuzzleSystem(scene, world);
    const memoriesTriggered = [];

    // 10 Hidden Golden Silk Spools
    for (let idx = 0; idx < 10; idx++) {
      puzzle.addCollectible({ x: -10 + idx * 2, y: 1.0, z: 2.0, id: `z1_spool_${idx}`, style: 'spool' });
    }
    expect(puzzle.collectibles.length).toBe(10);
    expect(puzzle.collectibles[0].style).toBe('spool');

    // 3-Weight Apothecary Balance Scale (circular brass liner, Spindle's own tiny body cannot fake it)
    const scalePlate = puzzle.addPressurePlate({
      x: 19.5,
      y: 0,
      z: 6.45,
      width: 1.88,
      shape: 'circle',
      mode: 'momentary',
      requiredBlocks: 3,
      allowSpiderWeight: false,
    });

    // 3 Held Brass Counterweights released by 3 one-shot Wing Levers
    const weights = [0, 1, 2].map((idx) =>
      puzzle.addPhysicsBlock({
        x: idx * 5,
        y: 5 + idx * 4,
        z: 0,
        size: 0.56,
        held: true,
        releasePos: new Vector3(14 + idx, 0.5, 6.45),
        releaseVel: new Vector3(0, 0, 0),
        releasedRespawnPos: new Vector3(14 + idx, 0.5, 6.45),
      }),
    );

    const wingLevers = ['drawer', 'clock', 'lamp'].map((wing, idx) =>
      puzzle.addPullLever({
        x: idx * 5,
        y: 5 + idx * 4,
        z: 1,
        oneShot: true,
        onActivate: () => {
          weights[idx].release();
          memoriesTriggered.push(wing);
        },
      }),
    );

    const casementGate = puzzle.addMovingGate({
      x: 31.0,
      y: 12.0,
      z: -3.0,
      w: 0.3,
      h: 6.0,
      d: 4.0,
      openMode: 'hinge',
      openDuration: 0.6,
    });
    const casementLever = puzzle.addPullLever({
      x: 30.5,
      y: 17.5,
      z: -2.0,
      targets: [casementGate],
      locked: true,
      unlockSources: [scalePlate],
      lockDuration: 0.3,
    });

    let milestoneState = createZone1MilestoneState();
    const sillTopY = 7.4;

    // 1. Standing on the scale pan as Spindle does NOT tip the 3-weight scale
    puzzle.update(0.05, new Vector3(19.5, 0.2, 6.45), null);
    expect(scalePlate.active).toBe(false);
    expect(scalePlate.activeBlockCount).toBe(0);
    expect(scalePlate.progress).toBe(0);

    // 2. Pulling Wing 1 (Drawer) -> Memory I triggers, Weight #1 seats -> progress = 1/3, still locked
    puzzle.triggerPull(
      { type: 'lever', ref: wingLevers[0], point: wingLevers[0].pos },
      new Vector3(0, 5, 2),
    );
    expect(memoriesTriggered).toEqual(['drawer']);
    expect(weights[0].held).toBe(false);
    weights[0].pos.set(19.5, 0.3, 6.45);
    for (let f = 0; f < 6; f++) puzzle.update(0.05, new Vector3(16, 0.4, 6.45), null);
    expect(scalePlate.activeBlockCount).toBe(1);
    expect(scalePlate.progress).toBeCloseTo(1 / 3, 2);
    expect(scalePlate.active).toBe(false);
    expect(casementLever.locked).toBe(true);

    let step = evaluateZone1Milestones({
      scalePlateActive: scalePlate.active,
      scaleWeightCount: scalePlate.activeBlockCount,
      requiredWeights: 3,
      casementLeverActive: casementLever.active,
      casementOpenT: casementGate.openT,
      state: milestoneState,
    });
    milestoneState = step.state;
    expect(step.events).toEqual(['weight_1']);

    // 3. Pulling Wing 2 (Mantel Clock) -> Memory II triggers, Weight #2 seats -> progress = 2/3, still locked
    puzzle.triggerPull(
      { type: 'lever', ref: wingLevers[1], point: wingLevers[1].pos },
      new Vector3(5, 9, 2),
    );
    expect(memoriesTriggered).toEqual(['drawer', 'clock']);
    weights[1].pos.set(19.3, 0.3, 6.6);
    for (let f = 0; f < 6; f++) puzzle.update(0.05, new Vector3(16, 0.4, 6.45), null);
    expect(scalePlate.activeBlockCount).toBe(2);
    expect(scalePlate.progress).toBeCloseTo(2 / 3, 2);
    expect(scalePlate.active).toBe(false);

    step = evaluateZone1Milestones({
      scalePlateActive: scalePlate.active,
      scaleWeightCount: scalePlate.activeBlockCount,
      requiredWeights: 3,
      casementLeverActive: casementLever.active,
      casementOpenT: casementGate.openT,
      state: milestoneState,
    });
    milestoneState = step.state;
    expect(step.events).toEqual(['weight_2']);

    // 4. Pulling Wing 3 (Gooseneck Lamp) -> Memory III triggers, Weight #3 seats -> 3/3 SCALE BALANCED!
    puzzle.triggerPull(
      { type: 'lever', ref: wingLevers[2], point: wingLevers[2].pos },
      new Vector3(10, 13, 2),
    );
    expect(memoriesTriggered).toEqual(['drawer', 'clock', 'lamp']);
    weights[2].pos.set(19.7, 0.3, 6.3);
    for (let f = 0; f < 10; f++) puzzle.update(0.05, new Vector3(16, 0.4, 6.45), null);
    expect(scalePlate.activeBlockCount).toBe(3);
    expect(scalePlate.progress).toBe(1);
    expect(scalePlate.active).toBe(true);
    expect(casementLever.locked).toBe(false);

    step = evaluateZone1Milestones({
      scalePlateActive: scalePlate.active,
      scaleWeightCount: scalePlate.activeBlockCount,
      requiredWeights: 3,
      casementLeverActive: casementLever.active,
      casementOpenT: casementGate.openT,
      state: milestoneState,
    });
    milestoneState = step.state;
    expect(step.events).toEqual(['lock_retracted']);
    expect(milestoneState.scaleUnlocked).toBe(true);

    // 5. Pull unlocked Casement Lever -> Window opens -> Step onto sunlit sill -> Victory!
    puzzle.triggerPull(
      { type: 'lever', ref: casementLever, point: casementLever.pos },
      new Vector3(29, 17.5, -2),
    );
    for (let f = 0; f < 40; f++) puzzle.update(0.05, new Vector3(29, 17.5, -2), null);
    expect(casementGate.openT).toBeGreaterThan(0.95);

    const spiderPos = new Vector3(32.5, sillTopY + 0.1, 0);
    expect(
      isZone1VictoryReached({ spiderPos, casementOpenT: casementGate.openT, sillTopY }),
    ).toBe(true);

    const mockSpider = {
      pos: new Vector3(36.0, sillTopY - 2.0, 0),
      vel: new Vector3(4, -3, 0),
      surfaceNormal: new Vector3(0, 1, 0),
      grounded: false,
      isSwinging: false,
    };
    expect(clampExteriorWindowBoundary({ spider: mockSpider, sillTopY })).toBe(true);
    expect(mockSpider.pos.x).toBeCloseTo(32.6, 1);

    // 6. Collect all 10 Golden Silk Spools & verify full clean reset
    for (let idx = 0; idx < 10; idx++) {
      puzzle.update(0.05, new Vector3(-10 + idx * 2, 1.0, 2.0), null);
    }
    expect(puzzle.collectedCount).toBe(10);

    puzzle.reset();
    expect(puzzle.collectedCount).toBe(0);
    expect(scalePlate.active).toBe(false);
    expect(scalePlate.activeBlockCount).toBe(0);
    expect(weights.every((w) => w.held)).toBe(true);
    expect(casementLever.locked).toBe(true);
    expect(casementGate.openT).toBe(0);
  });
});
