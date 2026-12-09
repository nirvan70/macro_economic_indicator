"use client";

import { useState, type FormEvent } from "react";
import type { VectorNamespace, VectorSearchHit } from "@/lib/vector/types";

type Scope = VectorNamespace | "all";

const SCOPES: Array<{ id: Scope; label: string }> = [
  { id: "all", label: "전체" },
  { id: "news", label: "뉴스" },
  { id: "factors", label: "지표 코멘트" },
];

export function SemanticSearch() {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [hits, setHits] = useState<VectorSearchHit[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">(
    "idle",
  );
  const [message, setMessage] = useState<string | null>(null);

  async function onSearch(event?: FormEvent) {
    event?.preventDefault();
    const q = query.trim();
    if (!q || status === "loading") return;
    setStatus("loading");
    setMessage(null);
    try {
      const res = await fetch("/api/vector/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q, namespace: scope, topK: 8 }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        hits?: VectorSearchHit[];
        error?: string;
        configured?: boolean;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setHits(data.hits ?? []);
      setStatus("done");
      setMessage(
        (data.hits?.length ?? 0) > 0
          ? `${data.hits!.length}건`
          : "일치하는 결과가 없습니다. 뉴스·데이터 갱신 후 다시 시도해 보세요.",
      );
    } catch (error) {
      setHits([]);
      setStatus("error");
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <div className="rounded-sm border border-slate-900/10 bg-white/70 px-3 py-3 sm:px-4">
      <form
        onSubmit={(event) => {
          void onSearch(event);
        }}
        className="flex flex-col gap-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            의미 검색
          </p>
          <div className="flex flex-wrap gap-1">
            {SCOPES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setScope(item.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                  scope === item.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="예: 환율 변동, 물가 압력, KOSPI 조정…"
            className="min-w-0 flex-1 rounded-md border border-slate-900/10 bg-white px-3 py-2 text-sm text-slate-900 outline-none ring-teal-800/30 placeholder:text-slate-400 focus:ring-2"
          />
          <button
            type="submit"
            disabled={status === "loading" || !query.trim()}
            className="rounded-md bg-teal-800 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {status === "loading" ? "검색 중…" : "검색"}
          </button>
        </div>
      </form>

      {message ? (
        <p
          className={`mt-2 text-xs ${
            status === "error" ? "text-rose-700" : "text-slate-500"
          }`}
          role="status"
        >
          {message}
        </p>
      ) : null}

      {hits.length > 0 ? (
        <ul className="mt-3 space-y-2 border-t border-slate-900/10 pt-3">
          {hits.map((hit) => (
            <li key={`${hit.namespace}:${hit.id}`}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
                <span className="rounded-sm bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                  {hit.namespace === "news" ? "뉴스" : "코멘트"}
                </span>
                {hit.scope ? <span>{hit.scope}</span> : null}
                {hit.source ? <span>{hit.source}</span> : null}
                {hit.indicatorId ? <span>{hit.indicatorId}</span> : null}
                <span className="tabular-nums">
                  {(hit.score * 100).toFixed(0)}%
                </span>
              </div>
              {hit.url ? (
                <a
                  href={hit.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-0.5 block text-sm font-medium text-slate-900 hover:text-teal-900"
                >
                  {hit.title || hit.text.slice(0, 100)}
                </a>
              ) : (
                <p className="mt-0.5 text-sm font-medium text-slate-900">
                  {hit.title || hit.text.slice(0, 100)}
                </p>
              )}
              <p className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-slate-500">
                {hit.text}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
