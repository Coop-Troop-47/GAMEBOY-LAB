import assert from "node:assert/strict";
import test from "node:test";
import {
  closeMenu, openDesk, openMenu, playCart, playing, recordSwap, resizeWindow, waitForControls, waitForTable,
} from "./helpers.mjs";

const box = (page, selector) => page.locator(selector).first().evaluate((node) => node.getBoundingClientRect().toJSON());

// Waits for the console to stop moving after a change.
async function settled(page, selector = ".device-rig .screen-frame") {
  let last = "";
  for (let same = 0; same < 4;) {
    const now = JSON.stringify(await box(page, selector));
    same = now === last ? same + 1 : 0;
    last = now;
    await page.waitForTimeout(60);
  }
  return JSON.parse(last);
}

test("the console fits the window and moves clear of an open menu", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "LAYOUT" });
  for (const model of ["dmg", "cgb"]) {
    if (model === "cgb") {
      await recordSwap(page, "cgb");
      await playing(page, "GBC");
    }
    for (const [width, height] of [[1920, 1080], [1320, 820], [1180, 660], [900, 700]]) {
      const at = `${model} ${width}x${height}`;
      await page.setViewportSize({ width, height });
      await settled(page);
      const shell = await box(page, ".device-rig .handheld");
      const bar = await box(page, ".topbar");
      assert.ok(shell.top >= bar.bottom - 1 && shell.bottom <= height && shell.left >= 0 && shell.right <= width, at);
      assert.ok(Math.abs((shell.left + shell.right) / 2 - width / 2) < 2, `${at} centred`);
      assert.deepEqual(await page.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.scrollingElement;
        return [scrollWidth, scrollHeight];
      }), [width, height], `${at} never scrolls`);
      // The cartridge rises when it is pointed at, and still shows in full.
      await page.locator(".cartridge-hover-target").hover();
      await settled(page, ".game-cartridge");
      assert.ok((await box(page, ".game-cartridge")).top >= bar.bottom - 1, `${at} raised cartridge`);
      await page.mouse.move(width / 2, height - 2);
      if (width < 1180) continue;
      await openMenu(page, "Options");
      await settled(page);
      assert.ok((await box(page, ".device-rig .handheld")).right <= (await box(page, "#options-drawer")).left, `${at} Options`);
      await closeMenu(page);
      await page.locator(".tray-handle").click();
      await waitForControls(page);
      await settled(page);
      assert.ok((await box(page, ".device-rig .handheld")).left >= (await box(page, "#library-drawer")).right, `${at} library`);
      await page.keyboard.press("Escape");
      await waitForControls(page);
    }
  }
});

test("whole-number scaling gives every game pixel the same block", async (t) => {
  for (const density of [1, 1.5, 2]) {
    const page = await openDesk(t, { density });
    await openMenu(page, "Emulation");
    await page.getByRole("button", { name: "Integer display scaling" }).click();
    assert.equal(await page.getByLabel("Manual Game Boy scale").count(), 0);
    await closeMenu(page);
    for (const step of ["dmg console", "cgb console", "cgb screen", "dmg screen"]) {
      const [model, view] = step.split(" ");
      if (step === "cgb screen") {
        await page.getByLabel("Screen only", { exact: true }).click();
        await page.locator(".screen-only").waitFor();
        await page.waitForFunction(() => !document.querySelector(".workshop, .view-zoom-in"));
      } else if (step !== "dmg console") await recordSwap(page, model);
      for (const [width, height] of [[1320, 820], [1000, 700]]) {
        await resizeWindow(page, width, height);
        const lcd = await settled(page, ".lcd-output");
        const block = lcd.width * density / 160;
        const at = `${model} ${view} ${width}x${height} at ${density}x: ${block}`;
        assert.ok(block > 0.99 && Math.abs(block - Math.round(block)) < 0.002, at);
        await page.waitForFunction((size) => document.querySelector(".lcd-output").width === size, Math.round(block) * 160);
      }
    }
  }
});

test("the LCD ends a slow resize at exactly its new size", async (t) => {
  const page = await openDesk(t);
  // A busy computer starts the console's glide late. A long glide is the same to the LCD.
  await page.addStyleTag({ content: ".device-rig { transition-duration: 900ms !important; }" });
  for (const [width, height] of [[1000, 700], [1320, 820]]) {
    await page.setViewportSize({ width, height });
    const glide = () => page.evaluate(() =>
      document.querySelector(".device-rig").getAnimations().filter(({ transitionProperty }) => transitionProperty === "transform").length);
    await page.waitForFunction(() => document.querySelector(".device-rig").getAnimations().length);
    assert.equal(await glide(), 1);
    await page.waitForFunction(() => !document.querySelector(".device-rig").getAnimations().length);
    await page.waitForTimeout(100);
    const [drawn, shown] = await page.locator(".lcd-output").evaluate((lcd) =>
      [lcd.width, Math.round(lcd.getBoundingClientRect().width * window.devicePixelRatio)]);
    assert.equal(drawn, shown, `${width}x${height}`);
  }
});

