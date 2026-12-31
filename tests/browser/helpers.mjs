/* global process */

import assert from "node:assert/strict";
import { after } from "node:test";
import { chromium } from "playwright-core";
import { NINTENDO_LOGO } from "../../app/lib/gameboy.js";
import { installDrawing } from "./drawing.mjs";

const standalone = new URL("../../dist/gbc-lab.html", import.meta.url).href;

// The tests in one file share a browser. Each gets its own empty profile.
let browser;
after(() => browser?.close());

const launch = (args = []) => chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ["--mute-audio", "--enable-unsafe-swiftshader", ...args],
});

// `density` opens a real high-density window. Playwright's own deviceScaleFactor
// rounds borders differently from a real one. Resize it with resizeWindow().
export async function openDesk(t, { density, ...options } = {}) {
  let own = null;
  if (density) own = await launch([`--force-device-scale-factor=${density}`]);
  else browser ??= await launch();
  const errors = [];
  const viewport = own ? null : { width: 1320, height: 820 };
  const page = await (own ?? browser).newPage({ viewport, ...options });
  t.after(async () => {
    await page.close();
    await own?.close();
    assert.deepEqual(errors, []);
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(/^https?:/, (route) => route.abort());
  // Only a real failure waits this long. A busy computer needs the room.
  page.setDefaultTimeout(30000);
  // Set CPU_SLOWDOWN=6 to look for tests that only pass on a fast computer.
  const slowdown = Number(process.env.CPU_SLOWDOWN || 1);
  if (slowdown > 1) {
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setCPUThrottlingRate", { rate: slowdown });
  }
  await page.addInitScript(installDrawing);
  await page.goto(standalone);
  await page.locator(".idle-open").waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page;
}

// Reads one store of the save database as [key, value] pairs.
export function savedRecords(page, store = "data") {
  return page.evaluate((name) => new Promise((resolve, reject) => {
    const open = window.indexedDB.open("gbc-lab-saves");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const records = open.result.transaction(name).objectStore(name);
      const keys = records.getAllKeys();
      const values = records.getAll();
      values.onsuccess = () => {
        open.result.close();
        resolve(keys.result.map((key, i) => [key, values.result[i]]));
      };
    };
  }), store);
}

export function waitForControls(page) {
  return page.locator(".workspace:not([aria-disabled=true])").waitFor();
}

// The tray has stopped, and every cartridge on the table has been still for five frames.
export function waitForTable(page) {
  return page.evaluate(async () => {
    const places = () => [...document.querySelectorAll(".cart-body")].map((node) => node.style.cssText).join();
    let last = "";
    for (let still = 0; still < 5;) {
      await new Promise(window.requestAnimationFrame);
      const now = places();
      still = now === last && !document.querySelector("#library-drawer[data-moving]") ? still + 1 : 0;
      last = now;
    }
  });
}

// Text sized from the viewport is restyled a frame or two after a resize, so
// measure the header once it has held still for ten frames.
export function settledHeader(page) {
  return page.evaluate(async () => {
    const measure = () => [".brand-lockup", ".desk-tools"].map((selector) =>
      document.querySelector(selector).getBoundingClientRect().toJSON(),
    );
    let last = "";
    for (let still = 0, frame = 0; still < 10; frame++) {
      if (frame > 300) throw new Error("The header never settled after a resize");
      await new Promise(window.requestAnimationFrame);
      const now = JSON.stringify(measure());
      still = now === last ? still + 1 : 0;
      last = now;
    }
    return JSON.parse(last);
  });
}

export async function geometry(page, model, widthRatio, lensRatio) {
  const frame = page.locator(".handheld." + model);
  await frame.waitFor();
  // Read all three rectangles in the same animation frame while the shell scales.
  const [shell, lcd, lens] = await frame.evaluate((node) => [
    ...[node, node.querySelector(".lcd-output")].map((el) => el.getBoundingClientRect().toJSON()), window.drawingIn(node).box("lens"),
  ]);
  assert.ok(Math.abs(lcd.width / lcd.height - 160 / 144) < 0.002, "LCD aspect");
  assert.ok(Math.abs(lcd.width / shell.width - widthRatio) < 0.005, "active width");
  assert.ok(Math.abs(lens.width / shell.width - lensRatio) < 0.005, "lens width");
  assert.ok(Math.abs(lcd.x + lcd.width / 2 - shell.x - shell.width / 2) < 2, "horizontal alignment");
  assert.ok(lens.y < lcd.y && lcd.y + lcd.height < lens.y + lens.height);
}

// Records every frame from the click until the swap has cleaned up.
export async function recordSwap(page, model) {
  await page.getByLabel("Options", { exact: true }).click();
  const button = page.locator(`.model-switch button:${model === "cgb" ? "last" : "first"}-child`);
  await button.waitFor();
  await page.evaluate(() => {
    window.swapFrames = [];
    const top = (selector) => document.querySelector(selector)?.getBoundingClientRect().top ?? null;
    const sample = () => {
      window.swapFrames.push({
        swapping: "swapping" in document.querySelector(".device-rig").dataset,
        copies: document.querySelectorAll(".console-swap-shell").length,
        old: top(".console-swap-shell .handheld"),
        shell: top(".device-rig .handheld"),
        cart: top(".device-rig .game-cartridge"),
        height: document.scrollingElement.scrollHeight,
      });
      window.swapSampler = window.requestAnimationFrame(sample);
    };
    sample();
  });
  await button.click();
  const confirm = page.getByRole("alertdialog").locator("button").last();
  if (await page.locator(".game-cartridge").count()) await confirm.click();
  await page.locator(`.device-rig .handheld.${model}`).waitFor({ state: "attached" });
  await page.waitForFunction(
    () => !document.querySelector(".device-rig[data-swapping], .cartridge-preflight, .cartridge-inserting"),
  );
  const frames = await page.evaluate(() => {
    window.cancelAnimationFrame(window.swapSampler);
    return window.swapFrames;
  });
  assert.equal(await page.locator(".console-swap-shell").count(), 0);
  // Phones have closed it already.
  if (await page.locator("#options-drawer.open").count()) await page.locator("#options-drawer .drawer-heading button").click();
  await waitForControls(page);
  return frames;
}

export function assertSwap(frames) {
  const moving = frames.filter((frame) => frame.swapping && frame.old !== null);
  assert.ok(moving.length > 5, "swap is visible");
  assert.ok(moving.every((frame) => frame.copies === 1 && frame.height <= 820));
  assert.ok(Math.max(...moving.map((frame) => frame.old)) > 780, "old console leaves the desk");
  assert.ok(Math.min(...moving.map((frame) => frame.shell)) < -400, "new console falls from above");
  return moving;
}

export const PHONE = { hasTouch: true, isMobile: true };

// Sends raw touches, so a finger can move and others can join it.
export async function fingers(page) {
  const client = await page.context().newCDPSession(page);
  return (type, ...points) => client.send("Input.dispatchTouchEvent", {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id })),
  });
}

