import type { CacheStore, GptCacheOptions, LlmRequest, LlmResponse, VectorStore } from "./types";
import { MemoryCacheStore } from "../stores/memoryCache";
import { MemoryVectorStore } from "../stores/memoryVector";
import { buildKeys } from "./key";
import { singleflight } from "../utils/singleflight";

export class GptCache {
  private cache: CacheStore;
  private vectors: VectorStore;
  private embed: (text: string) => Promise<number[]>;
  private threshold: number;
  private ttlMs: number;
  private bins: number[];
  private logger: ((ev: Record<string, unknown>) => void) | undefined; 
  private redact: ((s: string) => string) | undefined; 
  private swr: boolean;

  constructor(opts: GptCacheOptions = {}) {
    this.cache = opts.cacheStore ?? new MemoryCacheStore(1000);
    this.vectors = opts.vectorStore ?? new MemoryVectorStore();
    this.embed = opts.embeddingFn ?? (async () => { throw new Error("No embeddingFn provided"); });
    this.threshold = opts.similarityThreshold ?? 0.88;
    this.ttlMs = opts.ttlMs ?? 86_400_000;
    this.bins = opts.binTemperatures ?? [0, 0.25, 0.75, 1];
    this.logger = opts.logger;
    this.redact = opts.redactBeforeCache;
    this.swr = !!opts.enableStaleWhileRevalidate;
  }

  async respond(
    req: LlmRequest,
    callModel: (req: LlmRequest) => Promise<LlmResponse>
  ): Promise<{ response: LlmResponse; source: "exact" | "semantic" | "miss" }> {

    const { exactKey, semanticMeta, normalizedPrompt } = buildKeys(req, this.bins);

    // 1) exact cache
    const exact = await this.cache.get(exactKey);
    if (exact) {
      this.log({ event: "hit_exact", key: exactKey });
      return { response: exact, source: "exact" };
    }

    // 2) semantic
    const vec = await this.embed(normalizedPrompt);
      const candidates = await this.vectors.query(vec, 3, semanticMeta);
      for (const c of candidates) {
        if (c.score >= this.threshold) {
          const cached = await this.vectors.getById(c.id);
          if (cached) {
            const expiresAt = (cached as any)._expiresAt as number | undefined;
            if (expiresAt === undefined || Date.now() <= expiresAt) {
              this.log({ event: "hit_semantic", key: c.id, score: c.score });
              return { response: cached, source: "semantic" };
            } else {
              this.log({ event: "semantic_expired", key: c.id, expiresAt });
              // optionally: purge here if you add delete() to VectorStore
            }
          }
        }
    }


    // 3) miss -> singleflight to avoid stampede
    const resp = await singleflight(exactKey, async () => {
      const out = await callModel(req);
      const clean = this.redact ? { ...out, content: this.redact(out.content) } : out;

      // admission control
      if ((clean.content ?? "").length > 10) {
        await this.cache.set(exactKey, clean, this.ttlMs);
        const payloadForVectors = { ...clean, _expiresAt: Date.now() + this.ttlMs };
          await this.vectors.upsert({
            id: exactKey,
            vector: vec,
            meta: semanticMeta,
            payload: payloadForVectors    
          });
        }
      return clean;
    });

    this.log({ event: "miss_populated", key: exactKey });
    return { response: resp, source: "miss" };
  }

  private log(ev: Record<string, unknown>) { this.logger?.(ev); }
}
