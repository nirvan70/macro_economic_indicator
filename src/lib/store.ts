import { promises as fs } from "fs";
import path from "path";
import type { DataStore, IndicatorId, Observation } from "./types";

const BUNDLE_STORE_PATH = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "data",
  "store.json",
);

/** On Vercel the deploy filesystem is read-only; /tmp is writable but ephemeral. */
function runtimeStorePath(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join("/tmp", "korea-macro-store.json");
  }
  return BUNDLE_STORE_PATH;
}

export function emptyStore(): DataStore {
  return {
    updatedAt: new Date().toISOString(),
    observations: {} as DataStore["observations"],
    factors: [],
    upcoming: [],
    pendingNotifications: [],
  };
}

export async function readStore(): Promise<DataStore> {
  const runtimePath = runtimeStorePath();
  if (runtimePath !== BUNDLE_STORE_PATH) {
    try {
      const raw = await fs.readFile(
        /*turbopackIgnore: true*/ runtimePath,
        "utf8",
      );
      return JSON.parse(raw) as DataStore;
    } catch {
      // fall through to bundled store
    }
  }
  try {
    const raw = await fs.readFile(
      /*turbopackIgnore: true*/ BUNDLE_STORE_PATH,
      "utf8",
    );
    return JSON.parse(raw) as DataStore;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[store] read failed (${BUNDLE_STORE_PATH}): ${message}`);
    // Keep the site up on hosts where the large JSON was not traced into the
    // serverless bundle; cards will simply show empty until data is available.
    return emptyStore();
  }
}

/**
 * Persist store. Never throws on read-only hosts (Vercel): returns false instead
 * so page renders / APIs can still return fresh in-memory values.
 */
export async function writeStore(store: DataStore): Promise<boolean> {
  const target = runtimeStorePath();
  const payload = `${JSON.stringify(store)}\n`;
  try {
    await fs.writeFile(target, payload, "utf8");
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[store] write failed (${target}): ${message}`);
    // Last resort: try /tmp even outside Vercel detection.
    if (target !== path.join("/tmp", "korea-macro-store.json")) {
      try {
        await fs.writeFile(
          path.join("/tmp", "korea-macro-store.json"),
          payload,
          "utf8",
        );
        return true;
      } catch (inner) {
        const innerMessage =
          inner instanceof Error ? inner.message : String(inner);
        console.warn(`[store] /tmp write failed: ${innerMessage}`);
      }
    }
    return false;
  }
}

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
