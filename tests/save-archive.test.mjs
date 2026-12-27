import assert from "node:assert/strict";
import test from "node:test";
import { GameBoy } from "../app/lib/gameboy.js";
import {
  describeSkipped,
  createSaveArchive,
  parseSaveArchive,
  replaceSaveArchive,
} from "../app/lib/saveArchive.js";
import { SaveStore } from "../app/lib/saveStore.js";
import { libraryRamSizes } from "../app/lib/saveSlots.js";
import { bytesToBase64, encodeStateValue } from "../app/lib/stateCodec.js";

const ram = (size, fill = 7) => bytesToBase64(new Uint8Array(size).fill(fill));

function snapshot(model = "dmg", ramCode = 0) {
  const game = new GameBoy(model);
  const bytes = new Uint8Array(32768);
  bytes.set([0x18, 0xfe], 0x100);
  bytes[0x147] = ramCode ? 3 : 0;
  bytes[0x149] = ramCode;
  game.loadROM(bytes);
  return encodeStateValue(game.exportState());
}

class MemoryStorage {
  constructor(entries = []) {
    this.values = new Map(entries);
  }

  get length() {
    return this.values.size;
  }

  key(index) {
    return [...this.values.keys()][index] ?? null;
  }

  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    this.values.set(key, String(value));
  }

  removeItem(key) {
    this.values.delete(key);
  }
}

test("backs up every battery save and save state without bundling preferences", async () => {
  const storage = new MemoryStorage([
    ["gbc-lab-preferences", "{\"theme\":\"dark\"}"],
    ["gbc-lab-save:32768:deadbeef", JSON.stringify({
      version: 2,
      ram: "AA==",
      rtc: { seconds: 12 },
    })],
    ["gbc-lab-state:32768:deadbeef:0", JSON.stringify({
      version: 1,
      romKey: "32768:deadbeef",
      title: "TEST",
      model: "dmg",
      savedAt: 1234,
      state: { title: "TEST" },
    })],
  ]);
  const { archive, summary } = createSaveArchive(
    await new SaveStore({ localStorage: storage }).records(),
    new Map([["32768:deadbeef", "Test Game"]]),
  );

  assert.equal(summary.games, 1);
  assert.equal(summary.batterySaves, 1);
  assert.equal(summary.saveStates, 1);
  assert.equal(summary.records, 2);
  assert.equal(archive.entries.every((entry) => entry.title === "Test Game"), true);
  assert.equal(JSON.stringify(archive).includes("gbc-lab-preferences"), false);
});

test("validates and transactionally replaces save records while preserving app settings", async () => {
  const source = new MemoryStorage([
    ["gbc-lab-save:65536:cafebabe", ram(8192)],
    ["gbc-lab-state:65536:cafebabe:2", JSON.stringify({
      version: 1,
      romKey: "65536:cafebabe",
      title: "RESTORED",
      model: "cgb",
      savedAt: 5678,
      state: snapshot("cgb", 2),
    })],
  ]);
  const parsed = parseSaveArchive(JSON.stringify(createSaveArchive(await new SaveStore({ localStorage: source }).records()).archive));
  const target = new MemoryStorage([
    ["gbc-lab-preferences", "{\"volume\":70}"],
    ["gbc-lab-save:old", "OLD"],
  ]);

  const summary = await replaceSaveArchive(new SaveStore({ localStorage: target }), parsed.archive);

  assert.equal(summary.records, 2);
  assert.equal(target.getItem("gbc-lab-save:old"), null);
  assert.equal(target.getItem("gbc-lab-save:65536:cafebabe"), ram(8192));
  assert.match(target.getItem("gbc-lab-state:65536:cafebabe:2"), /RESTORED/);
  assert.equal(target.getItem("gbc-lab-preferences"), "{\"volume\":70}");
});

test("rejects malformed or duplicate backup records before storage changes", () => {
  assert.throws(
    () => parseSaveArchive("{\"format\":\"wrong\"}"),
    /format or version/i,
  );
  const validState = {
    type: "state",
    romKey: "32768:deadbeef",
    slot: 0,
    value: JSON.stringify({
      romKey: "32768:deadbeef",
      savedAt: 1,
      state: snapshot(),
    }),
  };
  assert.throws(
    () => parseSaveArchive(JSON.stringify({
      format: "gameboy-lab-save-archive",
      version: 1,
      entries: [validState, validState],
    })),
    /duplicate/i,
  );
});

test("a restore that does not fit puts the previous saves back", async () => {
  const target = new MemoryStorage([["gbc-lab-save:old", "OLD"]]);
  const write = target.setItem.bind(target);
  target.setItem = (key, value) => {
    if (value === ram(8192)) throw new Error("test quota");
    write(key, value);
  };
  const archive = { entries: [
    { type: "battery", romKey: "a", value: ram(512) },
    { type: "battery", romKey: "b", value: ram(8192) },
  ] };
  await assert.rejects(replaceSaveArchive(new SaveStore({ localStorage: target }), archive), /test quota/);
  assert.deepEqual([...target.values], [["gbc-lab-save:old", "OLD"]]);
});

