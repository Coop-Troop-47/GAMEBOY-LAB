import assert from "node:assert/strict";
import test from "node:test";
import {
  PROGRAMS, closeMenu, openDesk, openMenu, playCart, playing, recordSwap, stillPicture, waitForControls,
  waitForMotion,
} from "./helpers.mjs";

test("keys and the console's own buttons reach the game, and typing does not", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "BUTTONS", program: PROGRAMS.buttons });
  for (const model of ["DMG", "GBC"]) {
    if (model === "GBC") {
      await recordSwap(page, "cgb");
      await playing(page, "GBC");
    }
    const idle = await stillPicture(page);
    await page.keyboard.down("x");
    const pressed = await stillPicture(page);
    assert.notEqual(pressed, idle, `${model}: X presses A`);
    await page.keyboard.up("x");
    assert.equal(await stillPicture(page), idle, `${model}: A is let go`);

    const box = await page.locator(".control-button.button-a").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    assert.equal(await stillPicture(page), pressed, `${model}: the button on the console does the same`);
    await page.mouse.up();
    assert.equal(await stillPicture(page), idle);
  }
  await page.locator(".tray-handle").click();
  await waitForControls(page);
  await page.locator("#library-drawer input").first().focus();
  await page.keyboard.down("x");
  await page.waitForTimeout(100);
  assert.equal(await page.locator(".is-pressed").count(), 0);
  await page.keyboard.up("x");
});

test("menus and hidden tabs pause the game, unless that is turned off", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "FLICKER", program: PROGRAMS.flicker });
  await waitForMotion(page);

  await openMenu(page, "Options");
  // The menu pauses it.
  await stillPicture(page);
  await page.getByRole("button", { name: "System", exact: true }).first().click();
  await page.getByRole("button", { name: "Opening a drawer pauses gameplay" }).click();
  // Turning that off carries on at once.
  await waitForMotion(page);
  await closeMenu(page);

  const hide = (hidden) => page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    document.dispatchEvent(new window.Event("visibilitychange"));
  }, hidden);
  await hide(true);
  // A hidden tab pauses it.
  await stillPicture(page);
  await hide(false);
  // Coming back carries on.
  await waitForMotion(page);
  await openMenu(page, "Emulation");
  await page.getByRole("button", { name: "Pause in background" }).click();
  await closeMenu(page);
  await hide(true);
  // It plays on in the background.
  await waitForMotion(page);
});

test("each screen setting changes the picture, and changing it back restores it", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "PICTURE", program: PROGRAMS.tint });
  const look = async (change) => {
    await openMenu(page, "Options");
    await page.getByRole("button", { name: "Screen & sound" }).click();
    await change(page.locator("#options-drawer"));
    await page.getByRole("button", { name: "Console", exact: true }).first().click();
    await closeMenu(page);
    return stillPicture(page);
  };
  const press = (name) => (menu) => menu.getByRole("button", { name }).click();
  const contrast = (value) => (menu) => menu.getByLabel("Game Boy contrast adjustment").fill(String(value));

  const first = await stillPicture(page);
  const sharp = await look(press(/^Sharp$/));
  assert.notEqual(sharp, first, "Sharp drops the LCD grid");
  assert.equal(await look(press(/^LCD$/)), first);
  assert.notEqual(await look(contrast(20)), first, "contrast");
  assert.equal(await look(contrast(0)), first);

  await recordSwap(page, "cgb");
  await playing(page, "GBC");
  const palette = async (id) => {
    await openMenu(page, "Options");
    await page.getByLabel("DMG compatibility palette").selectOption(id);
    await closeMenu(page);
    return stillPicture(page);
  };
  assert.notEqual(await palette("blue"), await palette("brown"), "palettes");
  const colour = await stillPicture(page);
  assert.notEqual(await look(press("GBC LCD color correction")), colour, "colour correction");
  assert.equal(await look(press("GBC LCD color correction")), colour);
});

test("games still show without WebGL 2", async (t) => {
  const page = await openDesk(t);
  await page.addInitScript(() => {
    const { prototype } = window.HTMLCanvasElement;
    const getContext = prototype.getContext;
    prototype.getContext = function (type, ...rest) {
      return type === "webgl2" ? null : getContext.call(this, type, ...rest);
    };
  });
  await page.reload();
  await playCart(page, { title: "BUTTONS", program: PROGRAMS.buttons });
  const idle = await stillPicture(page);
  await page.keyboard.down("x");
  assert.notEqual(await stillPicture(page), idle);
  await page.keyboard.up("x");
});
