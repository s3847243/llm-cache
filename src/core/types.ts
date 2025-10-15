export type LlmRequest = {
  provider: string;
  model: string;
  system?: string;
  toolsSchemaHash?: string;
  temperature?: number;
  top_p?: number;
  seed?: number;
  prompt: string;
  namespace?: string;  
};

export type LlmResponse = {
  content: string;
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
  _expiresAt?: number;

};

export interface CacheStore {
  get(key: string): Promise<LlmResponse | null>;
  set(key: string, value: LlmResponse, ttlMs: number): Promise<void>;
  delete?(key: string): Promise<void>;
}

export interface VectorStoreItem {
  id: string;
  vector: number[];
  meta: Record<string, string>;
  payload: LlmResponse;
}

export interface VectorStore {
  upsert(item: VectorStoreItem): Promise<void>;
  query(
    vector: number[],
    k: number,
    filter: Record<string, string>
  ): Promise<{ id: string; score: number }[]>;
  getById(id: string): Promise<LlmResponse | null>;
}

export type GptCacheOptions = {
  cacheStore?: CacheStore;
  vectorStore?: VectorStore;
  embeddingFn?: (text: string) => Promise<number[]>;
  similarityThreshold?: number;        
  ttlMs?: number;                      
  binTemperatures?: number[];          
  enableStaleWhileRevalidate?: boolean;
  logger?: (ev: Record<string, unknown>) => void;
  redactBeforeCache?: (resp: string) => string;
};
