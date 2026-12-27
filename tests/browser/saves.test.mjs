import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decodeStateValue } from "../../app/lib/stateCodec.js";
import {
  PROGRAMS, addCart, closeMenu, closeRing, ejectGame, openDesk, openMenu, openRing, playCart, ringAtRest, savedRecords,
  waitForControls, waitForMotion,
} from "./helpers.mjs";

async function refuseBatteryWrites(page) {
  await page.evaluate(() => {
    const write = window.Storage.prototype.setItem;
    const put = window.IDBObjectStore.prototype.put;
    const full = () => { throw new window.DOMException("test quota", "QuotaExceededError"); };
    window.Storage.prototype.setItem = function (key, value) {
      return key.startsWith("gbc-lab-save:") ? full() : write.call(this, key, value);
    };
    window.IDBObjectStore.prototype.put = function (value, key) {
      return String(key).startsWith("gbc-lab-save:") ? full() : put.call(this, value, key);
    };
    window.restoreTestStorage = () => {
      window.Storage.prototype.setItem = write;
      window.IDBObjectStore.prototype.put = put;
    };
  });
}

test("eject stops on a failed battery write and a completed hold keeps the library save", async (t) => {
  const page = await openDesk(t);
  await page.locator(".idle-open").click();
  let game = page.getByLabel("Play Donkey Kong", { exact: true });
  await page.locator("#library-drawer[aria-busy=false]").waitFor();
  if (!(await game.count())) {
    await page.keyboard.press("Escape");
    await waitForControls(page);
    await addCart(page, { title: "EJECTSAFE", type: 3, ram: 2 });
    game = page.getByLabel(/^Play EJECTSAFE$/i);
  }
  await game.click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
  await page.locator(".cartridge-hover-target").click();
  await page.getByLabel("Save current game to slot 1").click();
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await page.locator(".save-ring").waitFor({ state: "detached" });
  await waitForControls(page);
  await page.locator(".cartridge-hover-target").click();
  const eject = page.locator(".eject-button");
  await ringAtRest(page);
  await eject.scrollIntoViewIfNeeded();
  const button = await eject.boundingBox();
  await page.mouse.move(button.x + 30, button.y + 15);
  await page.mouse.down();
  await page.locator(".eject-button[data-holding=true]").waitFor();
  await page.mouse.move(button.x - 20, button.y);
  await page.locator(".eject-button[data-holding=false]").waitFor();
  await page.mouse.up();
  await refuseBatteryWrites(page);
  // Loading a state changes the cartridge memory, so there is something to save.
  await page.getByLabel("Next save").click();
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await page.locator(".save-ring").waitFor({ state: "detached" });
  const warning = page.getByRole("alert").filter({ hasText: "In-game progress is not being saved" });
  await warning.waitFor();
  await openRing(page);
  await eject.click({ delay: 1100 });
  await page.locator(".ring-title").filter({ hasText: "still inserted" }).waitFor();
  await page.locator(".device-rig[data-inspecting] .game-cartridge").waitFor({ state: "attached" });
  await page.locator(".save-ring[data-open=true]").waitFor();
  await page.evaluate(() => window.restoreTestStorage());
  await warning.waitFor({ state: "detached" });
  await eject.click({ delay: 1100 });
  await page.locator(".idle-open").waitFor();
  assert.ok((await savedRecords(page)).some(([key]) => key.startsWith("gbc-lab-save:")));
  await page.locator(".idle-open").click();
  assert.equal(await game.count(), 1);
});

test("a cartridge swap waits for the current save and can be retried after storage recovers", async (t) => {
  const page = await openDesk(t);
  await addCart(page, { title: "SECOND", banks: 4 });
  await page.keyboard.press("Escape");
  await waitForControls(page);
  await playCart(page, { title: "FIRST", type: 3, ram: 2 });
  await openRing(page);
  await refuseBatteryWrites(page);
  const bytes = globalThis.Buffer.alloc(8192, 7);
  await page.getByLabel("Import cartridge save file").setInputFiles({
    name: "first.sav", mimeType: "application/octet-stream", buffer: bytes,
  });
  await page.getByText("Save loaded into memory only.").waitFor();
  await closeRing(page);

  const swap = async () => {
    await page.locator(".tray-handle").click();
    await waitForControls(page);
    await page.getByLabel("Search game library").fill("SECOND");
    await page.locator(".tabletop-cartridge").click({ delay: 1150 });
  };
  await swap();
  await page.getByText("Battery save failed. Cartridge still inserted.").waitFor();
  await waitForControls(page);
  await page.locator('.cartridge-hover-target[aria-label$="FIRST"]').waitFor();
  assert.equal(await page.locator(".cartridge-flight").count(), 0);

  await page.evaluate(() => window.restoreTestStorage());
  await swap();
  await page.locator('.cartridge-hover-target[aria-label$="SECOND"]').waitFor();
  await waitForControls(page);
  const [, value] = (await savedRecords(page)).find(([key]) => key.startsWith("gbc-lab-save:"));
  assert.equal(JSON.parse(value).ram, bytes.toString("base64"));
});

