import { fetchDomesticNews } from "@/lib/sources/news";
import { indexNewsArticles } from "@/lib/vector/index-docs";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const news = await fetchDomesticNews(8);
    void indexNewsArticles(
      [...news.economy, ...news.stocks],
      "domestic",
    );
    return Response.json({ ok: true, news });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
