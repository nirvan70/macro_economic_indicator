"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { IndicatorSnapshot } from "@/lib/analysis";
import {
  applyKrEquityLive,
  type KrEquityQuotes,
} from "@/lib/live-equity";
import type { DataStore } from "@/lib/types";

type LiveEquityContextValue = {
  snapshots: IndicatorSnapshot[];
  store: DataStore;
  refreshLiveQuotes: () => Promise<boolean>;
  liveReady: boolean;
};

const LiveEquityContext = createContext<LiveEquityContextValue | null>(null);

type QuotesResponse = {
  ok: boolean;
  quotes?: KrEquityQuotes;
  error?: string;
};

export function LiveEquityProvider({
  initialSnapshots,
  initialStore,
  children,
}: {
  initialSnapshots: IndicatorSnapshot[];
  initialStore: DataStore;
  children: ReactNode;
}) {
  const [quotes, setQuotes] = useState<KrEquityQuotes | null>(null);
  const [liveReady, setLiveReady] = useState(false);

  const refreshLiveQuotes = useCallback(async () => {
    try {
      const res = await fetch("/api/quotes/kr-equity", { cache: "no-store" });
      const data = (await res.json()) as QuotesResponse;
      if (!res.ok || !data.ok || !data.quotes) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setQuotes(data.quotes);
      setLiveReady(true);
      return true;
    } catch (error) {
      console.error("[LiveEquityProvider]", error);
      setLiveReady(true);
      return false;
    }
  }, []);

  useEffect(() => {
    void refreshLiveQuotes();
  }, [refreshLiveQuotes]);

  const value = useMemo(() => {
    const patched = applyKrEquityLive(
      initialSnapshots,
      initialStore,
      quotes,
    );
    return {
      snapshots: patched.snapshots,
      store: patched.store,
      refreshLiveQuotes,
      liveReady,
    };
  }, [initialSnapshots, initialStore, quotes, refreshLiveQuotes, liveReady]);

  return (
    <LiveEquityContext.Provider value={value}>
      {children}
    </LiveEquityContext.Provider>
  );
}

export function useLiveEquity(): LiveEquityContextValue {
  const ctx = useContext(LiveEquityContext);
  if (!ctx) {
    throw new Error("useLiveEquity must be used within LiveEquityProvider");
  }
  return ctx;
}

export function useLiveEquityOptional(): LiveEquityContextValue | null {
  return useContext(LiveEquityContext);
}