test("switching consoles stops on a failed battery write and succeeds after storage recovers", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "SWITCHSAFE", type: 3, ram: 2 });
  await openRing(page);
  await refuseBatteryWrites(page);
  const bytes = globalThis.Buffer.alloc(8192, 9);
  await page.getByLabel("Import cartridge save file").setInputFiles({
    name: "switchsafe.sav", mimeType: "application/octet-stream", buffer: bytes,
  });
  await page.getByText("Save loaded into memory only.").waitFor();
  await closeRing(page);

  const switchToGbc = async () => {
    await openMenu(page, "Options");
    await page.locator(".model-switch button", { hasText: "GBC" }).click();
    const prompt = page.getByRole("alertdialog");
    await prompt.getByRole("button", { name: "SWITCH TO GBC" }).click();
  };
  await switchToGbc();
  await page.getByText("Battery save failed. Console not changed.").waitFor();
  await page.locator(".console-wrap.model-dmg").waitFor();

  await closeMenu(page);
  await page.evaluate(() => window.restoreTestStorage());
  await switchToGbc();
  await page.locator(".console-wrap.model-cgb").waitFor();
  await waitForControls(page);
  const [, value] = (await savedRecords(page)).find(([key]) => key.startsWith("gbc-lab-save:"));
  assert.equal(JSON.parse(value).ram, bytes.toString("base64"));
});

test("older saves move across once, stay as a backup and follow later changes", async (t) => {
  const page = await openDesk(t);
  const state = (savedAt) => JSON.stringify({
    version: 1, romKey: "1:a", title: "OLD", model: "dmg", savedAt, preview: "", state: { title: "OLD" },
  });
  const write = (records) => page.evaluate(
    (entries) => entries.forEach(([key, value]) => localStorage.setItem(key, value)), records,
  );
  const stored = async () => Object.fromEntries(await savedRecords(page));
  const reopen = async () => {
    await page.reload();
    await page.locator(".idle-open").waitFor();
    await page.waitForFunction(() => new Promise((resolve) => {
      const open = window.indexedDB.open("gbc-lab-saves");
      open.onsuccess = () => {
        const count = open.result.transaction("legacy").objectStore("legacy").count();
        count.onsuccess = () => { open.result.close(); resolve(count.result === 2); };
      };
    }));
  };
  await write([["gbc-lab-save:1:a", "AQID"], ["gbc-lab-state:1:a:2", state(5)], ["gbc-lab-state:1:a:0", "{"]]);
  await reopen();
  assert.deepEqual(await stored(), { "gbc-lab-save:1:a": "AQID", "gbc-lab-state:1:a:2": state(5) });
  assert.equal(await page.evaluate(() => localStorage.getItem("gbc-lab-state:1:a:2")), state(5));

  // Newer progress in the new storage must survive an unchanged old copy.
  const put = (key, value) => page.evaluate(([k, v]) => new Promise((resolve) => {
    const open = window.indexedDB.open("gbc-lab-saves");
    open.onsuccess = () => {
      const change = open.result.transaction("data", "readwrite");
      change.objectStore("data").put(v, k);
      change.oncomplete = () => { open.result.close(); resolve(); };
    };
  }), [key, value]);
  await put("gbc-lab-save:1:a", "BAUG");
  await reopen();
  assert.equal((await stored())["gbc-lab-save:1:a"], "BAUG");

  // An older build, or a page that closed mid-save, leaves a changed copy.
  await write([["gbc-lab-save:1:a", "BwgJ"], ["gbc-lab-state:1:a:2", state(3)]]);
  await reopen();
  await page.waitForTimeout(300);
  const after = await stored();
  assert.equal(after["gbc-lab-save:1:a"], "BwgJ");
  assert.equal(after["gbc-lab-state:1:a:2"], state(5), "an earlier state never replaces a later one");
});

