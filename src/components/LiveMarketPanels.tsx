"use client";

import { useLiveEquity } from "@/components/LiveEquityProvider";
import { GraphBuilderSection } from "@/components/GraphBuilderSection";
import { HistoryTeasers } from "@/components/HistoryTeasers";
import { MoversSummary } from "@/components/MoversSummary";
import { SummaryCards } from "@/components/SummaryCards";

export function LiveMoversSummary() {
  const { snapshots, store } = useLiveEquity();
  return <MoversSummary snapshots={snapshots} store={store} />;
}

export function LiveSummaryCards() {
  const { snapshots, store } = useLiveEquity();
  return <SummaryCards snapshots={snapshots} store={store} />;
}

export function LiveGraphBuilderSection() {
  const { snapshots, store } = useLiveEquity();
  return <GraphBuilderSection snapshots={snapshots} store={store} />;
}

export function LiveHistoryTeasers() {
  const { snapshots, store } = useLiveEquity();
  return <HistoryTeasers snapshots={snapshots} store={store} />;
}
