import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { SOUND_NAMES, renderSound } from "../../app/lib/soundRecipes.js";
import {
  addCart, closeMenu, closeRing, ejectGame, openDesk, openMenu, openRing, playCart, playing, ringAtRest, settledHeader,
  stillPicture, waitForControls,
} from "./helpers.mjs";

test("the opened file plays sound through the audio worklet", async (t) => {
  const page = await openDesk(t, { reducedMotion: "reduce" });
  assert.equal(new URL(page.url()).protocol, "file:");
  await page.getByRole("button", { name: "Emulation", exact: true }).click();
  await page.getByRole("button", { name: "Show technical readout" }).click();
  await page.locator("#emulation-drawer").getByLabel("Close emulation settings").click();
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer[aria-busy=false]").waitFor();
  const game = page.getByLabel("Play Tetris", { exact: true });
  if (!(await game.count())) return t.skip("Local test game unavailable");
  await game.click();
  await page.locator(".desk-status[data-live=true]").waitFor({ timeout: 20000 });
  await page.locator('.technical-readout[data-audio-mode="worklet"][data-audio-state="ON"]').waitFor({ state: "attached" });
});

test("the idle cartridge looks towards the pointer", { timeout: 60000 }, async (t) => {
  const page = await openDesk(t);
  // Average position of the dark eye pixels across the cartridge's face.
  const gaze = () =>
    page.evaluate(() => {
      const { data } = document.querySelector("canvas.frame-source").getContext("2d").getImageData(66, 20, 26, 14);
      let total = 0;
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 60) continue;
        total += (i / 4) % 26;
        count += 1;
      }
      return count ? total / count : null;
    });
  const box = await page.locator(".lcd-output").boundingBox();
  await page.mouse.move(box.x - 300, box.y + 40);
  // The eyes ease across.
  await page.waitForTimeout(600);
  const left = await gaze();
  await page.mouse.move(box.x + box.width + 300, box.y + 40);
  while ((await gaze()) <= left + 2) await page.waitForTimeout(100);
});

test("the power light fades with the cartridge and an eject never shows the old picture", async (t) => {
  const page = await openDesk(t);
  // From 0 for dark to 1 for lit, by the colour the lamp is drawn in.
  await page.evaluate(() => {
    window.powerLight = () => {
      const { colour, off, lit } = window.drawingIn(document.querySelector(".device-rig")).parts.find(({ item }) => item.part.lit).item;
      const most = lit.reduce((best, n, i) => Math.abs(n - off[i]) > Math.abs(lit[best] - off[best]) ? i : best, 0);
      return Number(((colour[most] - off[most]) / (lit[most] - off[most])).toFixed(4));
    };
  });
  const light = () => page.evaluate(() => window.powerLight());
  assert.equal(await light(), 0);
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer.open").waitFor();
  const cart = page.locator('.tabletop-cartridge[aria-label="Play Tetris"]');
  if (!(await cart.count())) return t.skip("Local Tetris fixture unavailable");
  await page.evaluate(() => {
    window.light = [];
    const sample = () => {
      window.light.push(window.powerLight());
      window.requestAnimationFrame(sample);
    };
    sample();
  });
  const partial = () => page.evaluate(() => window.light.splice(0).some((level) => level > 0.05 && level < 0.95));
  await cart.click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => window.light.at(-1) === 1);
  assert.ok(await partial(), "warms up");
  await waitForControls(page);
  await page.locator(".cartridge-hover-target").click();
  await page.locator(".save-ring[data-open=true]").waitFor();
  await waitForControls(page);
  await page.locator(".eject-button").focus();
  await page.keyboard.down("Space");
  await page.locator(".idle-open").waitFor();
  // The idle scene is already on the source canvas when the screen returns.
  assert.ok(await page.locator(".frame-source").evaluate((canvas) => {
    const { data } = canvas.getContext("2d").getImageData(0, 0, 160, 144);
    return new Set(new Uint32Array(data.buffer)).size > 2;
  }));
  await page.keyboard.up("Space");
  await page.waitForFunction(() => window.light.at(-1) === 0);
  assert.ok(await partial(), "dies away");
});

