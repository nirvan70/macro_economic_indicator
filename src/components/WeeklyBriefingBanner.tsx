"use client";

import { useState } from "react";
import type { WeeklyBriefing } from "@/lib/weekly-briefing-types";

function NarrativeBlock({
  title,
  paragraphs,
}: {
  title: string;
  paragraphs: string[];
}) {
  return (
    <div className="min-w-0">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-900/70">
        {title}
      </h3>
      <div className="mt-2 space-y-2.5">
        {paragraphs.map((paragraph) => (
          <p
            key={paragraph.slice(0, 48)}
            className="text-[13px] leading-relaxed text-slate-800"
          >
            {paragraph}
          </p>
        ))}
      </div>
    </div>
  );
}

export function WeeklyBriefingBanner({
  briefing: initial,
}: {
  briefing: WeeklyBriefing;
}) {
  const [briefing, setBriefing] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function onRefresh() {
    if (busy) return;
    setBusy(true);
    setMessage("시황·뉴스를 종합해 서술형으로 정리하는 중…");
    try {
      const res = await fetch("/api/weekly-briefing", { method: "POST" });
      const data = (await res.json()) as {
        ok: boolean;
        briefing?: WeeklyBriefing;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.briefing) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setBriefing(data.briefing);
      setMessage("금주 브리핑을 갱신했습니다.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  const updatedLabel = new Date(briefing.updatedAt).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
  });

  return (
    <section
      id="weekly-briefing"
      aria-labelledby="weekly-briefing-heading"
      className="relative overflow-hidden rounded-sm border border-amber-900/10 bg-[linear-gradient(160deg,#fffaf0_0%,#f8f1e3_48%,#eef2f0_100%)] shadow-[0_14px_36px_-28px_rgba(120,53,15,0.35)]"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(circle_at_12%_0%,rgba(180,83,9,0.12),transparent_42%),radial-gradient(circle_at_88%_10%,rgba(15,118,110,0.08),transparent_40%)]"
        aria-hidden
      />

      <div className="relative border-b border-amber-900/10 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-800/80">
              Weekly Market Brief · {briefing.weekLabel}
            </p>
            <h2
              id="weekly-briefing-heading"
              className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
            >
              금주 국내외 금융시장 변화와 대응 전략
            </h2>
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">
              {briefing.headline}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => {
                void onRefresh();
              }}
              disabled={busy}
              className="rounded-md border border-amber-900/15 bg-white/80 px-3 py-1.5 text-xs font-medium text-amber-950 transition hover:bg-white disabled:cursor-wait disabled:opacity-70"
            >
              {busy ? "갱신 중…" : "브리핑 새로고침"}
            </button>
            <p className="text-[10px] text-slate-500">갱신 · {updatedLabel}</p>
          </div>
        </div>
        {message ? (
          <p className="mt-2 text-xs text-slate-600" role="status">
            {message}
          </p>
        ) : null}
      </div>

      <div className="relative grid gap-5 px-4 py-4 sm:grid-cols-3 sm:gap-6 sm:px-5 sm:py-5">
        <NarrativeBlock
          title={briefing.domestic.title}
          paragraphs={briefing.domestic.paragraphs}
        />
        <NarrativeBlock
          title={briefing.overseas.title}
          paragraphs={briefing.overseas.paragraphs}
        />
        <NarrativeBlock
          title={briefing.strategy.title}
          paragraphs={briefing.strategy.paragraphs}
        />
      </div>

      {briefing.sources.length > 0 ? (
        <div className="relative border-t border-amber-900/10 px-4 py-3 sm:px-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            참고 자료 · RAG 근거
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            {briefing.sources.slice(0, 8).map((src) => (
              <li key={src.url}>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-teal-800 underline-offset-2 hover:underline"
                >
                  {src.title.length > 42
                    ? `${src.title.slice(0, 42)}…`
                    : src.title}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] text-slate-400">
            뉴스·통계·벡터 검색 근거를 바탕으로 종합 서술한 브리핑입니다. 투자
            권유가 아니며 수치 검증 후 활용하세요.
            {briefing.generatedBy !== "seed" &&
            briefing.generatedBy !== "heuristic"
              ? ` (${briefing.generatedBy} 보조)`
              : ""}
          </p>
        </div>
      ) : null}
    </section>
  );
}
