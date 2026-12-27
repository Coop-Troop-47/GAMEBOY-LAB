import { useMemo, useSyncExternalStore } from "react";

export function useMediaQuery(query) {
  const media = useMemo(() => {
    const match = window.matchMedia(query);
    return {
      subscribe(listener) {
        match.addEventListener("change", listener);
        return () => match.removeEventListener("change", listener);
      },
      snapshot: () => match.matches,
    };
  }, [query]);
  return useSyncExternalStore(media.subscribe, media.snapshot);
}