test("the ring takes ten saves, says when it is full, and survives a reload", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "TENSAVES", program: PROGRAMS.flicker });
  await openRing(page);
  const carts = page.locator(".ring-cart");
  const panel = page.locator(".save-deck");
  const size = await panel.boundingBox();
  assert.equal(await carts.count(), 1);
  for (let slot = 1; slot <= 10; slot += 1) {
    await page.getByLabel(`Save current game to slot ${slot}`, { exact: true }).click();
    await page.locator(".ring-title").filter({ hasText: `Slot ${slot} saved.` }).waitFor();
    assert.equal(await carts.count(), slot + 1);
    // The saved cartridge stays in front, so a second press can't save twice.
    assert.equal(await page.locator(".save-state-save-button").count(), 0);
    await page.getByLabel("Previous save").click();
    await page.locator(".ring-title").filter({ hasText: "New save" }).waitFor();
  }
  await panel.filter({ hasText: "All 10 slots are used." }).waitFor();
  assert.ok(await page.locator(".save-state-save-button").isDisabled());
  assert.deepEqual(await panel.boundingBox(), size, "the panel keeps its size");
  await page.getByLabel("Next save").click();
  await page.locator(".ring-title").filter({ hasText: "Slot 10" }).waitFor();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await page.locator(".ring-title").filter({ hasText: "Slot 10 cleared." }).waitFor();
  assert.match(await page.locator(".ring-title h2").textContent(), /Slot 9/);
  await page.waitForFunction(() => document.querySelectorAll(".ring-cart").length === 10);
  await closeRing(page);

  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer[aria-busy=false] input").first().fill("TENSAVES");
  await page.locator(".tabletop-cartridge").click();
  await page.getByRole("button", { name: "Resume where you left off" }).click();
  await openRing(page);
  assert.equal(await carts.count(), 10);
});

test("cartridge memory is stored when the tab is hidden and only after a change", async (t) => {
  const page = await openDesk(t);
  await page.evaluate(() => {
    window.batteryWrites = 0;
    const put = window.IDBObjectStore.prototype.put;
    window.IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === "data" && key.startsWith("gbc-lab-save:")) window.batteryWrites += 1;
      return put.call(this, value, key);
    };
  });
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer[aria-busy=false]").waitFor();
  const game = page.getByLabel("Play Donkey Kong", { exact: true });
  if (!(await game.count())) return t.skip("Local battery cartridge unavailable");
  await game.click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
  await page.locator(".cartridge-hover-target").click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "IMPORT .SAV" }).click();
  await (await chooser).setFiles({
    name: "game.sav", mimeType: "application/octet-stream", buffer: globalThis.Buffer.alloc(8192, 7),
  });
  await page.getByText("Save imported.").waitFor();
  const writes = () => page.evaluate(() => window.batteryWrites);
  const settled = await writes();
  assert.ok(settled >= 1);
  await page.waitForTimeout(5600);
  assert.equal(await writes(), settled, "an idle game is not written again");
  await page.getByLabel("Save current game to slot 1").click();
  await page.getByRole("button", { name: "Load", exact: true }).click();
  const hide = () => page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new window.Event("visibilitychange"));
    return window.batteryWrites;
  });
  // The write starts inside the event, without waiting for the timer.
  await page.locator(".save-ring").waitFor({ state: "detached" });
  // If the timer's own write is still landing, the same save is sent again.
  assert.ok(await hide() > settled);
});

test("a cartridge clock leaves and returns in the .sav file", async (t) => {
  const page = await openDesk(t);
  await (await addCart(page, { title: "CLOCKGAME", type: 0x10, ram: 3 })).click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
  await waitForControls(page);
  await page.locator(".cartridge-hover-target").click();
  const download = async () => {
    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: "DOWNLOAD .SAV" }).click();
    return readFileSync(await (await saved).path());
  };
  const file = await download();
  assert.equal(file.length, 0x8000 + 48);
  await page.getByText("downloaded, with its clock").waitFor();
  file.writeUInt32LE(7, 0x8000 + 12);
  const input = page.getByLabel("Import cartridge save file");
  await input.setInputFiles({ name: "a.sav", mimeType: "application/octet-stream", buffer: file });
  await page.getByText("Save and clock imported.").waitFor();
  assert.equal((await download()).readUInt32LE(0x8000 + 12), 7);
  await input.setInputFiles({ name: "b.sav", mimeType: "application/octet-stream", buffer: file.subarray(0, 0x8000) });
  await page.getByText("The file has no clock, so the current one was kept.").waitFor();
  assert.equal((await download()).readUInt32LE(0x8000 + 12), 7);
});

