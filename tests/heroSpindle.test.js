import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { HeroSpindle } from '../src/spider/HeroSpindle.js';

describe('HeroSpindle anatomy, grounding, and opacity contract', () => {
  it('constructs 8 legs, 2 cream pedipalps, abdomen, and spinneret node cleanly in headless Node', () => {
    const spindle = new HeroSpindle();
    expect(spindle.legs).toHaveLength(8);
    expect(spindle.palps).toHaveLength(2);
    expect(spindle.abdomenGroup).toBeTruthy();
    expect(spindle.spinneretNode).toBeTruthy();

    const tip = new Vector3();
    spindle.getSpinneretWorldPos(tip);
    expect(tip.z).toBeGreaterThan(0.2);
  });

  it('grounds every leg tarsus foot tip flush onto y = 0 in the neutral stance', () => {
    const spindle = new HeroSpindle();
    spindle.root.updateMatrixWorld(true);
    for (const leg of spindle.legs) {
      // Foot mesh is the last child added to knee
      const foot = leg.knee.children[leg.knee.children.length - 1];
      const worldFoot = new Vector3();
      foot.getWorldPosition(worldFoot);
      expect(Math.abs(worldFoot.y)).toBeLessThan(0.015);
    }
  });

  it('preserves original transparency states across setOpacity fade out and restore', () => {
    const spindle = new HeroSpindle();
    const eyeGlintEntry = spindle._materialStates.find((s) => s.origTransparent === true);
    const opaqueEntry = spindle._materialStates.find((s) => s.origTransparent === false);
    expect(eyeGlintEntry).toBeTruthy();
    expect(opaqueEntry).toBeTruthy();

    spindle.setOpacity(0.5);
    expect(opaqueEntry.mat.transparent).toBe(true);
    expect(opaqueEntry.mat.opacity).toBeCloseTo(0.5, 3);
    expect(eyeGlintEntry.mat.opacity).toBeCloseTo(eyeGlintEntry.origOpacity * 0.5, 3);

    spindle.setOpacity(1.0);
    expect(opaqueEntry.mat.transparent).toBe(false);
    expect(opaqueEntry.mat.opacity).toBeCloseTo(1.0, 3);
    expect(eyeGlintEntry.mat.transparent).toBe(true);
    expect(eyeGlintEntry.mat.opacity).toBeCloseTo(eyeGlintEntry.origOpacity, 3);
  });
});
