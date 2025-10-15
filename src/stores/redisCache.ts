import IORedis, { Redis } from "ioredis";
import type { CacheStore, LlmResponse } from "../core/types";

export type RedisCacheOptions = {
  url?: string;               
  ttlMs?: number;             
  namespace?: string;         // optional prefix
};

export class RedisCacheStore implements CacheStore {
  private client: Redis;
  private defaultTtl: number;
  private ns: string;

  constructor(opts: RedisCacheOptions = {}) {
    this.client = new IORedis(opts.url ?? "redis://127.0.0.1:6379");
    this.defaultTtl = Math.floor((opts.ttlMs ?? 24 * 3600_000) / 1000);
    this.ns = opts.namespace ? `${opts.namespace}:` : "gptcache:";
  }

  private key(k: string) { return `${this.ns}${k}`; }

  async get(key: string): Promise<LlmResponse | null> {
    const raw = await this.client.get(this.key(key));
    return raw ? (JSON.parse(raw) as LlmResponse) : null;
  }

  async set(key: string, value: LlmResponse, ttlMs: number): Promise<void> {
    const ttlSec = Math.max(1, Math.floor((ttlMs || this.defaultTtl*1000) / 1000));
    await this.client.set(this.key(key), JSON.stringify(value), "EX", ttlSec);
  }

  async delete(key: string): Promise<void> {
    await this.client.del(this.key(key));
  }
}