test("one backup file brings back every save, and a damaged one changes nothing", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "BACKUP", type: 0x03, ram: 2 });
  await page.locator(".cartridge-hover-target").click();
  await waitForControls(page);
  await page.getByLabel("Import cartridge save file").setInputFiles({
    name: "game.sav", mimeType: "application/octet-stream", buffer: globalThis.Buffer.alloc(8192, 7),
  });
  await page.getByText("Save imported.").waitFor();
  await page.getByLabel("Save current game to slot 1").click();
  await page.getByAltText("Slot 1 preview").waitFor();
  await closeRing(page);

  const system = async () => {
    await openMenu(page, "Options");
    await page.locator(".drawer-tabs").getByRole("button", { name: "System", exact: true }).click();
  };
  const stored = async () => (await savedRecords(page)).filter(([key]) => /^gbc-lab-(save|state):/.test(key));
  await system();
  const download = page.waitForEvent("download");
  await page.getByLabel("DOWNLOAD ALL SAVES").click();
  const backup = readFileSync(await (await download).path());
  const saves = await stored();
  assert.equal(saves.length, 2);

  // The file still parses, but one bad character makes the RAM unreadable.
  const damaged = JSON.parse(backup.toString());
  const battery = damaged.entries.find((entry) => entry.type === "battery");
  const data = JSON.parse(battery.value);
  battery.value = JSON.stringify({ ...data, ram: "!" + data.ram.slice(1) });
  await page.getByLabel("Restore all GAMEBOY LAB saves from backup").setInputFiles({
    name: "damaged.json", mimeType: "application/json", buffer: globalThis.Buffer.from(JSON.stringify(damaged)),
  });
  // The rest can still be restored, but only after the player is told.
  await page.getByRole("alertdialog").filter({ hasText: "will be skipped: BACKUP (cartridge save)." }).waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".app-data-status").filter({ hasText: "RESTORE CANCELLED" }).waitFor();
  assert.deepEqual(await stored(), saves);

  // A new browser with nothing in it.
  const other = await openDesk(t);
  const restore = other.getByLabel("Restore all GAMEBOY LAB saves from backup");
  await openMenu(other, "Options");
  await other.locator(".drawer-tabs").getByRole("button", { name: "System", exact: true }).click();
  const choose = (buffer) => restore.setInputFiles({ name: "backup.json", mimeType: "application/json", buffer });
  await choose(backup.subarray(0, backup.length - 40));
  await other.locator(".app-data-status").filter({ hasText: "INVALID BACKUP" }).waitFor();
  assert.deepEqual(await savedRecords(other), []);
  await choose(backup);
  const question = other.getByRole("alertdialog");
  await question.filter({ hasText: "1 cartridge saves and 1 save states across 1 games" }).waitFor();
  await other.keyboard.press("Escape");
  await other.locator(".app-data-status").filter({ hasText: "RESTORE CANCELLED" }).waitFor();
  assert.deepEqual(await savedRecords(other), []);
  await choose(backup);
  await question.getByRole("button", { name: "REPLACE & RESTORE" }).click();
  await other.locator(".app-data-status").filter({ hasText: "1 GAMES RESTORED" }).waitFor();
  assert.deepEqual(await savedRecords(other), saves);

  // One unreadable slot is named and skipped. The slot already here stays.
  const mixed = JSON.parse(backup.toString());
  const slot = mixed.entries.find((entry) => entry.type === "state");
  slot.value = slot.value.slice(0, -20);
  await choose(globalThis.Buffer.from(JSON.stringify(mixed)));
  await question.filter({ hasText: "will be skipped: BACKUP (slot 1)." }).waitFor();
  await question.getByRole("button", { name: "REPLACE & RESTORE" }).click();
  await other.getByText("Skipped: BACKUP (slot 1).").waitFor();
  assert.deepEqual(await savedRecords(other), saves);
});

test("a save state's picture is the game's exact frame", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "MOMENT", program: PROGRAMS.flicker });
  await page.locator(".cartridge-hover-target").click();
  await waitForControls(page);
  await page.getByLabel("Save current game to slot 1").click();
  const preview = page.getByAltText("Slot 1 preview");
  await preview.waitFor();
  const [, saved] = (await savedRecords(page)).find(([key]) => key.startsWith("gbc-lab-state:"));
  // The small picture is the game's own frame, pixel for pixel.
  const matches = await preview.evaluate(async (image, stored) => {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 144;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const shown = context.getImageData(0, 0, 160, 144).data;
    return shown.length === stored.length && shown.every((value, i) => value === stored[i]);
  }, [...decodeStateValue(JSON.parse(saved).state).memory.framebuffer]);
  assert.ok(matches);
});