test("the scale slider and the wheel resize the console, but not under whole-number scaling", async (t) => {
  const page = await openDesk(t);
  await openMenu(page, "Options");
  await page.getByLabel("Show hints").click();
  await closeMenu(page);
  const width = async () => (await settled(page, ".device-rig .handheld")).width;
  const large = await width();
  await openMenu(page, "Emulation");
  await page.getByLabel("Manual Game Boy scale").fill("60");
  await closeMenu(page);
  const small = await width();
  assert.ok(Math.abs(small / large - 60 / 90) < 0.01);
  await page.locator(".device-rig").hover();
  await page.mouse.wheel(0, -200);
  await page.waitForTimeout(100);
  const wheeled = await width();
  assert.ok(wheeled > small);
  await openMenu(page, "Emulation");
  await page.getByRole("button", { name: "Integer display scaling" }).click();
  await closeMenu(page);
  const fixed = await width();
  await page.locator(".device-rig").hover();
  await page.mouse.wheel(0, -200);
  await page.locator(".scale-toast").filter({ hasText: "INTEGER SCALING IS ON" }).waitFor();
  assert.equal(await width(), fixed);
});

// Measured from photographs of real consoles, as shares of the case. The Game Boy's A and B
// come from MouseBiteLabs' DMGC-IPS-01 board file, which fits the real case, and agree with
// the front view in Nintendo's design patent (USD318884).
const REAL_CENTRES = {
  dmg: { dpad: [0.204, 0.681], b: [0.7, 0.694], a: [0.861, 0.648], select: [0.363, 0.83], start: [0.534, 0.83], "speaker-cloth": [0.796, 0.894] },
  cgb: { dpad: [0.203, 0.668], b: [0.672, 0.684], a: [0.853, 0.65], select: [0.427, 0.838], start: [0.578, 0.838], "speaker-cloth": [0.839, 0.892] },
};

test("the controls sit where they do on the real consoles, except on a phone", async (t) => {
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  for (const options of [{}, phone]) {
    const page = await openDesk(t, options);
    for (const [model, parts] of Object.entries(REAL_CENTRES)) {
      if (model === "cgb") await recordSwap(page, "cgb");
      await settled(page);
      const handheld = page.locator(`.device-rig .handheld.${model}`);
      assert.equal(await handheld.evaluate((node) => ["real", "upright", "wide"].filter((form) => node.classList.contains(form)).join()),
        options === phone ? "upright" : "real");
      const off = await handheld.evaluate((node, places) => {
        const shell = node.getBoundingClientRect(), drawing = window.drawingIn(node);
        return Math.max(...Object.entries(places).flatMap(([name, [x, y]]) => {
          // Where it can be pressed, and where it is drawn. The top of a button stands
          // nearer than the case, so low on the console it shows up to half a percent lower.
          const button = node.querySelector(`.${name}, [aria-label=${name} i]`);
          const boxes = [button?.getBoundingClientRect(), drawing.box(name, { top: true })].filter(Boolean);
          return boxes.flatMap((part) => [
            Math.abs((part.left + part.width / 2 - shell.left) / shell.width - x),
            Math.abs((part.top + part.height / 2 - shell.top) / shell.height - y),
          ]);
        }));
      }, parts);
      assert.equal(off < 0.012, options !== phone, `${model} is out by ${off}`);
    }
  }
});

// At the largest size on a narrow window the console fills the room beside the
// tray, and its outline is drawn just outside that room.
test("the outline shows all round a console that fills the room beside the tray", async (t) => {
  const page = await openDesk(t, { viewport: { width: 1150, height: 1100 } });
  await openMenu(page, "Emulation");
  await page.getByLabel("Manual Game Boy scale").fill("100");
  await closeMenu(page);
  await page.locator(".tray-handle").click();
  await waitForTable(page);
  const box = await settled(page, ".device-rig .handheld");
  const inked = async (x) => {
    const strip = await page.screenshot({ clip: { x, y: box.y + box.height / 8, width: 2, height: 100 } });
    return page.evaluate(async (png) => {
      const image = await window.createImageBitmap(await (await window.fetch(`data:image/png;base64,${png}`)).blob());
      const ink = new window.OffscreenCanvas(image.width, image.height).getContext("2d");
      ink.drawImage(image, 0, 0);
      const { data } = ink.getImageData(0, 0, image.width, image.height);
      return data.some((value, i) => i % 4 === 0 && value + data[i + 1] + data[i + 2] < 200);
    }, strip.toString("base64"));
  };
  assert.ok(await inked(Math.floor(box.x) - 2), "left outline");
});

test("the largest console's shadow stays on the screen", async (t) => {
  const page = await openDesk(t, { viewport: { width: 1280, height: 720 } });
  await openMenu(page, "Emulation");
  await page.getByLabel("Manual Game Boy scale").fill("100");
  await closeMenu(page);
  const box = await settled(page, ".device-rig .handheld");
  const shadow = 10 * await page.locator(".device-rig .handheld").evaluate((node) => node.getBoundingClientRect().width / node.offsetWidth);
  assert.ok(box.y + box.height + shadow <= 720, `the case ends at ${box.y + box.height}`);
});

test("the largest console's outline stays on an upright phone", async (t) => {
  const page = await openDesk(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await openMenu(page, "Emulation");
  await page.getByLabel("Manual Game Boy scale").fill("100");
  await closeMenu(page);
  const box = await settled(page, ".device-rig .handheld");
  const outline = 3 * await page.locator(".device-rig .handheld").evaluate((node) => node.getBoundingClientRect().width / node.offsetWidth);
  assert.ok(box.x >= outline && box.x + box.width + outline <= 390, `the case runs from ${box.x} to ${box.x + box.width}`);
});
