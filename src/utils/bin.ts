export function binNumber(n: number | undefined, bins: number[]): string {
  const x = n ?? 0;
  for (let i = 0; i < bins.length - 1; i++) {
    const current = bins[i];
    const next = bins[i + 1];
    if (current !== undefined && next !== undefined && x >= current && x <= next) {
      return `${current}-${next}`;
    }
  }
  const first = bins[0];
  const last = bins[bins.length - 1];
  return `${first ?? 0}-${last ?? 0}`;
}