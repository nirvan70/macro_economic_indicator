import type { IndicatorId } from "@/lib/types";

export const CARD_VISIBILITY_STORAGE_KEY = "korea-macro:hidden-summary-cards";

export function parseHiddenCardIds(raw: string | null): Set<IndicatorId> {
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((id): id is IndicatorId => typeof id === "string"),
    );
  } catch {
    return new Set();
  }
}

export function loadHiddenCardIds(): Set<IndicatorId> {
  if (typeof window === "undefined") return new Set();
  return parseHiddenCardIds(
    window.localStorage.getItem(CARD_VISIBILITY_STORAGE_KEY),
  );
}

export function saveHiddenCardIds(hidden: Set<IndicatorId>): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    CARD_VISIBILITY_STORAGE_KEY,
    JSON.stringify([...hidden]),
  );
  window.dispatchEvent(new Event("korea-macro:card-visibility"));
}
