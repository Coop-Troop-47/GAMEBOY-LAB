import assert from "node:assert/strict";
import test from "node:test";
import { createLabel, isCurrentLabel } from "../app/lib/labels/label.js";
import { layOutTitle, plainTitle, traceTitle } from "../app/lib/labels/lettering.js";
import { SIZE } from "../app/lib/labels/pixels.js";
import { themeFor } from "../app/lib/labels/scenes.js";

const svg = (...game) => decodeURIComponent(createLabel(...game));
const TITLES = [
  "X", "2048", "Star Voyager", "Geometrix", "Supercalifragilistic", "Libbet and the Magic Floor", "Rex Ronan - Experimental Surgeon",
  "The Legend of the Seven Dragons of the Northern Sea", "Big Quest: The King's Return", "µCity", "Pokémon", "-", ":", "",
  "A Very Long Name With Many Many Words That Never Ends And Goes On Forever",
];

test("a game always gets the same self-contained label", () => {
  const label = createLabel("Star Voyager", "gb", "aabbccdd");
  assert.match(label, /^data:image\/svg\+xml;charset=utf-8,/);
  assert.equal(label, createLabel("Star Voyager", "gb", "aabbccdd"));
  assert.notEqual(label, createLabel("Star Voyager", "gb", "aabbccde"));
  assert.notEqual(label, createLabel("Star Voyager", "gbc", "aabbccdd"));
  assert.doesNotMatch(svg("Star Voyager", "gb", "aabbccdd"), /<(image|foreignObject|text|style)|href/);
});

test("Game Boy labels print in four shades", () => {
  for (const [index, title] of TITLES.entries()) {
    const colours = new Set(svg(title, "gb", `${index}`).match(/#[0-9a-f]{6}/g));
    assert.ok(colours.size <= 4, `${title}: ${[...colours]}`);
  }
});

test("every title keeps to its own space with even margins", () => {
  for (const title of TITLES) {
    const { dots } = traceTitle(title);
    const columns = [];
    dots.forEach((kind, at) => {
      if (!kind) return;
      columns.push(at % SIZE);
      const row = Math.floor(at / SIZE);
      assert.ok(row >= 7 && row <= 50, `${title} reaches row ${row}`);
    });
    const [left, right] = [Math.min(...columns), SIZE - 1 - Math.max(...columns)];
    assert.ok(left >= 5 && Math.abs(left - right) <= 3, `${title} has margins ${left} and ${right}`);
  }
});

test("short linking words are small and the rest of a title is big", () => {
  assert.deepEqual(
    layOutTitle("Libbet and the Magic Floor").map(({ text, small = false }) => [text, small]),
    [["LIBBET", false], ["AND THE", true], ["MAGIC FLOOR", false]],
  );
  assert.deepEqual(layOutTitle("Rex Ronan - Experimental Surgeon").map(({ text }) => text), ["REX RONAN", "EXPERIMENTAL", "SURGEON"]);
});

test("whole words in the title choose the scene", () => {
  const theme = (title) => themeFor(plainTitle(title), 0);
  assert.equal(theme("Max Pirate"), "sea");
  assert.equal(theme("Haunted Manor II"), "spooky");
  assert.equal(theme("Super Pocket Golf"), "sport");
  assert.notEqual(theme("Restart"), "space");
  assert.notEqual(theme("Grace"), "race");
});

test("titles in other alphabets and awkward characters are written safely", () => {
  assert.match(svg("ポケット忍者", "gbc", "1"), /<text[^>]*>ポケット忍者<\/text>/);
  assert.match(svg("Привет мир", "gbc", "1"), />Привет<\/text><text[^>]*>мир</);
  assert.match(svg("<b> & [x]", "gb", "1"), />&lt;b&gt; &amp;<\/text>|>&lt;b&gt;<\/text>/);
  assert.doesNotThrow(() => createLabel("bad \ud800 \u0000", "gb", "not hex"));
});

test("only labels in an older design are drawn again", () => {
  assert.ok(isCurrentLabel(createLabel("X", "gbc", "1")));
  assert.ok(!isCurrentLabel("data:image/svg+xml;charset=utf-8,%3Csvg%3E"));
  assert.ok(!isCurrentLabel(undefined));
});
