import type { DataStore, IndicatorId, Observation } from "./types";

export function latestObservation(
  store: DataStore,
  id: IndicatorId,
): Observation | undefined {
  const series = store.observations[id] ?? [];
  // FedWatch outlook is ordered nearest meeting → later; headline uses the next FOMC.
  if (id === "fedwatchHike") return series[0];
  return series[series.length - 1];
}

export function previousObservation(
  store: DataStore,
  id: IndicatorId,
): Observation | undefined {
  const series = store.observations[id] ?? [];
  if (id === "fedwatchHike") {
    return series.length >= 2 ? series[1] : undefined;
  }
  return series.length >= 2 ? series[series.length - 2] : undefined;
}
