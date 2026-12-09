export type DashboardRefreshResult = {
  ok: boolean;
  message: string;
  updatedCount: number;
};

type IngestResponse = {
  ok: boolean;
  updated?: string[];
  error?: string;
};

/**
 * Refresh macro store, KR equity quotes, outlook cache, and weekly briefing.
 */
export async function refreshAllDashboardData(opts?: {
  refreshLiveQuotes?: () => Promise<boolean>;
}): Promise<DashboardRefreshResult> {
  const [ingestRes, liveOk, outlookRes, briefingRes] = await Promise.all([
    fetch("/api/ingest", { method: "POST" }),
    opts?.refreshLiveQuotes
      ? opts.refreshLiveQuotes()
      : Promise.resolve(false),
    fetch("/api/outlook", { method: "POST" }).catch(() => null),
    fetch("/api/weekly-briefing", { method: "POST" }).catch(() => null),
  ]);

  const data = (await ingestRes.json()) as IngestResponse;
  if (!ingestRes.ok || !data.ok) {
    throw new Error(data.error || `HTTP ${ingestRes.status}`);
  }

  const count = data.updated?.length ?? 0;
  const extras: string[] = [];
  if (liveOk) extras.push("KOSPI·KOSDAQ");
  if (outlookRes?.ok) extras.push("전망");
  if (briefingRes?.ok) extras.push("주간브리핑");

  const message =
    count > 0
      ? `${count}개 지표가 갱신되었습니다.${extras.length ? ` · ${extras.join("·")} 반영` : ""}`
      : extras.length
        ? `매크로 신규 발표는 없고, ${extras.join("·")}을(를) 갱신했습니다.`
        : "새 발표는 없고 기존 최신값을 확인했습니다.";

  return { ok: true, message, updatedCount: count };
}
