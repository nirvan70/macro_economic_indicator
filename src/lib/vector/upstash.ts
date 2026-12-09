import { Index } from "@upstash/vector";
import { env, loadEnvFiles } from "@/lib/env";
import type { VectorDocMeta, VectorNamespace, VectorSearchHit } from "@/lib/vector/types";

let cached: Index | null | undefined;

export function vectorStoreConfigured(): boolean {
  return Boolean(
    env("UPSTASH_VECTOR_REST_URL", "") && env("UPSTASH_VECTOR_REST_TOKEN", ""),
  );
}

export async function getVectorIndex(): Promise<Index | null> {
  await loadEnvFiles();
  if (!vectorStoreConfigured()) return null;
  if (cached !== undefined) return cached;
  try {
    cached = new Index({
      url: env("UPSTASH_VECTOR_REST_URL"),
      token: env("UPSTASH_VECTOR_REST_TOKEN"),
    });
  } catch (error) {
    console.warn("[vector] failed to init Upstash index", error);
    cached = null;
  }
  return cached;
}

export async function upsertVectors(
  namespace: VectorNamespace,
  rows: Array<{ id: string; vector: number[]; metadata: VectorDocMeta }>,
): Promise<number> {
  if (rows.length === 0) return 0;
  const index = await getVectorIndex();
  if (!index) return 0;
  await index.namespace(namespace).upsert(
    rows.map((row) => ({
      id: row.id,
      vector: row.vector,
      metadata: row.metadata,
    })),
  );
  return rows.length;
}

export async function queryNamespace(
  namespace: VectorNamespace,
  vector: number[],
  topK: number,
): Promise<VectorSearchHit[]> {
  const index = await getVectorIndex();
  if (!index) return [];
  const result = await index.namespace(namespace).query({
    vector,
    topK,
    includeMetadata: true,
  });

  return result.map((row) => {
    const meta = (row.metadata ?? {}) as Partial<VectorDocMeta>;
    return {
      id: String(row.id),
      score: row.score ?? 0,
      namespace,
      text: meta.text ?? "",
      title: meta.title,
      url: meta.url,
      scope: meta.scope,
      source: meta.source,
      publishedAt: meta.publishedAt,
      indicatorId: meta.indicatorId,
      groupId: meta.groupId,
      status: meta.status,
    };
  });
}
