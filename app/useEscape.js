import { useEffect } from "react";

// Escape answers a safety prompt first. Otherwise it closes the open drawer.
export function useEscape({
  settingsLocked, anyDrawerOpen, closeDrawers, bindingTarget, pendingModel, cancelModelSwitch,
  pendingRestore, cancelSaveRestore, unsupportedCart, dismissUnsupportedCart,
}) {
  useEffect(() => {
    // A console switched while paused is still starting until its drawer closes.
    if (settingsLocked || !anyDrawerOpen || pendingModel || pendingRestore || unsupportedCart || bindingTarget) return;
    const escape = event => {
      if (event.key === "Escape" && !event.defaultPrevented) closeDrawers();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [settingsLocked, anyDrawerOpen, pendingModel, pendingRestore, unsupportedCart, bindingTarget, closeDrawers]);

  useEffect(() => {
    if (!pendingModel && !pendingRestore && !unsupportedCart) return undefined;
    const cancelSafetyPrompt = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (unsupportedCart) dismissUnsupportedCart();
      else if (pendingRestore) cancelSaveRestore();
      else cancelModelSwitch();
    };
    window.addEventListener("keydown", cancelSafetyPrompt, { capture: true });
    return () => window.removeEventListener("keydown", cancelSafetyPrompt, true);
  }, [
    cancelModelSwitch,
    cancelSaveRestore,
    dismissUnsupportedCart,
    pendingModel,
    pendingRestore,
    unsupportedCart,
  ]);
}
