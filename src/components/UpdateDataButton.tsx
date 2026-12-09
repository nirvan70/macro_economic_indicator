"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLiveEquityOptional } from "@/components/LiveEquityProvider";
import { refreshAllDashboardData } from "@/lib/client-refresh";

export function UpdateDataButton() {
  const router = useRouter();
  const liveEquity = useLiveEquityOptional();
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">(
    "idle",
  );
  const [message, setMessage] = useState<string | null>(null);

  async function onClick() {
    if (status === "loading") return;
    setStatus("loading");
    setMessage("기관 API에서 최신 자료를 받아오는 중…");
    try {
      const result = await refreshAllDashboardData({
        refreshLiveQuotes: liveEquity
          ? () => liveEquity.refreshLiveQuotes()
          : undefined,
      });
      setStatus("done");
      setMessage(result.message);
      router.refresh();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => {
          void onClick();
        }}
        disabled={status === "loading"}
        className="rounded-lg bg-teal-800 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-teal-900 disabled:cursor-wait disabled:opacity-70"
      >
        {status === "loading" ? "업데이트 중…" : "데이터 업데이트"}
      </button>
      {message ? (
        <p
          className={`text-xs ${
            status === "error" ? "text-rose-700" : "text-slate-600"
          }`}
          role="status"
          aria-live="polite"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
