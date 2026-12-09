import { embeddingsConfigured, embedText } from "@/lib/vector/embeddings";
import { queryNamespace, vectorStoreConfigured } from "@/lib/vector/upstash";
import type { VectorNamespace, VectorSearchHit } from "@/lib/vector/types";

export function semanticSearchConfigured(): boolean {
  return vectorStoreConfigured() && embeddingsConfigured();
}

export async function semanticSearch(opts: {
  query: string;
  namespace?: VectorNamespace | "all";
  topK?: number;
}): Promise<VectorSearchHit[]> {
  const q = opts.query.trim();
  if (!q || !semanticSearchConfigured()) return [];

  const topK = Math.min(Math.max(opts.topK ?? 8, 1), 24);
  const namespace = opts.namespace ?? "all";
  const vector = await embedText(q);

  if (namespace === "all") {
    const perNs = Math.max(Math.ceil(topK / 2), 3);
    const [news, factors] = await Promise.all([
      queryNamespace("news", vector, perNs),
      queryNamespace("factors", vector, perNs),
    ]);
    return [...news, ...factors]
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }

  return queryNamespace(namespace, vector, topK);
}
