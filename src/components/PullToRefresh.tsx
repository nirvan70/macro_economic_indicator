"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLiveEquityOptional } from "@/components/LiveEquityProvider";
import { refreshAllDashboardData } from "@/lib/client-refresh";

const PULL_THRESHOLD = 72;
const PULL_MAX = 120;

/**
 * Mobile pull-to-refresh: at the top of the page, drag down to refresh
 * ingest + live quotes + outlook + weekly briefing, then router.refresh().
 */
export function PullToRefresh({ children }: { children: ReactNode }) {
  const router = useRouter();
  const liveEquity = useLiveEquityOptional();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const startY = useRef<number | null>(null);
  const pulling = useRef(false);
  const pullRef = useRef(0);
  const busyRef = useRef(false);

  const runRefresh = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setToast("최신 자료를 불러오는 중…");
    try {
      const result = await refreshAllDashboardData({
        refreshLiveQuotes: liveEquity
          ? () => liveEquity.refreshLiveQuotes()
          : undefined,
      });
      setToast(result.message);
      router.refresh();
    } catch (error) {
      setToast(error instanceof Error ? error.message : String(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
      window.setTimeout(() => setToast(null), 3200);
    }
  }, [liveEquity, router]);

  useEffect(() => {
    const atTop = () =>
      (window.scrollY || document.documentElement.scrollTop || 0) <= 1;

    const onTouchStart = (event: TouchEvent) => {
      if (busyRef.current) return;
      if (!atTop()) {
        startY.current = null;
        pulling.current = false;
        return;
      }
      startY.current = event.touches[0]?.clientY ?? null;
      pulling.current = true;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!pulling.current || startY.current == null || busyRef.current) return;
      if (!atTop()) {
        pullRef.current = 0;
        setPull(0);
        return;
      }
      const dy = (event.touches[0]?.clientY ?? startY.current) - startY.current;
      if (dy <= 0) {
        pullRef.current = 0;
        setPull(0);
        return;
      }
      const resisted = Math.min(PULL_MAX, dy * 0.55);
      pullRef.current = resisted;
      setPull(resisted);
      if (resisted > 12) {
        event.preventDefault();
      }
    };

    const onTouchEnd = () => {
      const shouldRefresh =
        pullRef.current >= PULL_THRESHOLD && !busyRef.current;
      pulling.current = false;
      startY.current = null;
      pullRef.current = 0;
      setPull(0);
      if (shouldRefresh) {
        void runRefresh();
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("touchcancel", onTouchEnd);
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [runRefresh]);

  const armed = pull >= PULL_THRESHOLD;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overscroll-y-contain">
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center transition-transform duration-150 ease-out"
        style={{
          transform: `translateY(${busy ? 56 : Math.max(0, pull - 8)}px)`,
          opacity: busy || pull > 8 ? 1 : 0,
        }}
        aria-hidden={!busy && pull <= 8}
      >
        <div className="mt-2 flex items-center gap-2 rounded-full border border-slate-900/10 bg-white/95 px-3.5 py-2 text-xs font-medium text-slate-700 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.45)] backdrop-blur">
          <span
            className={`inline-block h-3.5 w-3.5 rounded-full border-2 border-teal-700 border-t-transparent ${
              busy ? "animate-spin" : ""
            }`}
            style={
              busy
                ? undefined
                : { transform: `rotate(${Math.min(180, pull * 2)}deg)` }
            }
          />
          {busy
            ? "업데이트 중…"
            : armed
              ? "놓으면 전체 데이터 갱신"
              : "아래로 당겨 새로고침"}
        </div>
      </div>

      {toast ? (
        <div
          className="fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4"
          role="status"
          aria-live="polite"
        >
          <p className="max-w-sm rounded-lg bg-slate-900/90 px-3.5 py-2 text-center text-xs text-white shadow-lg">
            {toast}
          </p>
        </div>
      ) : null}

      {children}
    </div>
  );
}