test("backups carry ten slots per game and reject an eleventh", () => {
  const state = snapshot();
  const entry = (slot) => ({
    type: "state", romKey: "game", slot,
    value: JSON.stringify({ romKey: "game", savedAt: 1, state }),
  });
  const file = (slots) => JSON.stringify({
    format: "gameboy-lab-save-archive", version: 1, entries: slots.map(entry),
  });
  assert.equal(parseSaveArchive(file([...Array(10).keys()])).summary.saveStates, 10);
  assert.throws(() => parseSaveArchive(file([10])), /unknown save record/i);
});

test("a damaged save inside valid JSON cannot replace the local collection", async () => {
  const previous = [["gbc-lab-save:old", "AQID"]];
  const target = new MemoryStorage(previous);
  const store = new SaveStore({ localStorage: target });
  const state = snapshot();
  const damaged = { ...state, memory: { ...state.memory, vram: { __bytes: "AQID" } } };
  for (const record of [
    ["gbc-lab-save:bad", "!wcHBwcH"],
    ["gbc-lab-save:bad", JSON.stringify({ version: 2, ram: "!wcHBwcH", rtc: null })],
    ["gbc-lab-save:bad", JSON.stringify({ version: 2, ram: "", rtc: null })],
    ["gbc-lab-save:bad", JSON.stringify({ version: 2, ram: "", rtc: {} })],
    ["gbc-lab-save:bad", JSON.stringify({ version: 2, ram: "", rtc: 123 })],
    ["gbc-lab-save:bad", JSON.stringify({ version: 2, ram: "", rtc: { seconds: 12 } })],
    ["gbc-lab-save:bad", JSON.stringify({ version: 2, ram: "", rtc: { seconds: 0, minutes: 0, hours: 0, days: 0, last: "bad" } })],
    ["gbc-lab-state:bad:0", JSON.stringify({ romKey: "bad", savedAt: 1, state: damaged })],
    ["gbc-lab-state:bad:0", JSON.stringify({ romKey: "bad", savedAt: 1, state: { title: "TEST" } })],
  ]) {
    // The old data remains exportable for recovery.
    const { archive } = createSaveArchive([["gbc-lab-save:a", ram(8192)], record]);
    const parsed = parseSaveArchive(JSON.stringify(archive));
    assert.deepEqual(parsed.archive.entries.map(({ romKey }) => romKey), ["a"]);
    assert.deepEqual(parsed.skipped.map(({ romKey }) => romKey), ["bad"]);
    // Without the player being told, nothing is replaced.
    await assert.rejects(replaceSaveArchive(store, archive), /invalid cartridge|incompatible save state/i);
    assert.deepEqual([...target.values], previous);
  }
});

test("a timer-only cartridge and an older state with no external RAM survive a restore", async () => {
  const state = snapshot();
  delete state.hardwareRevision;
  delete state.scalars.windowTriggered;
  const records = [
    ["gbc-lab-save:clock", JSON.stringify({ version: 2, ram: "", rtc: state.rtc })],
    ["gbc-lab-state:clock:0", JSON.stringify({ romKey: "clock", savedAt: 1, state })],
  ];
  const { archive } = parseSaveArchive(JSON.stringify(createSaveArchive(records).archive));
  const target = new MemoryStorage();
  await replaceSaveArchive(new SaveStore({ localStorage: target }), archive);
  assert.deepEqual([...target.values], records);
});

test("a valid Base64 string with the wrong amount of RAM cannot overwrite a save", async () => {
  const rom = new Uint8Array(32768);
  rom[0x147] = 3;
  rom[0x149] = 2;
  const sizes = libraryRamSizes([{ id: "test", rom: rom.buffer }]);
  const key = "gbc-lab-save:test";
  const previous = ram(8192);
  const target = new MemoryStorage([[key, previous]]);
  const store = new SaveStore({ localStorage: target });
  const backup = createSaveArchive([[key, previous]]).archive;
  backup.entries[0].value = ram(2048);
  assert.throws(() => parseSaveArchive(JSON.stringify(backup)), /wrong length/);
  await assert.rejects(replaceSaveArchive(store, backup), /wrong length/);
  assert.equal(target.getItem(key), previous);
  for (const size of [1, 8191, 8193, 2048]) {
    for (const value of [ram(size), JSON.stringify({ version: 2, ram: ram(size), rtc: null })]) {
      const { archive } = createSaveArchive([[key, value]]);
      delete archive.entries[0].valueLength; // Backups from 4.0.0 and earlier.
      const known = size === 2048 ? sizes : undefined;
      assert.throws(() => parseSaveArchive(JSON.stringify(archive), known), /invalid cartridge/);
      await assert.rejects(replaceSaveArchive(store, archive, known), /invalid cartridge/);
      assert.equal(target.getItem(key), previous);
    }
  }
  for (const size of [512, 2048, 8192, 32768, 65536, 131072]) {
    const { archive } = createSaveArchive([[key, ram(size)]]);
    assert.equal(parseSaveArchive(JSON.stringify(archive)).summary.batterySaves, 1);
  }
  rom[0x147] = 6;
  assert.equal(libraryRamSizes([{ id: "test", rom }]).get("test"), 512);
});

