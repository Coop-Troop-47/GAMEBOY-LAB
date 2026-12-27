// Compares the names people give their files with the names used by cover
// collections, which follow the No-Intro style:
// "Legend of Zelda, The - Link's Awakening DX (USA, Europe) (Rev 2)".

const SAME_WORD = { ii: "2", iii: "3", iv: "4", vi: "6", vii: "7", viii: "8", ix: "9", deluxe: "dx" };
const FILLER = new Set(["the", "a", "an", "and"]);
const REGION_LETTERS = { U: "USA", E: "Europe", J: "Japan", W: "World", F: "France", G: "Germany", S: "Spain", I: "Italy" };

export function fileStem(fileName) {
  return String(fileName || "").replace(/\.(gbc?|zip)$/i, "").trim();
}

// The name without its extension, region, revision or dump tags.
export function bareTitle(name) {
  return fileStem(name)
    .replace(/\[[^\]]*]|\([^)]*\)/g, " ")
    .replace(/^\s*\d{4} - /, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordsOf(text) {
  return (text
    .normalize("NFKD")
    .replace(/\p{Diacritic}|['’]/gu, "")
    .toLowerCase()
    .match(/\p{L}+|\p{N}+/gu) || [])
    .map((word) => SAME_WORD[word] || word)
    .filter((word) => !FILLER.has(word));
}

// A title's words, and the shorter names its parts make: "Mega Man" and
// "Dr. Wily's Revenge" from "Mega Man - Dr. Wily's Revenge".
export function readTitle(name) {
  const parts = bareTitle(name).split(/\s+[-–—]\s+|:\s+/).map(wordsOf).filter((part) => part.length);
  const words = parts.flat();
  const shorter = parts.slice(1).flatMap((_, i) => [parts.slice(0, i + 1).flat(), parts.slice(i + 1).flat()]);
  return {
    words,
    key: words.join(""),
    numbers: words.filter((word) => /^\p{N}/u.test(word)).join(),
    shorter: shorter.map((part) => part.join("")),
  };
}

// How many letters to add, drop or change to turn one word into the other.
export function editsBetween(a, b, limit = Infinity) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    if (Math.min(...next) > limit) return limit + 1;
    row = next;
  }
  return row[b.length];
}

// How well two titles agree: 1 for the same title, 0 for different games.
// A sequel's number has to match, so "Super Mario Land" never finds the second.
export function titleMatch(wanted, known) {
  if (!wanted.key || !known.key) return 0;
  if (wanted.key === known.key) return 1;
  if (known.shorter.includes(wanted.key)) return 0.9;
  if (known.words.length > 1 && wanted.shorter[0] === known.key) return 0.9;
  if (wanted.numbers !== known.numbers) return 0;
  if (wanted.words.length > 1 && wanted.words.every((word) => known.words.includes(word))) {
    const extra = known.words.filter((word) => !wanted.words.includes(word) && word !== "version").length;
    if (extra <= wanted.words.length + 1) return 0.8 - extra / 100;
  }
  const allowed = Math.floor(wanted.key.length / 8);
  if (allowed) {
    const edits = editsBetween(wanted.key, known.key, allowed);
    if (edits <= allowed) return 0.6 - edits / 100;
  }
  return 0;
}

export function regionsOf(name) {
  const tags = [...String(name).matchAll(/\(([^)]*)\)/g)].map((match) => match[1]);
  return new Set(tags.flatMap((tag) => (
    /^[UEJWFGSI]{1,3}$/.test(tag) ? [...tag].map((letter) => REGION_LETTERS[letter]) : tag.split(/,\s*/)
  )));
}
