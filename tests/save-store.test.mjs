import assert from "node:assert/strict";
import test from "node:test";
import { SaveStore, batteryKey } from "../app/lib/saveStore.js";

function stalledStorage() {
  const request = {};
  const key = batteryKey("game");
  const localStorage = {
    length: 1,
    key: () => key,
    getItem: (name) => name === key ? "mirror" : null,
  };
  return { request, store: new SaveStore({ indexedDB: { open: () => request }, localStorage }) };
}

for (const blocked of [true, false]) {
  test(`a ${blocked ? "blocked" : "silent"} save database releases cartridge import and ignores late success`, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { request, store } = stalledStorage();
    const opening = store.open();
    const loading = store.load("game");
    if (blocked) request.onblocked();
    else t.mock.timers.tick(10000);
    await opening;
    assert.equal(await loading, "mirror");
    let closed = false;
    request.result = { close() { closed = true; } };
    request.onsuccess();
    assert.equal(closed, true);
    assert.equal(store.connection, null);
    assert.equal(store.usesDatabase, false);
  });
}

test("a stalled save index read releases startup and closes its connection", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { request, store } = stalledStorage();
  const reading = Promise.withResolvers();
  let closed = false;
  let aborted = false;
  const index = { getAllKeys: () => ({}), getAll: () => ({}) };
  request.result = {
    close() { closed = true; },
    transaction() {
      reading.resolve();
      return { objectStore: () => index, abort() { aborted = true; } };
    },
  };
  const opening = store.open();
  request.onsuccess();
  await reading.promise;
  t.mock.timers.tick(10000);
  await opening;
  assert.ok(aborted && closed);
  assert.equal(await store.load("game"), "mirror");
});

test("an unreadable migration history never promotes an old mirror over a newer save", async () => {
  const { store } = stalledStorage();
  const key = batteryKey("game");
  store.meta.set(key, { type: "battery", romKey: "game" });
  const modes = [];
  store.transact = async (mode) => {
    modes.push(mode);
    throw new Error("storage timed out");
  };
  await store.importLocal();
  assert.deepEqual(modes, ["readonly"]);
  assert.equal(store.importFailed, true);
  assert.equal(store.meta.get(key).local, undefined);
});

for (const [name, write, limit] of [
  ["slot save", store => store.writeState("game", 0, JSON.stringify({ romKey: "game", state: {} })), 4000],
  ["slot deletion", store => store.removeState("game", 0), 4000],
  ["full restore", store => store.replaceAll([[batteryKey("other"), "incoming"]]), 30000],
]) {
  test(`a stalled ${name} releases the caller and leaves the index intact`, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const store = new SaveStore({});
    store.opening = Promise.resolve();
    store.usesDatabase = true;
    const previous = [["gbc-lab-state:game:0", { type: "state", romKey: "game", slot: 0, savedAt: 12 }]];
    store.meta = new Map(previous);
    let closed = false;
    let aborted = false;
    const started = Promise.withResolvers();
    const transaction = {
      objectStore: () => ({ clear() {}, put() {}, delete() {} }),
      commit() { started.resolve(); },
      abort() { aborted = true; },
    };
    store.connection = { transaction: () => transaction, close() { closed = true; } };
    const result = write(store);
    await started.promise;
    t.mock.timers.tick(limit - 1);
    assert.equal(aborted, false);
    t.mock.timers.tick(1);
    await assert.rejects(result, /did not answer/);
    assert.ok(aborted && closed);
    assert.equal(store.connection, null);
    transaction.oncomplete();
    assert.deepEqual([...store.meta], previous);
  });
}

test("a retry cannot bring an old save back after a restore clears the queue", async () => {
  const store = new SaveStore({});
  store.pending.set(batteryKey("first"), "old");
  store.pending.set(batteryKey("second"), "old");
  const first = Promise.withResolvers();
  const writes = [];
  store.writeBattery = async (key) => { writes.push(key); await first.promise; };
  const retry = store.retry();
  store.pending.clear();
  first.resolve();
  await retry;
  assert.deepEqual(writes, ["first"]);
});
