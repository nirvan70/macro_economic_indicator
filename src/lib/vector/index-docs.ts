import { createHash } from "crypto";
import { INDICATORS } from "@/lib/indicators";
import type { NewsArticle } from "@/lib/sources/news";
import type { ChangeFactor } from "@/lib/types";
import { embeddingsConfigured, embedTexts } from "@/lib/vector/embeddings";
import { upsertVectors, vectorStoreConfigured } from "@/lib/vector/upstash";
import type { VectorDocMeta } from "@/lib/vector/types";

function hashId(prefix: string, key: string): string {
  const digest = createHash("sha256").update(key).digest("hex").slice(0, 24);
  return `${prefix}:${digest}`;
}

function canIndex(): boolean {
  return vectorStoreConfigured() && embeddingsConfigured();
}

/** Best-effort: index domestic/overseas news articles into the `news` namespace. */
export async function indexNewsArticles(
  articles: NewsArticle[],
  scope: "domestic" | "overseas",
): Promise<number> {
  if (!canIndex() || articles.length === 0) return 0;
  try {
    const prepared = articles
      .map((article) => {
        const title = article.title.trim();
        const snippet = (article.snippet ?? "").trim();
        const text = [title, snippet].filter(Boolean).join("\n");
        if (!text) return null;
        const metadata: VectorDocMeta = {
          kind: "news",
          text,
          title,
          url: article.link,
          scope,
          source: article.source,
          publishedAt: article.publishedAt,
        };
        return {
          id: hashId("news", article.link || article.id),
          text,
          metadata,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row != null);

    if (prepared.length === 0) return 0;
    const vectors = await embedTexts(prepared.map((row) => row.text));
    return await upsertVectors(
      "news",
      prepared.map((row, i) => ({
        id: row.id,
        vector: vectors[i]!,
        metadata: row.metadata,
      })),
    );
  } catch (error) {
    console.warn("[vector] news index skipped", error);
    return 0;
  }
}

/** Best-effort: index indicator change-factor comments into `factors`. */
export async function indexChangeFactors(
  factors: ChangeFactor[],
): Promise<number> {
  if (!canIndex() || factors.length === 0) return 0;
  try {
    const prepared = factors
      .map((factor) => {
        const meta = INDICATORS.find((row) => row.id === factor.indicatorId);
        const nameKo = meta?.nameKo ?? factor.indicatorId;
        const text = [nameKo, factor.headline, factor.detail]
          .map((part) => part.trim())
          .filter(Boolean)
          .join("\n");
        if (!text) return null;
        const metadata: VectorDocMeta = {
          kind: "factors",
          text,
          title: factor.headline,
          indicatorId: factor.indicatorId,
          groupId: meta?.groupId,
          status: factor.status,
        };
        return {
          id: hashId(
            "factor",
            `${factor.indicatorId}:${factor.updatedAt}:${factor.headline}`,
          ),
          text,
          metadata,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row != null);

    if (prepared.length === 0) return 0;
    const vectors = await embedTexts(prepared.map((row) => row.text));
    return await upsertVectors(
      "factors",
      prepared.map((row, i) => ({
        id: row.id,
        vector: vectors[i]!,
        metadata: row.metadata,
      })),
    );
  } catch (error) {
    console.warn("[vector] factors index skipped", error);
    return 0;
  }
}