test("every state saved in one visit to the save menu holds the same moment", async (t) => {
  const page = await openDesk(t);
  await openMenu(page, "Options");
  await page.locator(".drawer-tabs").getByRole("button", { name: "System", exact: true }).click();
  // Other drawers may leave the game running. This one never does.
  await page.getByRole("button", { name: "Opening a drawer pauses gameplay" }).click();
  await closeMenu(page);
  await playCart(page, { title: "ONEVISIT", type: 0x10, ram: 2, program: PROGRAMS.flicker });
  await openRing(page);
  const pictured = () => page.locator(".ring-cart[data-slot=new] img").getAttribute("src");
  const picture = await pictured();
  await page.getByLabel("Save current game to slot 1", { exact: true }).click();
  await page.locator(".ring-title").filter({ hasText: "Slot 1 saved." }).waitFor();
  // Long enough for the cartridge's own clock to move on.
  await page.waitForTimeout(1100);
  await page.getByLabel("Previous save").click();
  assert.equal(await pictured(), picture);
  await page.getByLabel("Save current game to slot 2", { exact: true }).click();
  await page.locator(".ring-title").filter({ hasText: "Slot 2 saved." }).waitFor();
  const [first, second] = (await savedRecords(page))
    .filter(([key]) => key.startsWith("gbc-lab-state:")).map(([, value]) => JSON.parse(value));
  assert.deepEqual(second.state, first.state);
  assert.equal(second.preview, first.preview);
  assert.equal(first.preview, picture);
  await closeRing(page);
  await waitForMotion(page);
});

test("an empty .sav file is turned away and the save stays", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "SAVECHECK", type: 0x03, ram: 2, banks: 4 });
  await openRing(page);
  const give = (size) => page.getByLabel("Import cartridge save file").setInputFiles({
    name: "game.sav", mimeType: "application/octet-stream", buffer: globalThis.Buffer.alloc(size, 7),
  });
  const stored = async () => (await savedRecords(page)).filter(([key]) => key.startsWith("gbc-lab-save:"));
  await give(8192);
  await page.getByText("Save imported.").waitFor();
  const kept = await stored();
  await give(0);
  await page.getByText("That .sav file is empty. Your save has not been changed.").waitFor();
  await give(100);
  await page.getByText("too small for this cartridge (100 of 8,192 bytes)").waitFor();
  assert.deepEqual(await stored(), kept);
});

test("ejecting still works after the browser drops its save storage", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "DROPPED", type: 0x03, ram: 2, banks: 8 });
  // The page is not told, so the next request on the old connection throws.
  await page.evaluate(() => {
    const live = new WeakSet();
    const { open } = window.IDBFactory.prototype;
    const { transaction } = window.IDBDatabase.prototype;
    window.IDBFactory.prototype.open = function (...args) {
      const request = open.apply(this, args);
      request.addEventListener("success", () => live.add(request.result));
      return request;
    };
    window.IDBDatabase.prototype.transaction = function (...args) {
      if (!live.has(this)) throw new window.DOMException("connection lost", "InvalidStateError");
      return transaction.apply(this, args);
    };
  });
  await ejectGame(page);
  await page.locator(".idle-open").click();
  await waitForControls(page);
  await page.locator(".tabletop-cartridge").click();
  await page.locator(".resume-choice").waitFor({ timeout: 20000 });
});

test("loading a slot releases keys held only in the saved frame", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "KEYTEST" });
  await page.locator(".device-rig").focus();
  await page.keyboard.down("x");
  await openRing(page);
  await page.keyboard.up("x");
  await page.getByLabel("Save current game to slot 1").click();
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await page.locator(".save-ring").waitFor({ state: "detached" });
  await openRing(page);
  await page.getByLabel("Save current game to slot 2").click();
  await page.locator(".ring-title").filter({ hasText: "Slot 2 saved." }).waitFor();
  const buttons = (await savedRecords(page))
    .filter(([key]) => key.startsWith("gbc-lab-state:"))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, value]) => JSON.parse(value).state.scalars.joypad);
  assert.deepEqual(buttons, [0xef, 0xff]);
});
