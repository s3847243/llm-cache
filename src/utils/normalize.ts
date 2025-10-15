export function normalizePrompt(p: string): string {
  return p.replace(/\s+/g, " ").trim();
}
export function stableJson(obj: unknown): string {
  return JSON.stringify(obj, Object.keys(obj as any).sort(), 2);
}
