import assert from "node:assert/strict";
import test from "node:test";
import { addCart, openDesk, PHONE, playCart, playing, PROGRAMS, waitForControls } from "./helpers.mjs";

// Takes hold of the case below its buttons, which does nothing on its own.
async function grab(page) {
  const box = await page.locator(".handheld").boundingBox();
  const [x, y] = [box.x + box.width / 2, box.y + box.height * .9];
  await page.mouse.move(x, y);
  await page.mouse.down();
  return { x, y, width: box.width, height: box.height };
}
const tilted = (page) => page.locator(".device-rig[data-turning]");

// Notes how the console lies in every frame, and what else has started by then.
const watch = (page) => page.evaluate(() => {
  window.frames = [];
  const sample = () => {
    const rig = document.querySelector(".device-rig"), { models } = document.querySelector(".solid-console")?.drawn ?? {};
    window.frames.push({
      tilted: rig.matches("[data-turning]") && !document.querySelector(".dial-arm"),
      // How far across its case points into the page.
      slope: models ? Math.abs(models.at(-1).view[3]) : 0,
      moving: Boolean(document.querySelector(".workshop, .dial-arm, .console-transition-shell, .cartridge-preflight, .save-ring[data-state]")
        || rig.matches("[data-swapping]")),
    });
    window.watching = window.requestAnimationFrame(sample);
  };
  sample();
});
const watched = (page) => page.evaluate(() => {
  window.cancelAnimationFrame(window.watching);
  return window.frames;
});

test("a mouse turns the console about, the game plays on, and it settles back where it was", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "TILT", program: PROGRAMS.flicker });
  const view = () => page.evaluate(() => [...document.querySelector(".solid-console").drawn.models.at(-1).view]);
  const [flat, { x, y, width }] = [await view(), await grab(page)];
  await page.mouse.move(x + 2, y);
  assert.equal(await tilted(page).count(), 0, "a click that wanders turns nothing");
  await page.mouse.move(x + width / 2, y - 60, { steps: 5 });
  await tilted(page).waitFor();
  await page.waitForFunction(() => Math.abs(document.querySelector(".solid-console").drawn.models.at(-1).view[3]) > 1e-4);
  assert.equal(await page.locator(".is-paused").count(), 0);
  assert.equal(await page.locator(".workspace[aria-disabled=true]").count(), 0, "nothing is locked");
  await page.keyboard.down("x");
  await page.locator(".control-button.is-pressed").first().waitFor();
  await page.keyboard.up("x");
  await page.mouse.up();
  await tilted(page).waitFor({ state: "detached" });
  await page.waitForFunction(() => document.querySelector(".solid-console").drawn);
  (await view()).forEach((n, i) => assert.ok(Math.abs(n - flat[i]) < 1e-6, `${i}: ${n}, not ${flat[i]}`));
});

test("buttons, touch and other mouse buttons don't turn the console", async (t) => {
  const page = await openDesk(t);
  const drag = async (box, button) => {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down({ button });
    await page.mouse.move(box.x + box.width / 2 + 90, box.y, { steps: 5 });
    const turning = await tilted(page).count();
    await page.mouse.up({ button });
    return turning;
  };
  assert.equal(await drag(await page.locator(".dpad").boundingBox()), 0);
  assert.equal(await drag(await page.getByRole("button", { name: "A", exact: true }).first().boundingBox()), 0);
  const box = await page.locator(".handheld").boundingBox();
  assert.equal(await drag({ ...box, y: box.y + box.height * .4 }, "right"), 0);

  const phone = await openDesk(t, { viewport: { width: 390, height: 844 }, ...PHONE });
  const { x, y, width, height } = await phone.locator(".handheld").boundingBox();
  const client = await phone.context().newCDPSession(phone);
  const at = [x + width / 2, y + height * .93];
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at[0], y: at[1] }] });
  for (let i = 1; i < 6; i += 1) {
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: at[0] + i * 15, y: at[1] }] });
  }
  assert.equal(await tilted(phone).count(), 0);
});

test("whatever moves the console next waits until it lies flat, even while it is held", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "WAITS" });
  const press = (selector) => page.evaluate((name) => document.querySelector(name).click(), selector);
  const actions = {
    "take apart": ['[aria-label="Screen only"]', ".workshop"],
    "volume dial": ['button[aria-label*="ute"]', ".dial-arm"],
    "save ring": [".cartridge-hover-target", ".save-ring"],
  };
  for (const held of [true, false]) {
    for (const [name, [button, started]] of Object.entries(actions)) {
      const { x, y, width } = await grab(page);
      await page.mouse.move(x + width / 2, y, { steps: 5 });
      await tilted(page).waitFor();
      await page.waitForFunction(() => Math.abs(document.querySelector(".solid-console").drawn.models.at(-1).view[3]) > 1e-4);
      if (!held) await page.mouse.up();
      await watch(page);
      await press(button);
      await page.locator(started).first().waitFor({ state: "attached" });
      const frames = await watched(page);
      const first = frames.findIndex(({ moving }) => moving);
      assert.ok(frames[0].tilted, `${name}: it was tilted`);
      assert.ok(frames.slice(first).every((frame) => !frame.tilted), `${name} starts once it is flat`);
      if (held) await page.mouse.up();
      if (name === "save ring") {
        await page.keyboard.press("Escape");
        await page.locator(".save-ring").waitFor({ state: "detached" });
      }
      if (name === "take apart") {
        await page.waitForFunction(() => !document.querySelector(".workshop, .view-zoom-in"));
        await page.getByRole("button", { name: "Show console", exact: true }).first().click();
        await page.waitForFunction(() => !document.querySelector(".workshop, .view-zoom-out, .cartridge-inserting"));
      }
      await page.locator(".dial-arm").waitFor({ state: "detached" });
      await waitForControls(page);
      await page.waitForFunction(() => document.querySelector(".solid-console").drawn);
    }
  }
});

test("a cartridge picked while the console is tilted goes in once it lies flat", async (t) => {
  const page = await openDesk(t);
  const cart = await addCart(page, { title: "PICKED" });
  const { x, y, width } = await grab(page);
  await page.mouse.move(x + width / 2, y, { steps: 5 });
  await tilted(page).waitFor();
  await watch(page);
  await cart.evaluate((node) => node.click());
  await page.locator(".cartridge-preflight").waitFor();
  const frames = await watched(page);
  assert.ok(frames[0].tilted && frames.slice(frames.findIndex(({ moving }) => moving)).every((frame) => !frame.tilted));
  await playing(page);
  await page.mouse.up();
});
