import { useEffect, useState } from "react";
import { BUILT_IN_COUNT } from "./lib/builtInRoms";
import { findAvailableUpdate } from "./version";

export function useUpdateCheck() {
  const [availableUpdate, setAvailableUpdate] = useState(null);

  useEffect(() => {
    // Updates are the public build, which has no built-in games to replace these.
    if (BUILT_IN_COUNT) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const update = await findAvailableUpdate();
        if (!cancelled && update) setAvailableUpdate(update);
      } catch {
        // The app has to work offline, so a failed check says nothing.
      }
    }, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return [availableUpdate, setAvailableUpdate];
}
