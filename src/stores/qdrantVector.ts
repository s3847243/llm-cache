import { QdrantClient } from "@qdrant/js-client-rest";
import type { VectorStore, VectorStoreItem, LlmResponse } from "../core/types";

type QdrantOpts = {
  url?: string;           
  apiKey?: string;        
  collection?: string;    
  vectorSize?: number;    
  distance?: "Cosine" | "Dot" | "Euclid"; // default "Cosine"
};

export class QdrantVectorStore implements VectorStore {
  private client: QdrantClient;
  private collection: string;
  private dim: number;
  private distance: "Cosine" | "Dot" | "Euclid";

  constructor(opts: QdrantOpts = {}) {
    const params: any = { url: opts.url ?? "http://127.0.0.1:6333" };
    if (opts.apiKey) params.apiKey = opts.apiKey;
    this.client = new QdrantClient(params);
    this.collection = opts.collection ?? "gptcache_prompts";
    this.dim = opts.vectorSize ?? 1536;
    this.distance = opts.distance ?? "Cosine";
  }

  /** Call once at startup to ensure the collection exists with the right schema */
  async ensureCollection(): Promise<void> {
    const exists = await this.client.getCollections().then(c => 
      c.collections?.some(col => col.name === this.collection)
    );
    if (!exists) {
      await this.client.createCollection(this.collection, {
        vectors: { size: this.dim, distance: this.distance, on_disk: true }
      });
      // Optional: create payload index on contextHash for faster filtering
      await this.client.createPayloadIndex(this.collection, {
        field_name: "contextHash",
        field_schema: "keyword"
      });
      await this.client.createPayloadIndex(this.collection, {
        field_name: "ns",
        field_schema: "keyword"
      });
    }
  }

  async upsert(item: VectorStoreItem): Promise<void> {
    
    await this.client.upsert(this.collection, {
      points: [{
        id: item.id,
        vector: item.vector,
        payload: { ...item.meta, _payload: item.payload }
      }]
    });
  }

  async query(vector: number[], k: number, filter: Record<string,string>) {
    const must = Object.entries(filter).map(([key, value]) => ({ key, match: { value } }));
    const res = await this.client.search(this.collection, {
      vector,
      limit: k,
      filter: { must }
    });
    return (res ?? []).map(r => ({ id: String(r.id), score: r.score ?? 0 }));
  }

  async getById(id: string): Promise<LlmResponse | null> {
    const rows = await this.client.retrieve(this.collection, { ids: [id] });
    const payload = rows?.[0]?.payload as any;
    return payload?._payload ?? null;
  }
}
