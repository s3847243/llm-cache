import type { VectorStore, VectorStoreItem, LlmResponse } from "../core/types";
import { cosine } from "../utils/cosine";

export class MemoryVectorStore implements VectorStore {
  private items = new Map<string, VectorStoreItem>();

  async upsert(item: VectorStoreItem): Promise<void> {
    this.items.set(item.id, item);
  }
  async query(vector: number[], k: number, filter: Record<string,string>) {
    const candidates: { id:string; score:number }[] = [];
    for (const it of this.items.values()) {
      
      let ok = true;
      for (const [k,v] of Object.entries(filter)) if (it.meta[k] !== v) { ok = false; break; }
      if (!ok) continue;
      candidates.push({ id: it.id, score: cosine(vector, it.vector) });
    }
    candidates.sort((a,b) => b.score - a.score);
    return candidates.slice(0, k);
  }
  async getById(id: string): Promise<LlmResponse | null> {
    return this.items.get(id)?.payload ?? null;
  }
}
