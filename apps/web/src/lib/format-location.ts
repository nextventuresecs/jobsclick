function normalizeParts(parts: ReadonlyArray<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of parts) {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (key === 'national' || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

export function formatLocationPair(city?: string | null, district?: string | null): string {
  return normalizeParts([city, district]).join(', ');
}

export function formatAddressLine(parts: ReadonlyArray<string | null | undefined>): string {
  return normalizeParts(parts).join(', ');
}
