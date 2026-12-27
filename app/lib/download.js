export function safeFileStem(value) {
  return (value || "game")
    .replace(/\.(gbc?|sav)$/i, "")
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    || "game";
}

export function downloadBytes(bytes, name, type = "application/octet-stream") {
  const blob = new window.Blob([bytes], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  // Some browsers read the file after the click has returned.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
