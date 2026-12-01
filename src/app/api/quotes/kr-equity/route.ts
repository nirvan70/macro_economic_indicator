import { NextResponse } from "next/server";
import { fetchYahooLiveQuote } from "@/lib/sources/yahoo-finance";
import type { Observation } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [kospi, kosdaq] = await Promise.all([
      fetchYahooLiveQuote("^KS11", {
        digits: 2,
        timeZone: "Asia/Seoul",
        daysBack: 7,
      }),
      fetchYahooLiveQuote("^KQ11", {
        digits: 2,
        timeZone: "Asia/Seoul",
        daysBack: 7,
      }),
    ]);

    const quotes: { kospi: Observation; kosdaq: Observation } = {
      kospi,
      kosdaq,
    };

    return NextResponse.json(
      { ok: true, quotes, fetchedAt: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[api/quotes/kr-equity]", message);
    return NextResponse.json(
      { ok: false, error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
