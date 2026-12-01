import type { IndicatorSnapshot } from "@/lib/analysis";
import type { DataStore, Observation } from "@/lib/types";

export type KrEquityId = "kospi" | "kosdaq";

export type KrEquityQuotes = Partial<Record<KrEquityId, Observation>>;

/** Merge live Yahoo prints into store series (by period) and patch snapshots. */
export function applyKrEquityLive(
  snapshots: IndicatorSnapshot[],
  store: DataStore,
  quotes: KrEquityQuotes | null,
): { snapshots: IndicatorSnapshot[]; store: DataStore } {
  if (!quotes || (!quotes.kospi && !quotes.kosdaq)) {
    return { snapshots, store };
  }

  const observations = { ...store.observations };
  const ids = (Object.keys(quotes) as KrEquityId[]).filter(
    (id) => quotes[id] != null,
  );

  for (const id of ids) {
    const quote = quotes[id]!;
    const series = [...(observations[id] ?? [])];
    const idx = series.findIndex((row) => row.period === quote.period);
    if (idx >= 0) {
      series[idx] = quote;
    } else {
      series.push(quote);
      series.sort((a, b) => a.period.localeCompare(b.period));
    }
    observations[id] = series;
  }

  const nextStore: DataStore = { ...store, observations };

  const nextSnapshots = snapshots.map((snap) => {
    if (snap.id !== "kospi" && snap.id !== "kosdaq") return snap;
    const quote = quotes[snap.id];
    if (!quote) return snap;
    const series = observations[snap.id] ?? [];
    const prev =
      series.length >= 2 ? series[series.length - 2] : undefined;
    // If quote is mid-series (same day overwrite), previous is prior period.
    const prior =
      series.filter((row) => row.period < quote.period).at(-1) ??
      (prev && prev.period !== quote.period ? prev : undefined);
    const digits = snap.valueDigits;
    const delta =
      prior != null
        ? Number((quote.value - prior.value).toFixed(digits))
        : snap.delta;
    return {
      ...snap,
      period: quote.period,
      value: quote.value,
      previousValue: prior?.value ?? snap.previousValue,
      delta,
      releasedAt: quote.releasedAt,
      sourceUrl: quote.sourceUrl ?? snap.sourceUrl,
    };
  });

  return { snapshots: nextSnapshots, store: nextStore };
}
