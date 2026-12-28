import assert from "node:assert/strict";
import test from "node:test";
import { formatLibraryDate, formatSavedAt } from "../app/lib/format.js";
import { readRomTitle } from "../app/lib/gameboy.js";
import { readLibrarySaveMeta } from "../app/lib/saveSlots.js";
import { SaveStore } from "../app/lib/saveStore.js";
import {
  getLibraryRom,
  librarySummary,
  hashBytes,
  identifyRom,
  identifyRomTitle,
  sortLibraryRecords,
} from "../app/lib/romLibrary.js";

test("reads cartridge titles without leaking binary header fields", () => {
  const dmg = new Uint8Array(0x150);
  dmg.set(new TextEncoder().encode("SUPER MARIO LAND"), 0x134);
  assert.equal(readRomTitle(dmg), "SUPER MARIO LAND");

  const gbc = new Uint8Array(0x150);
  gbc.set(new TextEncoder().encode("POKEMON CRYS"), 0x134);
  gbc[0x143] = 0xc0;
  assert.equal(readRomTitle(gbc), "POKEMON CRY");
});

test("identifies a readable game name from dump filenames, headers, and the known catalogue", () => {
  const gbc = new Uint8Array(0x200);
  gbc.set(new TextEncoder().encode("POKEMON CRY"), 0x134);
  gbc[0x143] = 0x80;
  assert.equal(
    identifyRomTitle({
      bytes: gbc,
      fileName: "Pokemon Crystal Version (USA, Europe) (Rev 1).gbc",
      knownTitles: ["Pokémon Crystal Version", "Pokémon Gold Version"],
    }),
    "Pokémon Crystal Version",
  );

  const dmg = new Uint8Array(0x200);
  dmg.set(new TextEncoder().encode("MYSTERY GAME"), 0x134);
  assert.equal(
    identifyRomTitle({
      bytes: dmg,
      fileName: "mystery_game_(world)_[!].gb",
    }),
    "Mystery Game",
  );

  const abbreviatedHeader = new Uint8Array(0x200);
  abbreviatedHeader.set(new TextEncoder().encode("METROID2"), 0x134);
  assert.equal(
    identifyRomTitle({
      bytes: abbreviatedHeader,
      fileName: "Metroid II - Return of Samus (World).gb",
      knownTitles: ["METROID2", "Metroid II: Return of Samus"],
    }),
    "Metroid II: Return of Samus",
  );

  assert.equal(
    identifyRomTitle({
      bytes: dmg,
      fileName: "Yoda Stories (USA, Europe) (GB Compatible).gb",
    }),
    "Yoda Stories",
  );
});

test("a new game never takes the name of a similar one in the library", () => {
  const knownTitles = [
    "Wario Land 3", "Super Mario Land 2: 6 Golden Coins", "The Legend of Zelda: Oracle of Seasons", "Pokémon Blue Version",
  ];
  const named = (fileName) => identifyRomTitle({ bytes: new Uint8Array(0x200), fileName, knownTitles });
  assert.equal(named("Wario Land II (USA).gbc"), "Wario Land II");
  assert.equal(named("Super Mario Land (World).gb"), "Super Mario Land");
  assert.equal(named("Legend of Zelda, The - Oracle of Ages (USA).gbc"), "Legend of Zelda, The - Oracle of Ages");
  assert.equal(named("Pokemon - Red Version (USA, Europe).gb"), "Pokemon - Red Version");
  assert.equal(named("Wario Land 3 (World).gbc"), "Wario Land 3");
});

test("sorts library records consistently and always pins the inserted cartridge", () => {
  const records = [
    { id: "small", title: "Zelda", romSize: 32, addedAt: 50, lastPlayedAt: 0 },
    { id: "active", title: "Metroid II", romSize: 64, addedAt: 10, lastPlayedAt: 20 },
    { id: "large", title: "Alleyway", romSize: 128, addedAt: 30, lastPlayedAt: 40 },
  ];

  assert.deepEqual(
    sortLibraryRecords(records, "alphabetic", "active").map((record) => record.id),
    ["active", "large", "small"],
  );
  assert.deepEqual(
    sortLibraryRecords(records, "recent", "active").map((record) => record.id),
    ["active", "small", "large"],
  );
  assert.deepEqual(
    sortLibraryRecords(records, "size", "active").map((record) => record.id),
    ["active", "large", "small"],
  );
  assert.deepEqual(
    sortLibraryRecords(records, "size").map((record) => record.id),
    ["large", "active", "small"],
  );
  assert.deepEqual(records.map((record) => record.id), ["small", "active", "large"]);
});

