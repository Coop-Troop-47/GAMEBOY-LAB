import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { sweepTheme } from "./lib/themeSweep";
import { useMediaQuery } from "./useMediaQuery";

export function useDeskTheme(theme) {
  const systemTheme = useMediaQuery("(prefers-color-scheme: dark)") ? "dark" : "light";
  const chosenTheme = theme === "system" ? systemTheme : theme;
  // The desk keeps its old theme until the sweep has captured it.
  const [resolvedTheme, setResolvedTheme] = useState(chosenTheme);
  const sweptTheme = useRef(chosenTheme);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    if (sweptTheme.current === chosenTheme) return;
    sweptTheme.current = chosenTheme;
    sweepTheme(() => setResolvedTheme(chosenTheme));
  }, [chosenTheme]);

  return resolvedTheme;
}
