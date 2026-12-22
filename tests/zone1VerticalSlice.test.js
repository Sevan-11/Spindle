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

describe('Zone 1 Vertical Slice End-to-End Playthrough', () => {
  it('completes the full Echoes -> Balance Scale -> Casement Lever -> Sunlit Sill Victory loop and resets cleanly', () => {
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
    const echoPositions = [
      new Vector3(-13.8, 0.85, 1.2),
      new Vector3(-1.4, 15.8, -5.0),
      new Vector3(5.2, -1.6, 5.2),
    ];
    echoPositions.forEach((pos, idx) =>
      puzzle.addCollectible({ x: pos.x, y: pos.y, z: pos.z, id: `zone1_echo_${idx}` }),
    );

    const gramWeight = puzzle.addPhysicsBlock({ x: 14.5, y: 0.4, z: 6.4, size: 0.68 });
    const scalePlate = puzzle.addPressurePlate({
      x: 19.5,
      y: 0,
      z: 6.45,
      width: 1.6,
      mode: 'momentary',
    });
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

    // 1. Collect all 3 Memory Echoes
    for (const pos of echoPositions) {
      puzzle.update(0.05, pos, null);
    }
    expect(puzzle.collectedCount).toBe(3);

    const leverPullTarget = {
      type: 'lever',
      ref: casementLever,
      point: new Vector3(30.5, 17.5, -2.0),
    };

    // 2. Pulling the locked Casement Lever before balancing the scale triggers jam feedback and keeps the gate shut
    expect(puzzle.triggerPull(leverPullTarget, new Vector3(29, 17.5, -2))).toBe(true);
    expect(casementLever.jamTimer).toBeGreaterThan(0);
    puzzle.update(0.05, new Vector3(29, 17.5, -2), null);
    expect(casementLever.locked).toBe(true);
    expect(casementLever.active).toBe(false);
    expect(casementGate.openT).toBe(0);

    // 3. Place the brass Gram Weight onto the Apothecary Balance Scale south pan
    gramWeight.pos.set(19.5, 0.35, 6.45);
    gramWeight.mesh.position.copy(gramWeight.pos);
    for (let frame = 0; frame < 12; frame++) {
      puzzle.update(0.05, new Vector3(18, 0.4, 6.45), null);
    }
    expect(scalePlate.active).toBe(true);
    expect(casementLever.locked).toBe(false);

    let step = evaluateZone1Milestones({
      scalePlateActive: scalePlate.active,
      casementLeverActive: casementLever.active,
      casementOpenT: casementGate.openT,
      state: milestoneState,
    });
    milestoneState = step.state;
    expect(step.events).toEqual(['lock_retracted']);

    // 4. Pull the unlocked Casement Lever and step simulation until the window opens
    expect(puzzle.triggerPull(leverPullTarget, new Vector3(29, 17.5, -2))).toBe(true);
    expect(casementLever.active).toBe(true);
    for (let frame = 0; frame < 40; frame++) {
      puzzle.update(0.05, new Vector3(29, 17.5, -2), null);
    }
    expect(casementGate.openT).toBeGreaterThan(0.95);

    step = evaluateZone1Milestones({
      scalePlateActive: scalePlate.active,
      casementLeverActive: casementLever.active,
      casementOpenT: casementGate.openT,
      state: milestoneState,
    });
    milestoneState = step.state;
    expect(step.events).toEqual(['window_opened']);
    expect(milestoneState.windowOpened).toBe(true);

    // 5. Step Spindle out onto the sunlit exterior window sill -> Victory triggers & boundary clamps safely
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
    expect(mockSpider.grounded).toBe(true);
    expect(mockSpider.pos.x).toBeCloseTo(32.6, 1);

    // 6. Reset cleanly for Explore Again
    puzzle.reset();
    expect(puzzle.collectedCount).toBe(0);
    expect(scalePlate.active).toBe(false);
    expect(casementLever.locked).toBe(true);
    expect(casementGate.openT).toBe(0);
  });
});
