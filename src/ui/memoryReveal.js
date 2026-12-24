export const MEMORY_TOAST_DURATION_MS = 2300;
export const MEMORY_QUOTE_GAP_MS = 250;
export const MEMORY_QUOTE_DELAY_MS = MEMORY_TOAST_DURATION_MS + MEMORY_QUOTE_GAP_MS;
export const MEMORY_QUOTE_MIN_HOLD_MS = 8500;
export const MEMORY_QUOTE_MAX_HOLD_MS = 13500;
export const MEMORY_QUOTE_FADE_MS = 650;

/**
 * Computes a comfortable reading duration proportional to the quote length.
 */
export function computeMemoryQuoteDurationMs(text) {
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean) return MEMORY_QUOTE_MIN_HOLD_MS;
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  const raw = 5000 + wordCount * 300;
  return Math.max(MEMORY_QUOTE_MIN_HOLD_MS, Math.min(MEMORY_QUOTE_MAX_HOLD_MS, raw));
}

/**
 * Formats the small uppercase eyebrow label shown above a memory quote card.
 */
export function formatMemoryLabel({ unlockedCount, totalMemories, title } = {}) {
  const hasCounts =
    Number.isFinite(unlockedCount) && Number.isFinite(totalMemories) && totalMemories > 0;
  const countPart = hasCounts ? `MEMORY ${unlockedCount} OF ${totalMemories}` : 'MEMORY ECHO';
  const titlePart = typeof title === 'string' ? title.trim().toUpperCase() : '';
  return titlePart ? `${countPart}  ·  ${titlePart}` : countPart;
}
