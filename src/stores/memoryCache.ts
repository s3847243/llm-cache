import type { CacheStore, LlmResponse } from "../core/types";

type Entry = { value: LlmResponse; expiresAt: number };

export class MemoryCacheStore implements CacheStore {
  private max = 1000;
  private data = new Map<string, Entry>();
  constructor(maxEntries = 1000) { this.max = maxEntries; }

  async get(key: string): Promise<LlmResponse | null> {
    const e = this.data.get(key);
    if (!e) return null;
    if (Date.now() > e.expiresAt) { this.data.delete(key); return null; }
    
    this.data.delete(key);
    this.data.set(key, e);
    return e.value;
  }

  async set(key: string, value: LlmResponse, ttlMs: number): Promise<void> {
    if (this.data.size >= this.max) {
      const oldest = this.data.keys().next().value;
      if (oldest) this.data.delete(oldest);
    }
    this.data.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}
