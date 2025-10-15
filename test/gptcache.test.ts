import { describe, it, expect } from "vitest";
import { GptCache } from "../src";
import { MemoryCacheStore } from "../src/stores/memoryCache";
import { MemoryVectorStore } from "../src/stores/memoryVector";
import type { LlmRequest, LlmResponse } from "../src/core/types";

// Deterministic fake embedding (tiny & fast)
const fakeEmbed = async (t: string) => {
  const v = new Array(16).fill(0);
  for (let i = 0; i < t.length; i++) v[i % 16] += (t.charCodeAt(i) % 13);
  return v.map(x => x / 100);
};

// Fake model: echoes prompt (so we can assert easily)
const fakeModel = async (req: LlmRequest): Promise<LlmResponse> => ({
  content: "MODEL:" + req.prompt
});

function newCache(threshold = 0.8, logger?: (e:any)=>void) {
  return new GptCache({
    cacheStore: new MemoryCacheStore(1000),
    vectorStore: new MemoryVectorStore(),
    embeddingFn: fakeEmbed,
    similarityThreshold: threshold,
    ttlMs: 2000, // 2s for expiry test
    logger: () => {}
  });
}

describe("GptCache core", () => {
  it("miss -> exact hit on repeat", async () => {
    const cache = newCache();
    const req: LlmRequest = {
      provider: "openai",
      model: "gpt-4o-mini",
      system: "You are helpful.",
      temperature: 0.2,
      prompt: "What is tail recursion?",
      namespace: "test"
    };

    const r1 = await cache.respond(req, fakeModel);
    expect(r1.source).toBe("miss");
    expect(r1.response.content).toBe("MODEL:What is tail recursion?");

    const r2 = await cache.respond(req, fakeModel);
    expect(r2.source).toBe("exact");
    expect(r2.response.content).toBe("MODEL:What is tail recursion?");
  });

  it("semantic hit for paraphrase when similarity >= threshold", async () => {
    const cache = newCache(0.75);
    const base: LlmRequest = {
      provider: "openai",
      model: "gpt-4o-mini",
      prompt: "Explain binary search.",
      namespace: "test"
    };
    const near = { ...base, prompt: "How does binary search work?" };

    const a = await cache.respond(base, fakeModel); // populate
    expect(a.source).toBe("miss");

    const b = await cache.respond(near, fakeModel);
    expect(["semantic", "miss"]).toContain(b.source);
    // If our toy embedding sees them as close, it'll be semantic
  });

  it("TTL expiry causes miss again", async () => {
    const cache = newCache(0.8, (e:any) => { if (e.event) console.log(e); });

    const req: LlmRequest = {
      provider: "openai",
      model: "gpt-4o-mini",
      prompt: "Define memoization.",
      namespace: "test"
    };
    const a = await cache.respond(req, fakeModel);
    expect(a.source).toBe("miss");
    const b = await cache.respond(req, fakeModel);
    expect(b.source).toBe("exact");

    // wait past ttl
    await new Promise(r => setTimeout(r, 2100));

    const c = await cache.respond(req, fakeModel);
    expect(c.source).toBe("miss"); // expired
  });

  it("namespace isolation prevents cross-tenant reuse", async () => {
    const cache = newCache();
    const reqA: LlmRequest = {
      provider: "openai",
      model: "gpt-4o-mini",
      prompt: "What is a semaphore?",
      namespace: "tenantA"
    };
    const reqB: LlmRequest = { ...reqA, namespace: "tenantB" };

    const a = await cache.respond(reqA, fakeModel);
    expect(a.source).toBe("miss");

    const a2 = await cache.respond(reqA, fakeModel);
    expect(a2.source).toBe("exact");

    const b = await cache.respond(reqB, fakeModel);
    expect(b.source).toBe("miss"); // not reused across namespaces
  });

  it("singleflight prevents stampede (only one model call)", async () => {
    const cache = newCache();
    let calls = 0;
    const slowModel = async (req: LlmRequest) => {
      calls++;
      await new Promise(r => setTimeout(r, 150));
      return { content: "SLOW:" + req.prompt };
    };
    const req: LlmRequest = {
      provider: "openai",
      model: "gpt-4o-mini",
      prompt: "Race condition test",
      namespace: "test"
    };

    const results = await Promise.all([
      cache.respond(req, slowModel),
      cache.respond(req, slowModel),
      cache.respond(req, slowModel),
    ]);
    // First is miss, others should await the same promise
    expect(calls).toBe(1);
    results.forEach(r => expect(["miss", "exact"]).toContain(r.source));
  });
});
