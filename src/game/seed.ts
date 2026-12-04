export function parseSeed(text: string | null | undefined): number {
  const trimmed = text?.trim() ?? '';
  if (trimmed.length === 0) {
    return (Math.floor(Math.random() * 1e9) ^ (Date.now() & 0xffffffff)) >>> 0;
  }
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric)) return Math.trunc(numeric) >>> 0;
  let hash = 2166136261;
  for (const character of trimmed) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
