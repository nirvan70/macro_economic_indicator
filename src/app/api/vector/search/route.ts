import {
  semanticSearch,
  semanticSearchConfigured,
} from "@/lib/vector/search";
import type { VectorNamespace } from "@/lib/vector/types";

export const dynamic = "force-dynamic";

type SearchBody = {
  q?: string;
  namespace?: VectorNamespace | "all";
  topK?: number;
};

export async function POST(request: Request) {
  try {
    if (!semanticSearchConfigured()) {
      return Response.json(
        {
          ok: false,
          error:
            "의미 검색을 쓰려면 UPSTASH_VECTOR_REST_URL/TOKEN과 OPENAI_API_KEY를 설정하세요.",
          configured: false,
        },
        { status: 503 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as SearchBody;
    const q = (body.q ?? "").trim();
    if (!q) {
      return Response.json(
        { ok: false, error: "검색어(q)가 필요합니다.", configured: true },
        { status: 400 },
      );
    }

    const namespace =
      body.namespace === "news" ||
      body.namespace === "factors" ||
      body.namespace === "all"
        ? body.namespace
        : "all";
    const topK =
      typeof body.topK === "number" && Number.isFinite(body.topK)
        ? body.topK
        : 8;

    const hits = await semanticSearch({ query: q, namespace, topK });
    return Response.json({ ok: true, configured: true, hits });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET() {
  return Response.json({
    ok: true,
    configured: semanticSearchConfigured(),
  });
}
