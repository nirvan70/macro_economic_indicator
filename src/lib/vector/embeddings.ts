import { env, loadEnvFiles } from "@/lib/env";

const EMBEDDING_MODEL = "text-embedding-3-small";

export function embeddingsConfigured(): boolean {
  return Boolean(env("OPENAI_API_KEY", ""));
}

/** Embed one or more texts with OpenAI text-embedding-3-small (1536-d). */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  await loadEnvFiles();
  const apiKey = env("OPENAI_API_KEY", "");
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set");
  }
  const cleaned = texts.map((t) => t.trim()).filter(Boolean);
  if (cleaned.length === 0) return [];

  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      input: cleaned,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`OpenAI embeddings HTTP ${res.status}: ${body.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    data?: Array<{ embedding: number[]; index: number }>;
  };
  const rows = [...(json.data ?? [])].sort((a, b) => a.index - b.index);
  if (rows.length !== cleaned.length) {
    throw new Error("OpenAI embeddings count mismatch");
  }
  return rows.map((row) => row.embedding);
}

export async function embedText(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text]);
  if (!vector) throw new Error("Empty embedding");
  return vector;
}
