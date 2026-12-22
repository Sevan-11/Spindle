import { LineSegments, Mesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function isExcluded(obj, excludedSet) {
  let cursor = obj;
  while (cursor) {
    if (excludedSet.has(cursor) || cursor.userData?.isMovingSurface) {
      return true;
    }
    cursor = cursor.parent;
  }
  return false;
}

function normalizeMeshGeometry(mesh) {
  const src = mesh.geometry;
  if (!src || !src.attributes || !src.attributes.position) return null;
  const geo = src.index ? src.toNonIndexed() : src.clone();
  // Strip uncommon extra attributes (e.g. color/tangent) so every geometry in the same material batch matches
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  geo.applyMatrix4(mesh.matrixWorld);
  return geo;
}

function normalizeLineGeometry(lineSeg) {
  const src = lineSeg.geometry;
  if (!src || !src.attributes || !src.attributes.position) return null;
  const geo = src.index ? src.toNonIndexed() : src.clone();
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position') {
      geo.deleteAttribute(attrName);
    }
  }
  geo.applyMatrix4(lineSeg.matrixWorld);
  return geo;
}

/**
 * Merges static meshes (grouped by material, UV presence, camera-occlusion flag, and renderOrder)
 * and static InkEdges LineSegments (grouped by material) to slash WebGL draw calls on mobile
 * without altering physics colliders, camera occlusion, or dynamic/animated objects.
 */
export function batchStaticGeometry({
  root,
  decorGroup,
  excludedObjects = [],
  cameraOccluders = null,
}) {
  const excludedSet = new Set(excludedObjects.filter(Boolean));
  const occluderSet = new Set(cameraOccluders || []);
  const meshBuckets = new Map();
  const lineBuckets = new Map();

  const containers = [root, decorGroup].filter(Boolean);
  for (const container of containers) {
    container.updateMatrixWorld(true);
  }

  for (const container of containers) {
    container.traverse((obj) => {
      if (!obj.visible || isExcluded(obj, excludedSet)) return;

      if (obj.isLineSegments && obj.material && !Array.isArray(obj.material)) {
        const key = obj.material.uuid;
        let bucket = lineBuckets.get(key);
        if (!bucket) {
          bucket = { material: obj.material, items: [] };
          lineBuckets.set(key, bucket);
        }
        bucket.items.push(obj);
        return;
      }

      if (
        obj.isMesh &&
        !obj.isInstancedMesh &&
        !obj.isSkinnedMesh &&
        obj.material &&
        !Array.isArray(obj.material) &&
        !obj.material.isShaderMaterial
      ) {
        const hasUv = Boolean(obj.geometry?.attributes?.uv);
        const isOccluder = occluderSet.has(obj);
        const noOcc = Boolean(obj.userData?.noCameraOcclude);
        const key = `${obj.material.uuid}|${hasUv ? 'uv' : 'nouv'}|${isOccluder ? 'occ' : 'noocc'}|${noOcc ? 'skip' : 'hit'}|${obj.renderOrder}`;
        let bucket = meshBuckets.get(key);
        if (!bucket) {
          bucket = {
            material: obj.material,
            isOccluder,
            noCameraOcclude: noOcc,
            renderOrder: obj.renderOrder,
            items: [],
          };
          meshBuckets.set(key, bucket);
        }
        bucket.items.push(obj);
      }
    });
  }

  let mergedMeshCount = 0;
  let mergedLineCount = 0;
  let batchesCreated = 0;
  const removedOccluders = new Set();

  for (const bucket of meshBuckets.values()) {
    if (bucket.items.length < 2) continue;
    const geos = [];
    const accepted = [];
    for (const mesh of bucket.items) {
      const geo = normalizeMeshGeometry(mesh);
      if (geo) {
        geos.push(geo);
        accepted.push(mesh);
      }
    }
    if (geos.length < 2) {
      for (const geo of geos) geo.dispose();
      continue;
    }

    const merged = mergeGeometries(geos, false);
    for (const geo of geos) geo.dispose();
    if (!merged) continue;

    const batchMesh = new Mesh(merged, bucket.material);
    batchMesh.name = `StaticBatch_${bucket.material.name || bucket.material.uuid.slice(0, 6)}`;
    batchMesh.renderOrder = bucket.renderOrder;
    batchMesh.matrixAutoUpdate = false;
    batchMesh.updateMatrix();
    if (bucket.noCameraOcclude) {
      batchMesh.userData.noCameraOcclude = true;
      batchMesh.raycast = () => {};
    }

    const targetParent = bucket.isOccluder ? root : decorGroup || root;
    targetParent.add(batchMesh);
    if (bucket.isOccluder && cameraOccluders) {
      cameraOccluders.push(batchMesh);
    }

    for (const mesh of accepted) {
      if (mesh.parent) mesh.parent.remove(mesh);
      if (bucket.isOccluder) removedOccluders.add(mesh);
    }
    mergedMeshCount += accepted.length;
    batchesCreated += 1;
  }

  for (const bucket of lineBuckets.values()) {
    if (bucket.items.length < 2) continue;
    const geos = [];
    const accepted = [];
    for (const line of bucket.items) {
      const geo = normalizeLineGeometry(line);
      if (geo) {
        geos.push(geo);
        accepted.push(line);
      }
    }
    if (geos.length < 2) {
      for (const geo of geos) geo.dispose();
      continue;
    }

    const merged = mergeGeometries(geos, false);
    for (const geo of geos) geo.dispose();
    if (!merged) continue;

    const batchLines = new LineSegments(merged, bucket.material);
    batchLines.name = 'StaticInkEdgesBatch';
    batchLines.userData.noCameraOcclude = true;
    batchLines.raycast = () => {};
    batchLines.matrixAutoUpdate = false;
    batchLines.updateMatrix();
    (decorGroup || root).add(batchLines);

    for (const line of accepted) {
      if (line.parent) line.parent.remove(line);
    }
    mergedLineCount += accepted.length;
    batchesCreated += 1;
  }

  if (cameraOccluders && removedOccluders.size > 0) {
    let writeIdx = 0;
    for (let idx = 0; idx < cameraOccluders.length; idx++) {
      if (!removedOccluders.has(cameraOccluders[idx])) {
        cameraOccluders[writeIdx++] = cameraOccluders[idx];
      }
    }
    cameraOccluders.length = writeIdx;
  }

  return { mergedMeshCount, mergedLineCount, batchesCreated };
}
