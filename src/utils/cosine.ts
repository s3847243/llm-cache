export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) return -1;
  if (a.length <= 0) return -1;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    const aVal = a[i];
    const bVal = b[i];
    if (aVal === undefined || bVal === undefined) return -1;
    dot += aVal * bVal;
    na += aVal * aVal;
    nb += bVal * bVal;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? -1 : dot / denom;
}