test("the camera saves a clean picture, and a held press records a clip that skips pauses", async (t) => {
  const page = await openDesk(t);
  const camera = page.locator(".capture-button");
  assert.equal(await camera.isDisabled(), true);
  await (await addCart(page, { title: "CAMERA", banks: 8 })).click();
  await page.locator(".capture-button:enabled").waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);

  const pictureSaved = page.waitForEvent("download");
  await camera.click();
  const picture = await pictureSaved;
  assert.match(picture.suggestedFilename(), /^CAMERA-\d{4}-\d\d-\d\d-\d{6}\.png$/);
  const png = readFileSync(await picture.path());
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [960, 864]);
  await page.locator(".game-print").filter({ hasText: "Picture saved" }).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.className.includes("capture-button")), false);

  const box = await camera.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.locator('.capture-button[data-recording="true"]').waitFor();
  await page.mouse.up();
  await camera.filter({ hasText: /0:0[1-9]/ }).waitFor();
  await page.getByRole("button", { name: "Options", exact: true }).click();
  await page.locator('.capture-button[data-paused="true"]').waitFor({ state: "attached" });
  const length = await camera.textContent();
  await page.waitForTimeout(2500);
  assert.equal(await camera.textContent(), length, "a pause adds nothing to the clip");
  await waitForControls(page);
  await page.keyboard.press("Escape");
  await page.locator('.capture-button[data-paused="false"]').waitFor();
  const clipSaved = page.waitForEvent("download");
  await camera.click();
  const clip = await clipSaved;
  assert.match(clip.suggestedFilename(), /^CAMERA-.*\.(webm|mp4)$/);
  assert.ok(readFileSync(await clip.path()).length > 1000);
  await page.locator(".game-print").filter({ hasText: "Clip saved" }).waitFor();
  assert.equal(await camera.getAttribute("data-recording"), "false");
});

test("the header fits its camera button on narrow windows and phones", async (t) => {
  const page = await openDesk(t);
  for (const width of [320, 351, 375, 390, 430, 621, 760]) {
    await page.setViewportSize({ width, height: 800 });
    const [brand, tools] = await settledHeader(page);
    assert.ok(brand.right <= tools.left && tools.right <= width, `header at ${width}`);
  }
});

// Names each desk sound as it starts, by a sample from its buffer.
async function listen(t, options) {
  const page = await openDesk(t, options);
  const samples = SOUND_NAMES.map((name) => [name, renderSound(name)[200]]);
  await page.evaluate((known) => {
    window.heard = [];
    const start = window.AudioBufferSourceNode.prototype.start;
    window.AudioBufferSourceNode.prototype.start = function (...args) {
      window.heard.push(known.find(([, sample]) => sample === this.buffer.getChannelData(0)[200])?.[0]);
      return start.apply(this, args);
    };
  }, samples);
  const heard = () => page.evaluate(() => window.heard.splice(0));
  return { page, heard };
}

test("desk sounds follow drawers, buttons and settings, and have their own switch", async (t) => {
  const { page, heard } = await listen(t);
  const settled = (selector) => page.waitForFunction((name) => !document.querySelector(name).getAnimations().length, selector);
  await page.getByLabel("Options", { exact: true }).click();
  await page.locator("#options-drawer.open").waitFor();
  await settled("#options-drawer");
  const opening = await heard();
  assert.deepEqual([opening.filter((name) => name === "rail").length, opening.at(-1)], [1, "stop"]);

  await page.getByRole("button", { name: "Screen & sound" }).click();
  await heard();
  const toggle = page.getByRole("button", { name: "Desk sounds" });
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  await toggle.click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  assert.ok(await page.getByLabel("Desk sound volume").isDisabled());
  await page.keyboard.press("Escape");
  await settled("#options-drawer");
  await page.keyboard.press("x");
  assert.deepEqual(await heard(), [], "nothing plays while they are off");

  await page.reload();
  await page.locator(".idle-open").waitFor();
  await page.getByLabel("Options", { exact: true }).click();
  await page.getByRole("button", { name: "Screen & sound" }).click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "false", "the choice is remembered");
});

