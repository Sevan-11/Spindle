import {
  BoxGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CameraOcclusionFader } from '../src/camera/CameraOcclusionFader.js';
import { CollisionWorld } from '../src/physics/CollisionWorld.js';

describe('Exact CollisionWorld primitives (cylinders & triangle-exact mesh colliders)', () => {
  it('eliminates square air-ledge corners on analytical tapered cylinders', () => {
    const world = new CollisionWorld();
    world.addCylinder({
      cx: 0,
      cz: 0,
      minY: 0,
      maxY: 4,
      rBot: 1.0,
      rTop: 2.0,
      climbable: true,
      surfaceMaterial: 'stone',
    });

    // Inside circular top cap -> solid hit
    const inside = world.findSupport(1.2, 4.1, 1.2, 0.1, 0.4, 0.5); // dist = 1.697 <= 2.1
    expect(inside).not.toBeNull();
    expect(inside.type).toBe('cylinder');
    expect(inside.y).toBe(4);

    // At old square AABB corner (1.7, 1.7) -> dist = 2.40 > 2.1 -> ZERO invisible air ledge!
    const cornerMiss = world.findSupport(1.7, 4.1, 1.7, 0.1, 0.4, 0.5);
    expect(cornerMiss).toBeNull();

    // Horizontal ray hits exact tapered side (at y=2, r=1.5) with downward-sloped outward normal
    const sideHit = world.raycastBoxes(new Vector3(5, 2, 0), new Vector3(-1, 0, 0), 10);
    expect(sideHit).not.toBeNull();
    expect(sideHit.type).toBe('cylinder');
    expect(sideHit.point.x).toBeCloseTo(1.5, 2);
    expect(sideHit.normal.x).toBeGreaterThan(0.9);
    expect(sideHit.normal.y).toBeLessThan(0); // tapered outward normal tilts slightly downward

    // Radial push-out resolves against radiusAtY(y) = 1.25 at y = 1.0
    const pos = new Vector3(1.1, 1.0, 0);
    world.resolveHorizontalCollisions(pos, 0.2);
    expect(pos.x).toBeCloseTo(1.45, 2);
  });

  it('derives triangle-exact collision from visible meshes even if mesh.raycast is muted', () => {
    const world = new CollisionWorld();
    const prop = new Group();
    // L-shaped prop: left pillar at x=-2..0, bottom slab at y=0..1, x=-2..2 (upper-right x=0.5..2, y=1..4 is empty air!)
    const pillar = new Mesh(new BoxGeometry(2, 4, 2), new MeshStandardMaterial());
    pillar.position.set(-1, 2, 0);
    pillar.raycast = () => {}; // Simulate legacy raycast-muted prop
    const base = new Mesh(new BoxGeometry(4, 1, 2), new MeshStandardMaterial());
    base.position.set(0, 0.5, 0);
    base.raycast = () => {};
    prop.add(pillar, base);

    const entry = world.addMeshCollider(prop, { climbable: true, surfaceMaterial: 'brass' });

    // Standing over the pillar hits y = 4.0
    const pillarHit = world.findSupport(-1, 4.1, 0, 0.05, 0.4, 0.5);
    expect(pillarHit).not.toBeNull();
    expect(pillarHit.type).toBe('mesh');
    expect(pillarHit.y).toBeCloseTo(4.0, 2);

    // Standing over empty air inside the prop's Box3 (x = 1.2, y = 4.1) MUST miss!
    const airMiss = world.findSupport(1.2, 4.1, 0, 0.05, 0.4, 0.5);
    expect(airMiss).toBeNull();

    // Horizontal push-out pushes cleanly out of the pillar wall
    const pos = new Vector3(0.05, 2.5, 0);
    world.resolveHorizontalCollisions(pos, 0.2);
    expect(pos.x).toBeGreaterThanOrEqual(0.19);

    // Swapping child mesh & calling refreshMeshCollider updates exact bounds
    const cap = new Mesh(new BoxGeometry(2, 1, 2), new MeshStandardMaterial());
    cap.position.set(1, 3.5, 0);
    prop.add(cap);
    world.refreshMeshCollider(entry);
    const swappedHit = world.findSupport(1, 4.1, 0, 0.05, 0.4, 0.5);
    expect(swappedHit).not.toBeNull();
    expect(swappedHit.y).toBeCloseTo(4.0, 2);
  });
});

describe('CameraOcclusionFader', () => {
  it('fades only blocking meshes without mutating shared materials, fades ink lines, skips floor, and restores cleanly', () => {
    const root = new Group();
    const sharedMat = new MeshStandardMaterial({ color: 0x8b6238, opacity: 1, transparent: false });
    const disposeSpy = vi.fn();
    const origClone = sharedMat.clone.bind(sharedMat);
    sharedMat.clone = () => {
      const c = origClone();
      c.dispose = disposeSpy;
      return c;
    };

    const blocker = new Mesh(new BoxGeometry(2, 4, 0.6), sharedMat);
    blocker.position.set(0, 2, 2.5);
    blocker.updateMatrixWorld(true);
    const inkLine = new LineSegments(
      new EdgesGeometry(blocker.geometry),
      new LineBasicMaterial({ color: 0x000000, opacity: 0.32, transparent: true }),
    );
    blocker.add(inkLine);

    const sibling = new Mesh(new BoxGeometry(2, 4, 0.6), sharedMat);
    sibling.position.set(8, 2, 2.5);
    sibling.updateMatrixWorld(true);

    const floor = new Mesh(new BoxGeometry(30, 0.4, 30), sharedMat);
    floor.position.set(0, -0.2, 0);
    floor.updateMatrixWorld(true);

    root.add(blocker, sibling, floor);

    const fader = new CameraOcclusionFader({ fadeOpacity: 0.18 });
    fader.setRoot(root);

    const camPos = new Vector3(0, 2.0, 6.0);
    const spiderCenter = new Vector3(0, 0.5, 0.0);
    const rightVec = new Vector3(1, 0, 0);

    // Step several frames while blocked
    for (let i = 0; i < 20; i++) {
      fader.update(0.05, camPos, spiderCenter, rightVec);
    }

    expect(fader.fadedCount).toBe(1);
    expect(blocker.material).not.toBe(sharedMat);
    expect(blocker.material.transparent).toBe(true);
    expect(blocker.material.opacity).toBeLessThan(0.25);
    expect(inkLine.material.opacity).toBeLessThan(0.12);
    // Shared material & sibling stay 100% crisp and untouched
    expect(sibling.material).toBe(sharedMat);
    expect(sharedMat.opacity).toBe(1);
    expect(sharedMat.transparent).toBe(false);
    // Floor beneath Spindle is never faded
    expect(floor.material).toBe(sharedMat);

    // Move camera clear of blocker -> restores original material reference & disposes clone
    const clearCam = new Vector3(0, 2.0, 1.5);
    for (let i = 0; i < 30; i++) {
      fader.update(0.05, clearCam, spiderCenter, rightVec);
    }
    expect(fader.fadedCount).toBe(0);
    expect(blocker.material).toBe(sharedMat);
    expect(inkLine.material.opacity).toBeCloseTo(0.32, 3);
    expect(disposeSpy).toHaveBeenCalledTimes(1);
  });
});
