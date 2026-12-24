import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MEMORY_QUOTE_DELAY_MS,
  MEMORY_QUOTE_FADE_MS,
  MEMORY_QUOTE_GAP_MS,
  MEMORY_QUOTE_MAX_HOLD_MS,
  MEMORY_QUOTE_MIN_HOLD_MS,
  MEMORY_TOAST_DURATION_MS,
  computeMemoryQuoteDurationMs,
  formatMemoryLabel,
} from '../src/ui/memoryReveal.js';
import { Hud } from '../src/ui/Hud.js';

function createFakeElement(tag = 'div') {
  const classes = new Set();
  const attrs = new Map();
  const children = [];
  return {
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    style: {},
    offsetWidth: 0,
    children,
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      contains: (name) => classes.has(name),
      toggle: (name, force) => {
        if (force === undefined) {
          if (classes.has(name)) {
            classes.delete(name);
            return false;
          }
          classes.add(name);
          return true;
        }
        if (force) classes.add(name);
        else classes.delete(name);
        return force;
      },
    },
    setAttribute: (k, v) => attrs.set(k, v),
    getAttribute: (k) => attrs.get(k),
    appendChild: (child) => children.push(child),
  };
}

describe('memoryReveal timing and formatting helpers', () => {
  it('strictly staggers Beat 2 quote reveal after Beat 1 unlock toast ends', () => {
    expect(MEMORY_QUOTE_GAP_MS).toBeGreaterThanOrEqual(150);
    expect(MEMORY_QUOTE_DELAY_MS).toBe(MEMORY_TOAST_DURATION_MS + MEMORY_QUOTE_GAP_MS);
    expect(MEMORY_QUOTE_DELAY_MS).toBeGreaterThan(MEMORY_TOAST_DURATION_MS);
  });

  it('scales reading duration proportionally to quote length within readable bounds', () => {
    expect(computeMemoryQuoteDurationMs('Short line.')).toBe(MEMORY_QUOTE_MIN_HOLD_MS);
    const medium = computeMemoryQuoteDurationMs(
      "He always tapped the workbench twice with his knuckle before lifting his tools, just so I wouldn't startle.",
    );
    expect(medium).toBeGreaterThan(MEMORY_QUOTE_MIN_HOLD_MS);
    expect(medium).toBeLessThanOrEqual(MEMORY_QUOTE_MAX_HOLD_MS);
    const huge = computeMemoryQuoteDurationMs('word '.repeat(80));
    expect(huge).toBe(MEMORY_QUOTE_MAX_HOLD_MS);
  });

  it('formats uppercase memory eyebrow labels cleanly with and without counts', () => {
    expect(
      formatMemoryLabel({ unlockedCount: 1, totalMemories: 3, title: 'The Sunken Drawer' }),
    ).toBe('MEMORY 1 OF 3  ·  THE SUNKEN DRAWER');
    expect(formatMemoryLabel({ title: 'The Great Bell' })).toBe('MEMORY ECHO  ·  THE GREAT BELL');
    expect(formatMemoryLabel({})).toBe('MEMORY ECHO');
  });
});

describe('Hud sequenced memory quote queue', () => {
  let prevDocument;
  let prevRaf;

  beforeEach(() => {
    vi.useFakeTimers();
    prevDocument = globalThis.document;
    prevRaf = globalThis.requestAnimationFrame;
    const body = createFakeElement('body');
    globalThis.document = {
      body,
      createElement: (tag) => createFakeElement(tag),
    };
    globalThis.requestAnimationFrame = (cb) => {
      cb();
      return 1;
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.document = prevDocument;
    globalThis.requestAnimationFrame = prevRaf;
  });

  it('delays Beat 2 until Beat 1 finishes, queues back-to-back quotes, and supports immediate replay', () => {
    const hud = Object.create(Hud.prototype);
    const onShow = vi.fn();
    const quote1 = 'First short memory line.';
    const quote2 = 'Second short memory line.';

    hud.showMemoryLine(
      { text: quote1, unlockedCount: 1, totalMemories: 3, title: 'The Sunken Drawer' },
      { delayMs: MEMORY_QUOTE_DELAY_MS, onShow },
    );

    // During Beat 1 unlock toast, Beat 2 card MUST NOT be visible yet
    expect(hud._memoryLineEl.classList.contains('is-visible')).toBe(false);
    expect(onShow).not.toHaveBeenCalled();

    // Queue a second memory before Beat 1 finishes
    hud.showMemoryLine(
      { text: quote2, unlockedCount: 2, totalMemories: 3, title: 'The Mantel Clock' },
      { delayMs: MEMORY_QUOTE_DELAY_MS, onShow },
    );

    // Advance past Beat 1 toast, still inside the quiet gap
    vi.advanceTimersByTime(MEMORY_TOAST_DURATION_MS + 100);
    expect(hud._memoryLineEl.classList.contains('is-visible')).toBe(false);

    // Advance into Beat 2 arrival
    vi.advanceTimersByTime(MEMORY_QUOTE_GAP_MS);
    expect(hud._memoryLineEl.classList.contains('is-visible')).toBe(true);
    expect(document.body.classList.contains('has-memory-card')).toBe(true);
    expect(hud._memoryLabelEl.textContent).toBe('MEMORY 1 OF 3  ·  THE SUNKEN DRAWER');
    expect(hud._memoryTextEl.textContent).toBe(quote1);
    expect(onShow).toHaveBeenCalledTimes(1);

    // Hold + fade + gap advances cleanly to queued quote 2
    vi.advanceTimersByTime(
      computeMemoryQuoteDurationMs(quote1) + MEMORY_QUOTE_FADE_MS + MEMORY_QUOTE_GAP_MS,
    );
    expect(hud._memoryLineEl.classList.contains('is-visible')).toBe(true);
    expect(hud._memoryLabelEl.textContent).toBe('MEMORY 2 OF 3  ·  THE MANTEL CLOCK');
    expect(hud._memoryTextEl.textContent).toBe(quote2);
    expect(onShow).toHaveBeenCalledTimes(2);

    // Immediate replay cancels timers and shows quote 1 right away with zero delay
    hud.replayMemoryLine({
      text: quote1,
      unlockedCount: 1,
      totalMemories: 3,
      title: 'The Sunken Drawer',
    });
    expect(hud._memoryLineEl.classList.contains('is-visible')).toBe(true);
    expect(hud._memoryTextEl.textContent).toBe(quote1);

    // Hide clears card and body flag immediately
    hud.hideMemoryLine();
    expect(hud._memoryLineEl.classList.contains('is-visible')).toBe(false);
    expect(document.body.classList.contains('has-memory-card')).toBe(false);
  });
});
