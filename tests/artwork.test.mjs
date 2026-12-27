import assert from "node:assert/strict";
import test from "node:test";
import { coverNames, crc32, readGameList } from "../app/lib/artwork.js";
import { readTitle, titleMatch } from "../app/lib/gameTitles.js";

const list = (...names) => names.map((name, i) => (
  `game (\n\tname "${name}"\n\tregion "USA"\n\trom ( name "${name}.gb" size 32768 crc ${`${i + 1}`.padStart(8, "0")} md5 00 sha1 00 )\n)\n`
)).join("");
const GAMES = [
  ...readGameList(list(
    "Star Hopper (Japan)",
    "Star Hopper (USA) (Proto)",
    "Star Hopper (World) (Star Hopper Collection)",
    "Star Hopper (USA, Europe) (Rev 1) (SGB Enhanced)",
    "Star Hopper II - The Long Way Home (USA)",
    "Star Hopper II - Nagai Tabi (Japan)",
    "Quest of Zil, The - Moon's Edge (USA)",
    "Quest of Zil, The - Tides of Ages (USA)",
    "Quest of Zil, The - Tides of Seasons (USA)",
    "Monster - Red Version (USA)",
    "Monster - Blue Version (USA)",
  ), "gb"),
  ...readGameList(list("Quest of Zil, The - Moon's Edge DX (USA)", "Star Hopper Deluxe (Europe) (GB Compatible)"), "gbc"),
];
const names = (fileName, crc = "") => coverNames(GAMES, { crc, fileName, title: "", system: "gb" }).map(({ name }) => name);

test("matches No-Intro checksums", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), "CBF43926");
});

test("a checksum settles which game it is, whatever the file is called", () => {
  assert.equal(names("game (3).gb", "00000001")[0], "Star Hopper (Japan)");
  // Its other releases follow, in case only they have a cover. Later collections
  // and prototypes come last.
  assert.deepEqual(names("game (3).gb", "00000001").slice(1), [
    "Star Hopper (USA, Europe) (Rev 1) (SGB Enhanced)",
    "Star Hopper (World) (Star Hopper Collection)",
    "Star Hopper (USA) (Proto)",
  ]);
});

test("finds a game from the ways people name their files", () => {
  const first = {
    "star_hopper.gb": "Star Hopper (USA, Europe) (Rev 1) (SGB Enhanced)",
    "Star Hopper (J) [!].gb": "Star Hopper (Japan)",
    "0042 - Star Hopper (UE) (V1.1).gb": "Star Hopper (USA, Europe) (Rev 1) (SGB Enhanced)",
    "StarHopper2.gb": "Star Hopper II - The Long Way Home (USA)",
    "Star Hopper 2 (J).gb": "Star Hopper II - Nagai Tabi (Japan)",
    "Star Hopper DX.gbc": "Star Hopper Deluxe (Europe) (GB Compatible)",
    "The Quest of Zil - Moon's Edge.gb": "Quest of Zil, The - Moon's Edge (USA)",
    "Moons Edge.gb": "Quest of Zil, The - Moon's Edge (USA)",
    "Zil Moons Edge DX.gbc": "Quest of Zil, The - Moon's Edge DX (USA)",
    "Tides of Ages.gb": "Quest of Zil, The - Tides of Ages (USA)",
    "Monster Red.gb": "Monster - Red Version (USA)",
    "Star Hoper.gb": "Star Hopper (USA, Europe) (Rev 1) (SGB Enhanced)",
  };
  for (const [fileName, expected] of Object.entries(first)) assert.equal(names(fileName)[0], expected, fileName);
});

test("doesn't put the wrong game's cover on a cartridge", () => {
  for (const fileName of ["Star Hopper 3.gb", "Monster.gb", "Monster Brown.gb", "The Quest of Zil.gb", "Star.gb", "(USA).gb", ".gb"]) {
    assert.deepEqual(names(fileName), [], fileName);
  }
  assert.equal(titleMatch(readTitle("Tides of Ages"), readTitle("Tides of Seasons")), 0);
});
