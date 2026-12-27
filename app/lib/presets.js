export const AUDIO_LATENCY_PRESETS = {
  minimal: { label: "Minimal", target: 384, maximum: 1536 },
  low: { label: "Low", target: 768, maximum: 2816 },
  balanced: { label: "Balanced", target: 1280, maximum: 3328 },
  stable: { label: "Stable", target: 2560, maximum: 5120 },
  deep: { label: "Deep", target: 4096, maximum: 8192 },
};

export function audioPresetAtRate(preset, sampleRate = 48000) {
  const scale = Math.max(8000, sampleRate) / 48000;
  return {
    ...preset,
    target: Math.max(128, Math.round(preset.target * scale)),
    maximum: Math.max(640, Math.round(preset.maximum * scale)),
  };
}

export const CATCH_UP_BUDGETS = {
  cool: { label: "Cool", milliseconds: 4 },
  balanced: { label: "Balanced", milliseconds: 8 },
  aggressive: { label: "Aggressive", milliseconds: 14 },
};

export const FRAME_SKIP_PRESETS = {
  off: { label: "Off", frames: 0 },
  one: { label: "Skip 1", frames: 1 },
  two: { label: "Skip 2", frames: 2 },
  auto: { label: "Auto", frames: "auto" },
};
