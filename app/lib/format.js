export function formatBytes(bytes) {
  if (!bytes) return "—";
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

export function modelLabel(model) {
  return model === "cgb" ? "GBC" : "DMG";
}

function dateFormatter(options, empty) {
  const formatter = new Intl.DateTimeFormat(undefined, options);
  return (timestamp) => {
    if (!timestamp) return empty;
    const time = new Date(timestamp).getTime();
    if (!Number.isFinite(time)) return empty;
    return formatter.format(time).toUpperCase();
  };
}

export const formatSavedAt = dateFormatter(
  {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  },
  "EMPTY",
);

export const formatLibraryDate = dateFormatter(
  {
    month: "short",
    day: "numeric",
    year: "numeric",
  },
  "NEVER",
);