test("console buttons are quiet until they are switched on, and in screen-only mode", async (t) => {
  const { page, heard } = await listen(t);
  const press = async () => {
    await heard();
    await page.keyboard.down("x");
    await page.keyboard.down("x");
    await page.waitForTimeout(80);
    await page.keyboard.up("x");
    await page.waitForTimeout(100);
    return heard();
  };
  await page.locator(".device-rig").click({ position: { x: 5, y: 300 } });
  assert.deepEqual(await press(), [], "off to begin with");

  await page.getByLabel("Options", { exact: true }).click();
  await page.getByRole("button", { name: "Screen & sound" }).click();
  await page.getByRole("button", { name: "Button sounds" }).click();
  await page.keyboard.press("Escape");
  await waitForControls(page);
  // Let the closing Options drawer finish its slide before recording button clicks.
  await page.waitForFunction(() => document.querySelector("#options-drawer")?.getAnimations().length === 0);
  await page.waitForTimeout(80);
  assert.deepEqual(await press(), ["buttonDown", "buttonUp"], "once down and once up");

  await page.locator('.desk-button[aria-label="Screen only"]:enabled').click();
  // The console slides back from the drawer before the arms start.
  await page.locator(".screen-only").waitFor();
  await waitForControls(page);
  assert.deepEqual(await press(), [], "quiet in screen-only mode");
});

test("an inserted cartridge slides and seats, and the arms work the console", async (t) => {
  const { page, heard } = await listen(t);
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer.open").waitFor();
  const game = page.getByLabel("Play Tetris", { exact: true });
  if (!(await game.count())) return t.skip("Local test game unavailable");
  await game.click();
  await page.locator(".desk-status[data-live=true]").waitFor({ timeout: 20000 });
  const inserting = await heard();
  for (const name of ["lift", "seat"]) assert.equal(inserting.filter((sound) => sound === name).length, 1, name);
  await waitForControls(page);
  await page.locator('.desk-button[aria-label="Screen only"]:enabled').click();
  await page.locator(".workshop").waitFor({ state: "attached" });
  const opening = await heard();
  assert.equal(opening.filter((sound) => sound === "motor").length, 2);
  assert.equal(opening.filter((sound) => sound === "grab").length, 10);
  assert.ok(opening.filter((sound) => sound === "release").length >= 10);
});

test("a colour change whooshes and lands once", async (t) => {
  const { page, heard } = await listen(t);
  await page.getByLabel("Options", { exact: true }).click();
  await waitForControls(page);
  // A slow computer starts the drawer's own sounds late, so hear those out first.
  await page.waitForFunction(() => window.heard.includes("stop"));
  await heard();
  await page.locator(".shell-picker").getByRole("button", { name: "Radiant Red", exact: true }).click();
  await page.locator(".device-rig[data-turning]").waitFor();
  await page.locator(".device-rig[data-turning]").waitFor({ state: "detached" });
  assert.deepEqual(await heard(), ["key", "air", "slap"]);
});

test("the LCD comes back after a menu or a state cuts the start-up short", async (t) => {
  const page = await openDesk(t);
  const uncovered = () => page.waitForFunction(() =>
    document.querySelector(".device-rig .lcd-output")?.dataset.covered === "off"
    && !document.querySelector(".is-paused"));
  const entry = await addCart(page, { title: "COVERED", banks: 4 });
  // Open Options in the gap between the cartridge seating and its first frame.
  await page.evaluate(() => {
    const button = document.querySelector('[aria-label="Options"]');
    const watch = new window.MutationObserver(() => {
      if (button.disabled || !document.querySelector(".is-cartridge-starting:not(.is-cartridge-switching)")) return;
      watch.disconnect();
      button.click();
    });
    watch.observe(document.body, { subtree: true, attributes: true });
  });
  await entry.click();
  await page.locator("#options-drawer.open").waitFor({ timeout: 20000 });
  await closeMenu(page);
  await uncovered();

  await playing(page);
  await openRing(page);
  await page.getByLabel("Save current game to slot 1", { exact: true }).click();
  await page.locator(".ring-title").filter({ hasText: "Slot 1 saved." }).waitFor();
  await closeRing(page);
  await openMenu(page, "Emulation");
  await page.getByRole("button", { name: "Offer to resume games" }).click();
  await closeMenu(page);
  await ejectGame(page);
  await page.locator(".idle-open").click();
  await waitForControls(page);
  await page.locator(".tabletop-cartridge").click();
  await page.locator(".cartridge-hover-target:enabled").click();
  await ringAtRest(page);
  await page.getByLabel("Next save").click();
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await page.locator(".save-ring").waitFor({ state: "detached" });
  await uncovered();
});

