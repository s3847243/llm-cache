import { createHash } from "node:crypto";
export function sha256(...parts: (string | number | undefined)[]): string {
  const h = createHash("sha256");
  for (const p of parts) h.update(String(p ?? ""));
  return h.digest("hex");
}