test("a corrupt slot or a different game cannot hide a valid save", async () => {
  const saves = [
    ["gbc-lab-save:test", "battery"],
    ["gbc-lab-state:test:0", "{"],
    ["gbc-lab-state:test:1", JSON.stringify({ romKey: "other", state: {} })],
    ["gbc-lab-state:test:2", JSON.stringify({ romKey: "test", state: {}, preview: "image" })],
  ];
  const localStorage = {
    length: saves.length,
    key: (index) => saves[index][0],
    getItem: (key) => new Map(saves).get(key) ?? null,
  };
  const rom = new Uint8Array(0x150);
  rom[0x147] = 0x10;
  const record = { id: "test", rom };
  const store = new SaveStore({ localStorage });
  await store.open();
  assert.deepEqual(readLibrarySaveMeta(record, store), {
    battery: true, batteryStored: true, stateSlots: [false, false, true],
  });
  assert.equal(store.slots("test")[2].preview, "image");
  const blocked = new SaveStore({ get localStorage() { throw new Error("Storage unavailable"); } });
  await blocked.open();
  assert.deepEqual(readLibrarySaveMeta(record, blocked), {
    battery: true, batteryStored: false, stateSlots: [false, false, false],
  });
});

test("dates accept earlier text timestamps and tolerate damaged metadata", () => {
  const stamp = "2025-05-12T00:00:00Z";
  assert.equal(formatSavedAt(stamp), formatSavedAt(Date.parse(stamp)));
  assert.equal(formatLibraryDate(stamp), formatLibraryDate(Date.parse(stamp)));
  assert.equal(formatSavedAt("invalid"), "EMPTY");
  assert.equal(formatLibraryDate("invalid"), "NEVER");
});

test("a second game that samples alike gets its own ID, and every other game keeps the short one", async () => {
  const first = new Uint8Array(0x8000);
  const second = first.slice();
  second[1] = 1;
  const sampled = `${first.length}:${hashBytes(first)}`;
  assert.equal(`${second.length}:${hashBytes(second)}`, sampled);
  const identify = (bytes, { roms = {}, saves = [] } = {}) => identifyRom(bytes, {
    findRom: async (id) => roms[id] ?? null,
    hasSaves: (id) => saves.includes(id),
  });
  // Existing saves and backups use the short ID, so a game on its own keeps it.
  assert.equal(await identify(first), sampled);
  const roms = { [sampled]: first.buffer };
  assert.equal(await identify(first, { roms }), sampled);
  const longer = await identify(second, { roms });
  assert.ok(longer.startsWith(`${sampled}-`));
  // It stays the same after the first game is removed.
  assert.equal(await identify(second, { roms: { [longer]: second.buffer } }), longer);
  assert.equal(await identify(second, { saves: [longer] }), longer);
});

test("a blocked ROM library database rejects instead of hanging", async (t) => {
  const previous = globalThis.indexedDB;
  t.after(() => {
    globalThis.indexedDB = previous;
  });
  globalThis.indexedDB = {
    open() {
      const request = {};
      globalThis.queueMicrotask(() => request.onblocked?.());
      return request;
    },
  };
  await assert.rejects(getLibraryRom("test"), /blocked/i);
});

test("shelf summaries preserve save capabilities without retaining a cartridge buffer", () => {
  const rom = new Uint8Array(32768);
  rom[0x147] = 3;
  rom[0x149] = 2;
  for (const source of [rom, rom.buffer]) {
    const summary = librarySummary({ id: "battery", rom: source, artwork: "label" });
    assert.equal("rom" in summary, false);
    assert.equal(summary.romSize, rom.length);
    assert.equal(summary.battery, true);
    assert.equal(summary.ramSize, 8192);
    assert.equal(summary.artwork, "label");
    assert.equal(summary.unsupported, null);
  }
});