test("a pause starts from the game's picture, never from its finished screen", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "PAUSING", banks: 16 });
  // Note every picture the paused LCD is given.
  await page.evaluate(() => {
    const upload = window.WebGL2RenderingContext.prototype.texSubImage2D;
    window.WebGL2RenderingContext.prototype.texSubImage2D = function (...args) {
      if (this.canvas.dataset.paused === "on") window.pausePictures.push(args.at(-1).join());
      return upload.apply(this, args);
    };
  });
  // The second pause follows a finished one, which must not show through.
  for (const pause of ["first", "second"]) {
    await page.evaluate(() => { window.pausePictures = []; });
    await openMenu(page, "Options");
    await page.waitForTimeout(800);
    const pictures = await page.evaluate(() => window.pausePictures);
    const finished = pictures.at(-1);
    assert.ok(pictures.length > 1, `the ${pause} pause animates`);
    assert.notEqual(pictures[0], finished, `the ${pause} pause opens on its finished screen`);
    await closeMenu(page);
  }
});

test("the LCD redraws after the graphics hardware resets", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "RESET", banks: 8 });
  const before = await stillPicture(page);
  await page.evaluate(async () => {
    const canvas = document.querySelector(".lcd-output");
    const reset = canvas.getContext("webgl2").getExtension("WEBGL_lose_context");
    const lost = new Promise((resolve) => { canvas.addEventListener("webglcontextlost", resolve, { once: true }); });
    reset.loseContext();
    await lost;
    await new Promise((resolve) => { window.setTimeout(resolve, 50); });
    reset.restoreContext();
  });
  await page.waitForTimeout(300);
  assert.equal(await stillPicture(page), before);
});

