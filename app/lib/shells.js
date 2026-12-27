// The cases each console can wear. The first one is the default. Their plastics
// are at the top of hardware.css, and docs/workbench.md says where they came from.
// Editions named after somebody's brand get a joke here. editionNames.js holds the
// real names, and stays out of public builds.
export const SHELLS = {
  dmg: [
    { id: "grey", label: "Original Grey" },
    { id: "black", label: "Deep Black" },
    { id: "red", label: "Radiant Red" },
    { id: "yellow", label: "Vibrant Yellow" },
    { id: "green", label: "Gorgeous Green" },
    { id: "blue", label: "Cool Blue" },
    { id: "white", label: "Traditional White" },
    { id: "transparent", label: "High Tech Transparent", seeThrough: true },
    { id: "lab", label: "GAMEBOY LAB", special: true, paint: "settled" },
    { id: "crimson", label: "Manchester Untied", special: true },
    { id: "blaze", label: "Electronics Bootique", special: true },
    { id: "coal", label: "Warrio", special: true },
    { id: "hotpink", label: "Curby Pink", special: true },
    { id: "heart", label: "Pink Heart", special: true },
  ],
  cgb: [
    { id: "grape", label: "Grape" },
    { id: "berry", label: "Berry" },
    { id: "kiwi", label: "Kiwi" },
    { id: "dandelion", label: "Dandelion" },
    { id: "teal", label: "Teal" },
    { id: "atomic", label: "Atomic Purple", seeThrough: true },
    { id: "clear", label: "Clear", seeThrough: true },
    { id: "lab", label: "GAMEBOY LAB", special: true, paint: "poured" },
    { id: "aussie", label: "Ozzy! Ozzy! Ozzy!", special: true, seeThrough: true },
    { id: "sunny", label: "Pokeymon Yellow", special: true },
    { id: "gold", label: "Pokeymon Gold & Sliver", special: true },
    { id: "pearl", label: "Pokeymon Centre", special: true },
    { id: "birthday", label: "Pokeymon Centre 3rd Birthday", special: true },
    { id: "emerald", label: "Pokeymon Pinbowl", special: true, seeThrough: true },
    { id: "sky", label: "Pokeymon Clear Blue", special: true, seeThrough: true },
    { id: "blossom", label: "Hullo Kitty", special: true },
    { id: "rose", label: "Cardcapper Sakura", special: true },
    { id: "clear-pink", label: "Sakura Warts", special: true, seeThrough: true },
    { id: "clear-orange", label: "Daiei Squawks", special: true, seeThrough: true },
    { id: "golden", label: "Tommy Hilldigger", special: true },
    { id: "water", label: "Tsutayeah Water Blue", special: true, seeThrough: true },
    { id: "seaglass", label: "Lawnson", special: true, seeThrough: true },
    { id: "clear-blue", label: "BANA Skeleton Blue", special: true, seeThrough: true },
    { id: "ice", label: "Ice Blue", special: true, seeThrough: true },
    { id: "midnight", label: "Midnight Blue", special: true, seeThrough: true },
    { id: "clear-green", label: "Clear Green", special: true, seeThrough: true },
    { id: "clear-black", label: "Clear Black", special: true, seeThrough: true },
  ],
};

export const findShell = (model, id) => SHELLS[model].find((shell) => shell.id === id);