// Moves one finger through `points`, `ms` apart. Each touch carries the time it was
// made, as a real screen's do, so a slow page can't turn a flick into a slow drag.
export async function flick(page, points, ms = 16) {
  const client = await page.context().newCDPSession(page);
  const began = Date.now() / 1000;
  const at = (i) => began + i * ms / 1000;
  for (const [i, [x, y]] of points.entries()) {
    await client.send("Input.dispatchTouchEvent", {
      type: i ? "touchMove" : "touchStart", touchPoints: [{ x, y }], timestamp: at(i),
    });
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: at(points.length) });
}

export async function waitForPressed(page, expected) {
  await page.waitForFunction((names) => [...document.querySelectorAll(".control-button.is-pressed")]
    .filter((button) => button.getClientRects().length)
    .map((button) => button.ariaLabel).sort().join("+") === names, expected);
}

export async function screenOnly(page) {
  await page.getByLabel("Screen only", { exact: true }).tap();
  await page.locator('.touch-deck[data-state="ready"]').waitFor();
}

export async function playTetris(page) {
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer.open").waitFor();
  const cart = page.locator('.tabletop-cartridge[aria-label="Play Tetris"]');
  if (!(await cart.count())) return false;
  await cart.click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ state: "attached", timeout: 20000 });
  await waitForControls(page);
  return true;
}

// Tiny programs for made-up games. They run after the start-up sequence, over
// the logo it leaves on the screen.
export const PROGRAMS = {
  still: [0x18, 0xfe],
  // Fills the background with the palette's second shade, which is a colour on the GBC.
  tint: [0x3e, 0xe5, 0xe0, 0x47, 0x18, 0xfe],
  // Copies the A, B, Select and Start lines to the palette, so a press shows.
  buttons: [0x3e, 0x10, 0xe0, 0x00, 0xf0, 0x00, 0xf0, 0x00, 0xe0, 0x47, 0x18, 0xf4],
  // Keeps changing the palette, so no two frames match.
  flicker: [0x04, 0x78, 0xe0, 0x47, 0x18, 0xfa],
};

export function makeCart({ title, type = 0, cgb = 0, ram = 0, banks = 2, program = PROGRAMS.still }) {
  const rom = globalThis.Buffer.alloc(banks * 0x4000);
  rom.set([0xc3, 0x50, 0x01], 0x100);
  rom.set(NINTENDO_LOGO, 0x104);
  rom.write(title, 0x134, "latin1");
  rom[0x143] = cgb;
  rom[0x147] = type;
  rom[0x148] = Math.log2(banks) - 1;
  rom[0x149] = ram;
  rom.set(program, 0x150);
  let checksum = 0;
  for (let i = 0x134; i <= 0x14c; i += 1) checksum = (checksum - rom[i] - 1) & 0xff;
  rom[0x14d] = checksum;
  return { name: `${title}.gbc`, mimeType: "application/octet-stream", buffer: rom };
}