test("the LCD recovers a first frame delivered during a graphics reset", async (t) => {
  const page = await openDesk(t);
  const source = readFileSync(new URL("../../app/lib/lcdShader.js", import.meta.url), "utf8");
  const brightness = await page.evaluate(async (moduleSource) => {
    const { LCDShaderRenderer } = await import("data:text/javascript," + encodeURIComponent(moduleSource));
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 144;
    document.body.append(canvas);
    const renderer = new LCDShaderRenderer(canvas);
    const gl = canvas.getContext("webgl2");
    const reset = gl.getExtension("WEBGL_lose_context");
    const once = (event) => new Promise((resolve) => {
      canvas.addEventListener(event, resolve, { once: true });
    });
    const lost = once("webglcontextlost");
    reset.loseContext();
    await lost;
    renderer.uploadFrame(new Uint8Array(160 * 144 * 4).fill(255));
    const restored = once("webglcontextrestored");
    await new Promise((resolve) => { window.setTimeout(resolve, 50); });
    reset.restoreContext();
    await restored;
    const pixel = new Uint8Array(4);
    gl.readPixels(80, 72, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    renderer.dispose();
    canvas.remove();
    return pixel[0];
  }, source);
  assert.ok(brightness > 0);
});

test("mute turns the right dial on DMG and the left on Color, without stacking arms", async t => {
  const page = await openDesk(t);
  const button = page.locator(".sound-button");
  // Adds up how far the wheel rolls, in degrees, and counts the frames since it last did.
  await page.evaluate(() => {
    window.wheel = { rolled: 0, still: 0 };
    let last = null;
    const sample = () => {
      const pose = window.drawingIn(document.querySelector(".device-rig"))?.find("volume")[0]?.item.pose;
      const angle = pose ? Math.atan2(pose[1], pose[0]) * 180 / Math.PI : null;
      const by = angle === null || last === null ? 0 : ((angle - last + 540) % 360) - 180;
      window.wheel.rolled += by;
      window.wheel.still = by || !window.wheel.rolled ? 0 : window.wheel.still + 1;
      last = angle;
      window.requestAnimationFrame(sample);
    };
    sample();
  });
  for (const side of ["right", "left"]) {
    if (side === "left") {
      await openMenu(page, "Options");
      await page.locator(".model-switch button:last-child").click();
      await page.locator(".handheld.cgb").waitFor();
      await waitForControls(page);
      await closeMenu(page);
    }
    await page.evaluate(() => { window.wheel.rolled = 0; });
    await button.click();
    await page.locator(`.dial-arm .arm-${side}`).waitFor({ state: "attached" });
    assert.equal(await button.getAttribute("aria-label"), "Unmute");
    // The line along the front of the resting console fades as the case leans away.
    const shape = await page.waitForFunction(() => {
      const { find } = window.drawingIn(), front = find("case-front")[0].item;
      if (front.lip > 0.25) return null;
      const { points } = front.shape, spots = Array.from({ length: points.length / 3 }, (_, i) => points.slice(i * 3, i * 3 + 3));
      const nearest = (list) => Math.max(...list.map((spot) => spot[2]));
      // Round the outside of the back half, where it meets the front one.
      const back = find("case-back")[0].item.shape.points, seam = nearest(Array.from({ length: back.length / 3 }, (_, i) => back.slice(i * 3, i * 3 + 3)));
      const rim = [];
      for (let i = 0; i < back.length; i += 3) if (back[i + 2] > seam - 0.01) rim.push([back[i], back[i + 1]]);
      rim.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const half = (list) => list.reduce((hull, spot) => {
        while (hull.length > 1 && cross(hull.at(-2), hull.at(-1), spot) <= 1e-3) hull.pop();
        return [...hull, spot];
      }, []).slice(0, -1);
      const hull = [...half(rim), ...half(rim.reverse())];
      const ways = hull.map((spot, i) => { const next = hull[(i + 1) % hull.length]; return Math.atan2(next[1] - spot[1], next[0] - spot[0]); });
      const longs = hull.map((spot, i) => { const next = hull[(i + 1) % hull.length]; return Math.hypot(next[0] - spot[0], next[1] - spot[1]); });
      const turns = ways.map((way, i) => (((ways[(i + 1) % ways.length] - way) * 180 / Math.PI) % 360 + 360) % 360);
      return {
        // The most that a flat piece of it cuts inside the curve it stands for.
        cut: Math.max(...turns.map((turn, i) => turn > 45 ? 0 : Math.min(longs[i], longs[(i + 1) % hull.length]) / 2 * Math.tan(turn / 4 * Math.PI / 180))),
        corner: nearest(spots.filter(([x, y]) => x > 370 && y > 600)), face: nearest(spots.filter(([x, y]) => x < 200 && y > 300)),
        slots: (find("case-front")[0].item.part.art[0].markup + find("speaker-cloth")[0].item.part.art?.[0]?.markup).match(/var\(--groove, #817785\)/g)?.length,
      };
    }).then((handle) => handle.jsonValue());
    assert.ok(shape.cut < 0.5, `the back's corners are round, with flats no more than ${shape.cut} deep`);
    if (side === "right") {
      assert.ok(shape.corner < -5 && shape.face > -1, `the speaker corner slopes back: ${shape.corner} against ${shape.face}`);
      assert.equal(shape.slots, 6, "with six slots in it");
    }
    await page.waitForFunction(() => window.wheel.still > 5);
    const muted = await page.evaluate(() => window.wheel.rolled);
    assert.ok(Math.abs(muted) > 30, `the wheel only rolls ${muted} degrees`);
    assert.equal(Math.sign(muted), side === "right" ? -1 : 1);
    await button.click();
    assert.equal(await button.getAttribute("aria-label"), "Mute");
    await page.waitForFunction(() => Math.abs(window.wheel.rolled) < 1);
    assert.equal(await page.locator(".dial-arm .robot-arm").count(), 1);
    await waitForControls(page);
    assert.equal(await page.locator(".dial-arm").count(), 0);
    assert.equal(await page.locator(".handheld").evaluate(node => node.style.clipPath), "");
    assert.equal(await page.evaluate(() => window.drawingIn().find("case-front")[0].item.lip), 1, "square on, its lines are back");
  }
  await button.click();
  await page.locator(".dial-arm").waitFor();
  await page.setViewportSize({ width: 1100, height: 730 });
  await waitForControls(page);
  assert.equal(await page.locator(".dial-arm, .device-rig[data-turning]").count(), 0);
});
