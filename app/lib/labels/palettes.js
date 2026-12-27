// Label colours, each ramp from dark to light. A Game Boy label prints in one
// ramp of four shades. A Color label has a ramp each for the sky, the land and
// the bright things.
const GAME_BOY = [
  ["#12302b", "#2f6b4f", "#8fb84a", "#e6f2b0"],
  ["#1d1f4a", "#3d55a8", "#7fb0dc", "#eef3e2"],
  ["#3a1626", "#a03a45", "#ee8a5a", "#fdeec2"],
  ["#2b1a4a", "#7a45a6", "#dd86b8", "#fbeadb"],
  ["#2a221c", "#7d5a3a", "#d3a15c", "#f7ecc9"],
  ["#0f2f3d", "#1f7f86", "#6fd0b4", "#f3f4d8"],
];
const COLOR = [
  {
    sky: ["#24164f", "#6b2a92", "#e4527f", "#ffc27a"],
    land: ["#141b3d", "#23456b", "#2f8f86", "#a6e06b"],
    bright: ["#8c1f3f", "#f0483e", "#ffa52e", "#fff1a0"],
  },
  {
    sky: ["#123a86", "#2a7fd0", "#62c8ee", "#e2fbf0"],
    land: ["#17403d", "#2a7d46", "#6cc04a", "#d8f07a"],
    bright: ["#7c1d57", "#e2386f", "#ff8d6b", "#ffe7b0"],
  },
  {
    sky: ["#0b1233", "#1f2c78", "#5a45c0", "#c07be8"],
    land: ["#10203a", "#1e5468", "#2fa59b", "#b0f5c8"],
    bright: ["#96203f", "#ff5081", "#ffa66b", "#fff3a8"],
  },
  {
    sky: ["#0f4a58", "#1f938f", "#7fdcae", "#fbf7c0"],
    land: ["#3a1d4d", "#7b3170", "#c9507c", "#ffab84"],
    bright: ["#9a3412", "#f0702a", "#ffc23c", "#fff6b8"],
  },
  {
    sky: ["#5a1330", "#c2304a", "#ff8350", "#ffe08a"],
    land: ["#23133f", "#4b2a78", "#8a4db0", "#e79ad8"],
    bright: ["#0f5a68", "#22b0a8", "#8df0c4", "#f6ffe0"],
  },
];

// `tone(shade, colour)` gives a Game Boy label one of its four shades and a
// Color label the colour.
export function labelPalette(system, choice) {
  if (system === "gbc") {
    const tone = (shade, colour) => colour;
    return { ...COLOR[choice % COLOR.length], ink: "#17191e", white: "#fdfcf5", tone };
  }
  const shades = GAME_BOY[choice % GAME_BOY.length];
  const tone = (shade) => shades[shade];
  return { sky: shades, land: shades, bright: shades, ink: shades[0], white: shades[3], tone };
}
