import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildBellRopeCoil,
  buildBrassSpectacles,
  buildClockToothMallet,
  buildFootprintTrail,
  buildJammedWrenchBrakeProp,
  buildNoonDialPlaque,
  buildOilCan,
  buildSilkNestCushion,
  buildStoryClueHalo,
  buildTeaFlask,
  buildWaterSpillPuddle,
} from '../src/world/storyProps.js';
import { ZONE2_MEMORY_LINES } from '../src/world/zone2Logic.js';
import { MEMORY_QUOTE_DELAY_MS, MEMORY_TOAST_DURATION_MS } from '../src/ui/memoryReveal.js';

function fakeSb() {
  const m = () => new MeshStandardMaterial();
  return {
    agedBrass: m(),
    darkIron: m(),
    oakWood: m(),
    cedarWood: m(),
    leather: m(),
    velvetFelt: m(),
    terracottaPot: m(),
  };
}

describe('Environmental storytelling props & memory alignment', () => {
  it('constructs all sculpted story props cleanly in headless Node with zero collision flags', () => {
    const sb = fakeSb();
    const props = [
      buildStoryClueHalo(),
      buildBrassSpectacles(sb, { withSilk: true }),
      buildJammedWrenchBrakeProp(sb),
      buildOilCan(sb, { tipped: true, withPuddle: true }),
      buildTeaFlask(sb).group,
      buildNoonDialPlaque(sb, { onStand: true }),
      buildFootprintTrail([[0, 0, 0, 0], [1, 0, 0, 0]]),
      buildClockToothMallet(sb),
      buildSilkNestCushion(sb),
      buildWaterSpillPuddle(),
      buildBellRopeCoil(sb),
    ];

    for (const p of props) {
      expect(p).toBeTruthy();
      expect(p.userData.noCollision).toBe(true);
      expect(p.userData.noCameraOcclude).toBe(true);
    }

    // Steam animation runs safely without NaN positions
    const flask = buildTeaFlask(sb);
    flask.update(1.25);
    expect(Number.isFinite(flask.group.children[flask.group.children.length - 1].position.y)).toBe(true);
  });

  it('aligns Zone II memory lines directly to each lever location', () => {
    expect(ZONE2_MEMORY_LINES[0].toLowerCase()).toContain('watering can');
    expect(ZONE2_MEMORY_LINES[1].toLowerCase()).toContain('chimes');
    expect(ZONE2_MEMORY_LINES[2].toLowerCase()).toContain('lantern');
    expect(ZONE2_MEMORY_LINES[2].toLowerCase()).toContain('footprints');
  });

  it('keeps two-beat reveal snappy enough to read right next to the matching prop while never overlapping', () => {
    expect(MEMORY_QUOTE_DELAY_MS).toBeGreaterThan(MEMORY_TOAST_DURATION_MS);
    expect(MEMORY_QUOTE_DELAY_MS).toBeLessThanOrEqual(1800);
  });
});
