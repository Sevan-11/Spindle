import { BoxGeometry, Mesh, MeshBasicMaterial, Vector3 } from 'three';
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

  it('raycasts rotated oriented boxes (OBBs) with transformed world normals', () => {
    const world = new CollisionWorld();
    const rampMesh = new Mesh(new BoxGeometry(2, 0.4, 2), new MeshBasicMaterial());
    rampMesh.position.set(0, 2, 0);
    rampMesh.rotation.z = Math.PI / 6;
    world.addOrientedBox(rampMesh, {
      halfW: 1,
      halfH: 0.2,
      halfD: 1,
      climbable: true,
      surfaceMaterial: 'leather',
    });

    const hit = world.raycastBoxes(new Vector3(0, 5, 0), new Vector3(0, -1, 0), 10);
    expect(hit).not.toBeNull();
    expect(hit.surfaceMaterial).toBe('leather');
    expect(hit.normal.y).toBeCloseTo(Math.cos(Math.PI / 6), 2);
    expect(Math.abs(hit.normal.x)).toBeCloseTo(Math.sin(Math.PI / 6), 2);
  });

  it('rotates gears, detects hub/rim/spoke footing, and evaluates silk bridge sag', () => {
    const world = new CollisionWorld();
    const gearMesh = new Mesh();
    const gear = world.addGear({
      cx: 0,
      cz: 0,
      topY: 3.0,
      bottomY: 2.6,
      hubRadius: 0.6,
      innerRimRadius: 1.6,
      tipRadius: 2.0,
      spokeCount: 4,
      spokeHalfWidth: 0.2,
      angle: 0,
      angularVelocity: 1.5,
      mesh: gearMesh,
    });

    expect(world.isPointOnGear(gear, 0.1, 0.1)).toBe(true);
    expect(world.isPointOnGear(gear, 1.8, 0)).toBe(true);
    expect(world.isPointOnGear(gear, 3.5, 0)).toBe(false);

    world.stepGears(0.5);
    expect(gear.angle).toBeCloseTo(0.75, 5);
    expect(gearMesh.rotation.y).toBeCloseTo(0.75, 5);

    const bridge = {
      start: new Vector3(0, 4, 0),
      end: new Vector3(4, 4, 0),
      sag: 0.5,
      thickness: 0.15,
      active: true,
      progress: 1,
    };
    world.silkBridges.push(bridge);
    const mid = world.evaluateSilkPoint(bridge, 0.5);
    expect(mid.x).toBeCloseTo(2, 5);
    expect(mid.y).toBeCloseTo(3.5, 5);

    const sup = world.findSupport(2, 3.6, 0, 0.15, 0.4, 0.5);
    expect(sup).not.toBeNull();
    expect(sup.type).toBe('silk');
    expect(sup.y).toBeCloseTo(3.5, 2);
  });

  it('no longer carries removed Clock Tower Stratum 1 hazards', () => {
    const world = new CollisionWorld();
    expect('pendulumHazard' in world).toBe(false);
    expect('belfryNorthParapet' in world).toBe(false);
    expect('checkPendulumHit' in world).toBe(false);
  });
});
