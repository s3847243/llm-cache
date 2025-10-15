import { GptCache } from "../src";
import { MemoryCacheStore } from "../src/stores/memoryCache";
import { MemoryVectorStore } from "../src/stores/memoryVector";
import type { LlmRequest, LlmResponse } from "../src/core/types";

// same fake embedding & model as tests
const fakeEmbed = async (t: string) => {
  const v = new Array(16).fill(0);
  for (let i = 0; i < t.length; i++) v[i % 16] += (t.charCodeAt(i) % 13);
  return v.map(x => x / 100);
};
const fakeModel = async (req: LlmRequest): Promise<LlmResponse> => ({
  content: "MODEL:" + req.prompt
});

const cache = new GptCache({
  cacheStore: new MemoryCacheStore(1000),
  vectorStore: new MemoryVectorStore(),
  embeddingFn: fakeEmbed,
  similarityThreshold: 0.78,
  ttlMs: 10_000,
  logger: console.log
});

async function run() {
  const base: LlmRequest = {
    provider: "openai",
    model: "gpt-4o-mini",
    system: "You are concise.",
    prompt: "What is tail recursion?",
    namespace: "demo"
  };

  console.log("First ask (should be miss)...");
  console.log(await cache.respond(base, fakeModel));

  console.log("Repeat ask (should be exact)...");
  console.log(await cache.respond(base, fakeModel));

  console.log("Paraphrase (semantic or miss depending on toy embed)...");
  console.log(await cache.respond({ ...base, prompt: "Explain tail recursion simply." }, fakeModel));
}

run().catch(console.error);
