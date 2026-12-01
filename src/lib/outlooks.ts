import { fetchBokOutlook } from "@/lib/sources/bok-outlook";
import { fetchImfOutlook } from "@/lib/sources/imf-outlook";
import type { InstitutionOutlook } from "@/lib/sources/outlook-types";
import {
  readOutlookCache,
  writeOutlookCache,
} from "@/lib/outlook-store";
import { readStore } from "@/lib/store";

/** Skip automatic startup re-check if last check was within this window. */
export const OUTLOOK_CHECK_TTL_MS = 60 * 60 * 1000;

function outlookFingerprint(o: InstitutionOutlook): string {
  return [
    o.institution,
    o.title,
    o.publishedAt,
    o.growthThisYear,
    o.growthNextYear,
    o.cpiThisYear ?? "",
    o.cpiNextYear ?? "",
    o.sourceUrl,
  ].join("|");
}

function sameOutlook(
  a: InstitutionOutlook | undefined,
  b: InstitutionOutlook,
): boolean {
  if (!a) return false;
  return outlookFingerprint(a) === outlookFingerprint(b);
}

export type OutlookRefreshResult = {
  outlooks: InstitutionOutlook[];
  updated: string[];
  checkedAt: string;
  fromCache: boolean;
  persisted?: boolean;
};

function orderOutlooks(list: InstitutionOutlook[]): InstitutionOutlook[] {
  const rank: Record<string, number> = { bok: 0, imf: 1 };
  return list
    .filter((row) => row.institution === "bok" || row.institution === "imf")
    .sort((a, b) => (rank[a.institution] ?? 9) - (rank[b.institution] ?? 9));
}

function isServerlessHost(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

export async function readStoredOutlooks(): Promise<{
  outlooks: InstitutionOutlook[];
  checkedAt?: string;
}> {
  const cache = await readOutlookCache();
  if (cache?.outlooks?.length) {
    return {
      outlooks: orderOutlooks(cache.outlooks),
      checkedAt: cache.outlooksCheckedAt,
    };
  }

  // Legacy fallback: outlooks embedded in the large store.json
  try {
    const store = await readStore();
    return {
      outlooks: orderOutlooks(store.outlooks ?? []),
      checkedAt: store.outlooksCheckedAt,
    };
  } catch {
    return { outlooks: [] };
  }
}

/**
 * Fetch BOK / IMF outlooks and persist when values change.
 * Uses a small outlooks.json (or /tmp on Vercel) — never rewrites 15MB store.json.
 */
export async function refreshInstitutionOutlooks(opts?: {
  force?: boolean;
  log?: (message: string) => void;
}): Promise<OutlookRefreshResult> {
  const force = Boolean(opts?.force);
  const log = opts?.log ?? (() => undefined);

  const stored = await readStoredOutlooks();
  const cached = stored.outlooks;
  const checkedAt = stored.checkedAt;

  if (!force && checkedAt) {
    const age = Date.now() - Date.parse(checkedAt);
    if (Number.isFinite(age) && age >= 0 && age < OUTLOOK_CHECK_TTL_MS) {
      log(`[outlook] skip re-check (age ${Math.round(age / 1000)}s)`);
      return {
        outlooks: cached,
        updated: [],
        checkedAt,
        fromCache: true,
        persisted: true,
      };
    }
  }

  log("[outlook] fetching BOK · IMF…");
  const [bok, imf] = await Promise.all([fetchBokOutlook(), fetchImfOutlook()]);
  const fresh = orderOutlooks([bok, imf]);
  const prevById = new Map(cached.map((row) => [row.institution, row]));
  const updated: string[] = [];
  for (const row of fresh) {
    if (!sameOutlook(prevById.get(row.institution), row)) {
      updated.push(row.institution);
    }
  }

  const now = new Date().toISOString();
  const persisted = await writeOutlookCache({
    outlooks: fresh,
    outlooksCheckedAt: now,
    outlooksUpdatedAt: updated.length > 0 ? now : undefined,
  });

  log(
    updated.length > 0
      ? `[outlook] updated: ${updated.join(", ")} (persisted=${persisted})`
      : `[outlook] no change (persisted=${persisted})`,
  );

  return {
    outlooks: fresh,
    updated,
    checkedAt: now,
    fromCache: false,
    persisted,
  };
}

/**
 * Homepage display path.
 * On serverless hosts, prefer cached values so SSR never blocks on
 * outbound scrapes (common Vercel timeout cause). Client button refreshes live.
 */
export async function getOutlooksForDisplay(): Promise<InstitutionOutlook[]> {
  try {
    const { outlooks } = await readStoredOutlooks();
    if (isServerlessHost()) {
      if (outlooks.length > 0) return outlooks;
      const [bok, imf] = await Promise.all([
        fetchBokOutlook(),
        fetchImfOutlook(),
      ]);
      return orderOutlooks([bok, imf]);
    }

    const result = await refreshInstitutionOutlooks({ force: false });
    if (result.outlooks.length > 0) return result.outlooks;

    const [bok, imf] = await Promise.all([fetchBokOutlook(), fetchImfOutlook()]);
    return orderOutlooks([bok, imf]);
  } catch (error) {
    console.error("[outlook] getOutlooksForDisplay failed", error);
    try {
      const [bok, imf] = await Promise.all([
        fetchBokOutlook(),
        fetchImfOutlook(),
      ]);
      return orderOutlooks([bok, imf]);
    } catch {
      return [];
    }
  }
}
