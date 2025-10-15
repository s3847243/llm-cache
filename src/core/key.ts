import type { LlmRequest } from "./types";
import { normalizePrompt } from "../utils/normalize";
import { sha256 } from "../utils/hash";
import { binNumber } from "../utils/bin";

export function buildKeys(
  req: LlmRequest,
  binTemps: number[]
): { exactKey: string; semanticMeta: Record<string, string>; normalizedPrompt: string } {
  const ns = req.namespace ?? "default";
  const normalizedPrompt = normalizePrompt(req.prompt);
  const tempBin = binNumber(req.temperature, binTemps);
  const topPBin  = binNumber(req.top_p, [0, 1]);

  const contextHash = sha256(
    req.provider, req.model, req.system,
    req.toolsSchemaHash, tempBin, topPBin, req.seed ?? 0, ns
  );

  const exactKey = sha256("exact", contextHash, normalizedPrompt);
  const semanticMeta = { contextHash, ns };
  return { exactKey, semanticMeta, normalizedPrompt };
}
