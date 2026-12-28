import { useEffect, useState } from "react";
import { BUILT_IN_COUNT } from "./lib/builtInRoms";
import { findAvailableUpdate } from "./version";

const CHECK_INTERVAL = 6 * 60 * 60 * 1000;

export function useUpdateCheck() {
  const [availableUpdate, setAvailableUpdate] = useState(null);

  useEffect(() => {
    if (BUILT_IN_COUNT) return;
    let stopped = false;
    let requested = false;
    let offered = "";
    let due = Date.now() + 1200;
    let timer;
    const schedule = () => {
      window.clearTimeout(timer);
      if (stopped || requested || document.hidden || !window.navigator.onLine) return;
      timer = window.setTimeout(check, Math.max(0, due - Date.now()));
    };
    async function check() {
      if (document.hidden || !window.navigator.onLine) return;
      requested = true;
      const controller = new window.AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 12000);
      try {
        const update = await findAvailableUpdate(window.fetch, controller.signal);
        if (!stopped && update && update.version !== offered) {
          offered = update.version;
          setAvailableUpdate(update);
        }
      } catch {
        // Offline play is unaffected.
      } finally {
        window.clearTimeout(timeout);
        requested = false;
        due = Date.now() + CHECK_INTERVAL;
        schedule();
      }
    }
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("online", schedule);
    schedule();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("online", schedule);
    };
  }, []);

  return [availableUpdate, setAvailableUpdate];
}
