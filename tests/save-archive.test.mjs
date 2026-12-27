import assert from "node:assert/strict";
import test from "node:test";
import {
  createSaveArchive,
  parseSaveArchive,
  replaceSaveArchive,
} from "../app/lib/saveArchive.js";
import { SaveStore } from "../app/lib/saveStore.js";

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
    ["gbc-lab-save:65536:cafebabe", "AQID"],
    ["gbc-lab-state:65536:cafebabe:2", JSON.stringify({
      version: 1,
      romKey: "65536:cafebabe",
      title: "RESTORED",
      model: "cgb",
      savedAt: 5678,
      state: { title: "RESTORED" },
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
  assert.equal(target.getItem("gbc-lab-save:65536:cafebabe"), "AQID");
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
      state: { title: "TEST" },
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
    if (value === "TOO BIG") throw new Error("test quota");
    write(key, value);
  };
  const archive = { entries: [
    { type: "battery", romKey: "a", value: "FITS" },
    { type: "battery", romKey: "b", value: "TOO BIG" },
  ] };
  await assert.rejects(replaceSaveArchive(new SaveStore({ localStorage: target }), archive), /test quota/);
  assert.deepEqual([...target.values], [["gbc-lab-save:old", "OLD"]]);
});

test("backups carry ten slots per game and reject an eleventh", () => {
  const entry = (slot) => ({
    type: "state", romKey: "game", slot,
    value: JSON.stringify({ romKey: "game", savedAt: 1, state: { title: "TEST" } }),
  });
  const file = (slots) => JSON.stringify({
    format: "gameboy-lab-save-archive", version: 1, entries: slots.map(entry),
  });
  assert.equal(parseSaveArchive(file([...Array(10).keys()])).summary.saveStates, 10);
  assert.throws(() => parseSaveArchive(file([10])), /unknown save record/i);
});
