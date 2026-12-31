import { useEffect, useEffectEvent } from "react";
import { tiltable } from "./lib/consoleTilt";

// A mouse can take hold of the console and turn it about while nothing else moves it.
// The game goes on playing.
export function useConsoleTilt({ rigRef, model, form, level, free, isChanging }) {
  const ready = useEffectEvent(() => free && !isChanging());
  const wheel = useEffectEvent(() => level);
  useEffect(
    () => tiltable(rigRef.current, { ready: () => ready(), level: () => wheel() }),
    [rigRef, model, form],
  );
}
