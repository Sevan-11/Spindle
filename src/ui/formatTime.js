export function formatRunTime(s) {
  const t = Math.max(0, Number.isFinite(s) ? s : 0);
  const e = Math.floor(t * 10);
  const n = e % 10;
  const i = Math.floor(e / 10);
  const r = i % 60;
  const a = Math.floor(i / 60);
  return `${String(a).padStart(2, '0')}:${String(r).padStart(2, '0')}.${n}`;
}