// Library IDs sample the ROM sparsely, so give each test game its own size.
// Adds a game to the library and leaves the library open.
export async function addCart(page, cart) {
  await page.getByLabel("Choose a Game Boy ROM").setInputFiles(makeCart(cart));
  // The library opens while the cartridge is still on its way to the tray.
  await page.locator("#library-drawer.open").waitFor({ timeout: 20000 });
  await page.locator(".catalogue-scrim").waitFor({ state: "detached" });
  await page.locator("#library-drawer input").first().fill(cart.title);
  const entry = page.locator(".tabletop-cartridge");
  await entry.waitFor();
  assert.equal(await entry.count(), 1);
  return entry;
}

export async function insertGame(page, title) {
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer[aria-busy=false]").waitFor();
  const game = page.getByLabel(`Play ${title}`, { exact: true });
  if (!(await game.count())) return false;
  await game.click();
  return true;
}

// The start-up sequence has ended and the game itself is on screen.
export function playing(page, model = "DMG") {
  return page.locator("main > .visually-hidden").filter({ hasText: `${model} · running` })
    .waitFor({ state: "attached", timeout: 30000 });
}

export async function ejectGame(page) {
  await openRing(page);
  await page.locator(".eject-button").click({ delay: 1100 });
  await page.locator(".idle-open").waitFor();
}

// Adds a made-up game, inserts it and waits for it to start.
export async function playCart(page, cart, model = "DMG") {
  await (await addCart(page, cart)).click();
  await playing(page, model);
  await waitForControls(page);
}

export async function openMenu(page, name) {
  await page.getByLabel(name, { exact: true }).click();
  await page.locator(`#${name.toLowerCase()}-drawer.open`).waitFor();
  await waitForControls(page);
}

export async function closeMenu(page) {
  await page.locator(".control-deck.open .drawer-heading button").click();
  await page.locator(".control-deck.open").waitFor({ state: "detached" });
  await waitForControls(page);
}

// The picture on the console's LCD, once it holds still.
export async function stillPicture(page) {
  const read = () => page.evaluate(() => new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve(document.querySelector(".lcd-output").toDataURL()));
  }));
  for (let last = null, same = 0, tries = 0; tries < 80; tries += 1) {
    const now = await read();
    same = now === last ? same + 1 : 0;
    if (same === 3) return now;
    last = now;
    await page.waitForTimeout(60);
  }
  throw new Error("The picture never held still");
}

// Waits for the game to draw new pictures.
export async function waitForMotion(page) {
  await page.evaluate(() => {
    window.seenPictures = new Set();
  });
  await page.waitForFunction(() =>
    window.seenPictures.add(document.querySelector(".lcd-output").toDataURL()).size > 3);
}

export async function resizeWindow(page, width, height) {
  const client = await page.context().newCDPSession(page);
  const { windowId } = await client.send("Browser.getWindowForTarget");
  await client.send("Browser.setWindowBounds", { windowId, bounds: { width, height } });
  await page.waitForFunction((size) => Math.abs(window.innerWidth - size) < 4, width);
  await client.detach();
}

// Opens the save ring from the cartridge in the console and lets it arrive.
export async function openRing(page) {
  await waitForControls(page);
  await page.locator(".cartridge-hover-target").click();
  await page.locator(".save-ring[data-open=true]").waitFor();
  await ringAtRest(page);
}

// Nothing in the ring is on its way anywhere. The front cartridge still bobs a little.
export function ringAtRest(page) {
  return page.evaluate(async () => {
    const read = () => [...document.querySelectorAll(".ring-cart")].map((cart) => {
      const { m41, m42, m43 } = new window.DOMMatrix(cart.style.transform);
      return cart.style.visibility === "hidden" ? [cart.dataset.id, 0] : [cart.dataset.id, 1, m41, m42, m43];
    });
    let last = [];
    for (let still = 0, frame = 0; still < 8; frame += 1) {
      if (frame > 900) throw new Error("The ring never came to rest");
      await new Promise(window.requestAnimationFrame);
      const now = read();
      const same = now.length && now.length === last.length && now.every((cart, i) => cart[1]
        && cart.every((value, j) => j < 1 ? value === last[i][j] : Math.abs(value - last[i][j]) < 0.5));
      still = same ? still + 1 : 0;
      last = now;
    }
  });
}

export async function closeRing(page) {
  await page.getByLabel("Close save options").click();
  await page.locator(".save-ring").waitFor({ state: "detached" });
  await waitForControls(page);
}
