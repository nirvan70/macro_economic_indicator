"use client";

import { useCallback, useEffect, useState } from "react";
import {
  loadHiddenCardIds,
  saveHiddenCardIds,
} from "@/lib/card-visibility";
import type { IndicatorId } from "@/lib/types";

/**
 * Persist which summary cards are hidden (unchecked).
 * Missing / new indicators default to visible.
 */
export function useCardVisibility() {
  const [hidden, setHidden] = useState<Set<IndicatorId>>(() => new Set());
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHidden(loadHiddenCardIds());
    setHydrated(true);

    const sync = () => setHidden(loadHiddenCardIds());
    window.addEventListener("storage", sync);
    window.addEventListener("korea-macro:card-visibility", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("korea-macro:card-visibility", sync);
    };
  }, []);

  const isVisible = useCallback(
    (id: IndicatorId) => !hidden.has(id),
    [hidden],
  );

  const setVisible = useCallback((id: IndicatorId, visible: boolean) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (visible) next.delete(id);
      else next.add(id);
      saveHiddenCardIds(next);
      return next;
    });
  }, []);

  const setGroupVisibility = useCallback(
    (ids: IndicatorId[], visible: boolean) => {
      setHidden((prev) => {
        const next = new Set(prev);
        for (const id of ids) {
          if (visible) next.delete(id);
          else next.add(id);
        }
        saveHiddenCardIds(next);
        return next;
      });
    },
    [],
  );

  return { hidden, hydrated, isVisible, setVisible, setGroupVisibility };
}
