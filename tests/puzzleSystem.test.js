import { MeshStandardMaterial, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/render/watercolorToolkit.js', () => {
  const mat = () => new MeshStandardMaterial();
  return {
    getStorybookMaterials: () => ({
      agedBrass: mat(),
      darkIron: mat(),
      oakWood: mat(),
      windowGlass: mat(),
    }),
  };
});

import { CollisionWorld } from '../src/physics/CollisionWorld.js';
import { PuzzleSystem } from '../src/world/PuzzleSystem.js';

describe('PuzzleSystem Zone 1 contraption chain', () => {
  it('unlocks a locked casement lever when pressure plate is weighted and opens hinged gate', () => {
    const scene = new Scene();
    const collisionWorld = new CollisionWorld();
    // Floor under the physics block
    collisionWorld.addBox({
      minX: -10,
      maxX: 30,
      minY: -1,
      maxY: 0,
      minZ: -10,
      maxZ: 10,
      climbable: true,
    });

    const puzzles = new PuzzleSystem(scene, collisionWorld);
    const plate = puzzles.addPressurePlate({ x: 5, y: 0, z: 0, width: 1.6, mode: 'momentary' });
    const weight = puzzles.addPhysicsBlock({ x: 0, y: 0.35, z: 0, size: 0.6 });
    const gate = puzzles.addMovingGate({
      x: 12,
      y: 4,
      z: 0,
      w: 0.2,
      h: 4,
      d: 4,
      openMode: 'hinge',
      openDuration: 0.5,
    });
    const lever = puzzles.addPullLever({
      x: 10,
      y: 5,
      z: -2,
      targets: [gate],
      locked: true,
      unlockSources: [plate],
      lockDuration: 0.3,
    });

    const farSpider = new Vector3(-5, 0.2, 0);

    // Initially locked; pulling lever does not activate it
    puzzles.update(0.1, farSpider);
    expect(plate.active).toBe(false);
    expect(lever.locked).toBe(true);
    expect(gate.openT).toBe(0);

    // Move brass gram weight onto the pressure plate
    weight.pos.set(5, 0.35, 0);
    weight.mesh.position.copy(weight.pos);
    for (let i = 0; i < 10; i++) {
      puzzles.update(0.05, farSpider);
    }
    expect(plate.active).toBe(true);
    expect(lever.locked).toBe(false);

    // Activate lever -> hinged casement gate swings open
    lever.active = true;
    for (let i = 0; i < 20; i++) {
      puzzles.update(0.05, farSpider);
    }
    expect(gate.openT).toBeGreaterThanOrEqual(0.95);
    expect(gate.pivot.rotation.y).toBeGreaterThan(1.4);

    // Reset restores locked lever and closed gate
    puzzles.reset();
    expect(lever.active).toBe(false);
    expect(lever.locked).toBe(true);
    expect(gate.openT).toBe(0);
    expect(gate.pivot.rotation.y).toBeCloseTo(0);
  });

  it('tracks Memory Echoes collection and resets cleanly', () => {
    const scene = new Scene();
    const collisionWorld = new CollisionWorld();
    const puzzles = new PuzzleSystem(scene, collisionWorld);
    const onCollect = vi.fn();
    puzzles.onCollect = onCollect;

    puzzles.addCollectible({ x: 1, y: 1, z: 1, id: 'z1_echo_0' });
    puzzles.addCollectible({ x: 6, y: 1, z: 1, id: 'z1_echo_1' });

    puzzles.update(0.05, new Vector3(1, 1, 1));
    expect(puzzles.collectedCount).toBe(1);
    expect(onCollect).toHaveBeenCalledWith(1, 2, expect.objectContaining({ id: 'z1_echo_0' }));

    puzzles.reset();
    expect(puzzles.collectedCount).toBe(0);
  });
});
