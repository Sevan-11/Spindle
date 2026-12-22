import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/physics/CollisionWorld.js';

describe('CollisionWorld spatial queries and clean API', () => {
  it('finds climbable AABB support via spatial hash', () => {
    const world = new CollisionWorld();
    world.addBox({
      minX: -5,
      maxX: 5,
      minY: -1,
      maxY: 0,
      minZ: -5,
      maxZ: 5,
      climbable: true,
      surfaceMaterial: 'wood',
    });

    const hit = world.findSupport(0, 0.1, 0, 0.15, 0.4, 0.5);
    expect(hit).not.toBeNull();
    expect(hit.type).toBe('box');
    expect(hit.y).toBe(0);
    expect(hit.surfaceMaterial).toBe('wood');

    const miss = world.findSupport(20, 0.1, 20, 0.15, 0.4, 0.5);
    expect(miss).toBeNull();
  });

  it('pushes spider out of solid horizontal walls and clamps shaft bounds', () => {
    const world = new CollisionWorld();
    world.addBox({
      minX: 2,
      maxX: 4,
      minY: 0,
      maxY: 5,
      minZ: -2,
      maxZ: 2,
      climbable: true,
    });

    const pos = new Vector3(1.9, 1.0, 0);
    world.resolveHorizontalCollisions(pos, 0.2, 0.25);
    expect(pos.x).toBeLessThanOrEqual(1.81);
  });

  it('no longer carries removed Clock Tower Stratum 1 hazards', () => {
    const world = new CollisionWorld();
    expect('pendulumHazard' in world).toBe(false);
    expect('belfryNorthParapet' in world).toBe(false);
    expect('checkPendulumHit' in world).toBe(false);
  });
});