test("clock registers, flags and timing are checked before replacing any saves", async () => {
  const state = snapshot();
  const clock = { ...state.rtc, seconds: 63, minutes: 63, hours: 31, days: 511, subsecond: 999, halt: true };
  const archiveFor = (rtc) => createSaveArchive([
    ["gbc-lab-save:clock", JSON.stringify({ version: 2, ram: "", rtc })],
  ]).archive;
  assert.equal(parseSaveArchive(JSON.stringify(archiveFor(clock))).summary.games, 1);
  const previous = [["gbc-lab-save:test", ram(8192)]];
  const target = new MemoryStorage(previous);
  const store = new SaveStore({ localStorage: target });
  for (const invalid of [
    { seconds: -17 }, { seconds: 64 }, { minutes: 64 }, { hours: 200 }, { days: 512 },
    { days: 1.5 }, { halt: "false" }, { carry: 0 }, { last: -1 }, { subsecond: 1000 },
  ]) {
    const archive = archiveFor({ ...clock, ...invalid });
    assert.throws(() => parseSaveArchive(JSON.stringify(archive)), /invalid cartridge/);
    await assert.rejects(replaceSaveArchive(store, archive), /invalid cartridge/);
    assert.deepEqual([...target.values], previous);
  }
  for (const field of ["rtc", "latchedRTC"]) {
    const value = JSON.stringify({ romKey: "clock", savedAt: 1, state: { ...state, [field]: { ...clock, hours: 32 } } });
    const { archive } = createSaveArchive([["gbc-lab-state:clock:0", value]]);
    assert.throws(() => parseSaveArchive(JSON.stringify(archive)), /incompatible save state/);
  }
});

test("an empty collection cannot become a destructive restore, even without the preview", async () => {
  const archive = { format: "gameboy-lab-save-archive", version: 1, entries: [] };
  const previous = [["gbc-lab-save:keep", ram(8192)]];
  const target = new MemoryStorage(previous);
  const store = new SaveStore({ localStorage: target });
  assert.throws(() => createSaveArchive([]), /no saves/);
  assert.throws(() => parseSaveArchive(JSON.stringify(archive)), /no saves/);
  await assert.rejects(replaceSaveArchive(store, archive), /no saves/);
  await assert.rejects(store.replaceAll([]), /no saves/);
  assert.deepEqual([...target.values], previous);
});

test("a slot with a corrupted program counter is skipped and named, and its local copy stays", async () => {
  const state = snapshot();
  state.scalars.pc = 65536;
  const slot = "gbc-lab-state:other:0";
  const local = JSON.stringify({ romKey: "other", savedAt: 2, state: snapshot() });
  const target = new MemoryStorage([["gbc-lab-save:gone", ram(8192)], [slot, local]]);
  const store = new SaveStore({ localStorage: target });
  const { archive } = createSaveArchive([
    ["gbc-lab-save:other", ram(512)],
    ["gbc-lab-state:other:0", JSON.stringify({ romKey: "other", savedAt: 1, state })],
  ]);
  archive.entries.forEach((entry) => { entry.title = "OTHER"; });
  const parsed = parseSaveArchive(JSON.stringify(archive));
  assert.equal(describeSkipped(parsed.skipped), "OTHER (slot 1)");
  await replaceSaveArchive(store, parsed.archive, undefined, parsed.skipped);
  assert.deepEqual(new Map(target.values), new Map([["gbc-lab-save:other", ram(512)], [slot, local]]));
  assert.equal(describeSkipped(Array(5).fill({ type: "battery", title: "" })),
    `${Array(3).fill("Unknown game (cartridge save)").join(", ")} and 2 more`);
});

test("before a game is installed its slots and battery must agree on RAM size", () => {
  const records = [
    ["gbc-lab-save:game", ram(2048)],
    ["gbc-lab-state:game:0", JSON.stringify({ romKey: "game", savedAt: 1, state: snapshot("dmg", 2) })],
  ];
  const { archive } = createSaveArchive(records);
  const installed = new Map();
  for (const entry of archive.entries) delete entry.valueLength;
  for (const entries of [archive.entries, [...archive.entries].reverse()]) {
    assert.throws(() => parseSaveArchive(JSON.stringify({ ...archive, entries }), installed), /invalid cartridge RAM/);
  }
  assert.equal(installed.size, 0);
  archive.entries.find(entry => entry.type === "battery").value = ram(8192);
  assert.equal(parseSaveArchive(JSON.stringify(archive)).summary.records, 2);
});
