import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BoxGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { batchStaticGeometry } from '../src/render/staticBatcher.js';
import {
  AVAILABLE_HERO_MODELS,
  isHeroModelAvailable,
  normalizeHeroModelPath,
} from '../src/world/heroModelManifest.js';

const PUBLIC_DIR = resolve(process.cwd(), 'public');
const WATERCOLOR_DIR = resolve(PUBLIC_DIR, 'assets', 'watercolor');
const MODELS_DIR = resolve(PUBLIC_DIR, 'assets', 'models');

function parseGlbBuffer(buffer) {
  const loader = new GLTFLoader();
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  return new Promise((resolvePromise, rejectPromise) => {
    loader.parse(arrayBuffer, '', resolvePromise, rejectPromise);
  });
}

describe('Sprint 3 Asset & Hero GLB Pipeline', () => {
  it('ships all 11 watercolor textures as valid WebP files under 1.2 MB total with zero raw PNGs', () => {
    const files = readdirSync(WATERCOLOR_DIR).sort();
    const pngs = files.filter((name) => name.toLowerCase().endsWith('.png'));
    const webps = files.filter((name) => name.toLowerCase().endsWith('.webp'));

    expect(pngs).toEqual([]);
    expect(webps.length).toBe(11);

    let totalBytes = 0;
    for (const file of webps) {
      const fullPath = resolve(WATERCOLOR_DIR, file);
      const buf = readFileSync(fullPath);
      totalBytes += statSync(fullPath).size;
      // RIFF....WEBP container header
      expect(buf.toString('ascii', 0, 4)).toBe('RIFF');
      expect(buf.toString('ascii', 8, 12)).toBe('WEBP');
    }
    expect(totalBytes).toBeLessThan(1200 * 1024);
  });

  it('keeps heroModelManifest strictly synchronized with binary GLB files on disk', () => {
    expect(AVAILABLE_HERO_MODELS.size).toBe(7);
    expect(isHeroModelAvailable('zone1/balance_scale.glb')).toBe(true);
    expect(isHeroModelAvailable('/zone1/mantel_clock.glb')).toBe(true);
    expect(isHeroModelAvailable('zone1/pocket_watch.glb')).toBe(true);
    expect(isHeroModelAvailable('zone1/gooseneck_lamp.glb')).toBe(true);
    expect(isHeroModelAvailable('zone1/teacup_saucer.glb')).toBe(true);
    expect(isHeroModelAvailable('zone1/magnifying_glass.glb')).toBe(true);
    expect(isHeroModelAvailable('zone1/brass_calipers.glb')).toBe(true);
    expect(isHeroModelAvailable('zone1/nonexistent_prop.glb')).toBe(false);
    expect(normalizeHeroModelPath('/zone1/balance_scale.glb')).toBe('zone1/balance_scale.glb');

    for (const relPath of AVAILABLE_HERO_MODELS) {
      const fullPath = resolve(MODELS_DIR, relPath);
      expect(existsSync(fullPath)).toBe(true);
      const buf = readFileSync(fullPath);
      expect(buf.toString('ascii', 0, 4)).toBe('glTF');
    }
  });

  it('parses balance_scale.glb and mantel_clock.glb via GLTFLoader with expected rig nodes', async () => {
    const scaleBuf = readFileSync(resolve(MODELS_DIR, 'zone1', 'balance_scale.glb'));
    const scaleGltf = await parseGlbBuffer(scaleBuf);
    expect(scaleGltf.scene).toBeDefined();
    expect(scaleGltf.scene.getObjectByName('BalanceScaleBeamPivot')).toBeDefined();
    expect(scaleGltf.scene.getObjectByName('BalanceScaleNorthPan')).toBeDefined();
    expect(scaleGltf.scene.getObjectByName('BalanceScaleSouthPan')).toBeDefined();

    const clockBuf = readFileSync(resolve(MODELS_DIR, 'zone1', 'mantel_clock.glb'));
    const clockGltf = await parseGlbBuffer(clockBuf);
    expect(clockGltf.scene).toBeDefined();
    let meshCount = 0;
    clockGltf.scene.traverse((child) => {
      if (child.isMesh) meshCount += 1;
    });
    expect(meshCount).toBeGreaterThanOrEqual(10);
  });

  it('batches static meshes and InkEdges by material while leaving excluded dynamic objects untouched', () => {
    const root = new Group();
    const decorGroup = new Group();
    const sharedMat = new MeshStandardMaterial({ color: 0xccaa88 });
    const inkMat = new LineBasicMaterial({ color: 0x332211 });
    const cameraOccluders = [];

    for (let idx = 0; idx < 4; idx++) {
      const mesh = new Mesh(new BoxGeometry(1, 1, 1), sharedMat);
      mesh.position.set(idx * 2, 0, 0);
      mesh.add(new LineSegments(new EdgesGeometry(mesh.geometry), inkMat));
      root.add(mesh);
      cameraOccluders.push(mesh);
    }

    const dynamicMesh = new Mesh(new BoxGeometry(1, 1, 1), sharedMat);
    dynamicMesh.position.set(0, 5, 0);
    root.add(dynamicMesh);

    const stats = batchStaticGeometry({
      root,
      decorGroup,
      cameraOccluders,
      excludedObjects: [dynamicMesh],
    });

    expect(stats.mergedMeshCount).toBe(4);
    expect(stats.mergedLineCount).toBe(4);
    expect(stats.batchesCreated).toBe(2);
    expect(dynamicMesh.parent).toBe(root);
    // 4 individual occluders replaced by 1 single batched occluder mesh
    expect(cameraOccluders.length).toBe(1);
    expect(cameraOccluders[0].name).toMatch(/^StaticBatch_/);
  });
});
