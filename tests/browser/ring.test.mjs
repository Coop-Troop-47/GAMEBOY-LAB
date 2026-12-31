import assert from "node:assert/strict";
import test from "node:test";
import {
  PHONE, PROGRAMS, closeRing, flick, openDesk, openRing, playCart, ringAtRest, waitForControls,
  waitForMotion,
} from "./helpers.mjs";

const title = (page, text) => page.locator(".ring-title h2").filter({ hasText: text }).waitFor();

async function saveMany(page, count) {
  await openRing(page);
  for (let slot = 1; slot <= count; slot += 1) {
    await page.getByLabel(`Save current game to slot ${slot}`, { exact: true }).click();
    await title(page, `Slot ${slot}`);
    await page.getByLabel("Previous save").click();
    await title(page, "New save");
  }
  await ringAtRest(page);
}

// Notes where every cartridge is drawn, and the console, on each frame.
const watch = (page) => page.evaluate(() => {
  window.cancelAnimationFrame(window.ringWatch);
  window.ringFrames = [];
  window.worstStretch = 0;
  // This runs before anything moves, so it finds what the last frame left on the screen.
  let last = window.performance.now();
  const sample = (time) => {
    window.ringWatch = window.requestAnimationFrame(sample);
    const parts = {};
    for (const cart of document.querySelectorAll(".ring-cart")) {
      if (cart.style.visibility === "hidden") continue;
      const matrix = new window.DOMMatrix(cart.style.transform);
      const { m41, m42, m43 } = matrix;
      const width = Math.hypot(matrix.m11, matrix.m12, matrix.m13);
      const depth = Math.hypot(matrix.m31, matrix.m32, matrix.m33);
      window.worstStretch = Math.max(window.worstStretch, Math.abs(width - depth));
      parts[cart.dataset.id] = [m41, m42, m43];
    }
    parts.console = [document.querySelector(".handheld").getBoundingClientRect().top];
    window.ringFrames.push({ time: last, parts });
    last = time;
  };
  window.ringWatch = window.requestAnimationFrame(sample);
});

// The worst snap, in pixels a millisecond: a frame that fits neither the speed
// before it, nor the speed after it, nor a steady change between them. A slow
// computer draws fewer frames, so more speed is honestly gained in each of them.
const worstSnap = (page, only) => page.evaluate((part) => {
  const frames = window.ringFrames;
  const step = (i, id) => {
    const [from, to] = [frames[i - 1], frames[i]];
    const time = Math.min(50, Math.max(16, to.time - from.time));
    return from.parts[id] && to.parts[id]?.map((at, j) => (at - from.parts[id][j]) / time);
  };
  const apart = (a, b) => Math.hypot(...a.map((value, j) => value - b[j]));
  let worst = [0];
  for (let i = 2; i < frames.length - 1; i += 1) {
    for (const id of part ? [part] : Object.keys(frames[i].parts)) {
      const steps = [step(i - 1, id), step(i, id), step(i + 1, id)];
      if (!steps.every(Boolean)) continue;
      const between = steps[0].map((speed, j) => (speed + steps[2][j]) / 2);
      const frame = Math.min(50, Math.max(17, frames[i].time - frames[i - 1].time)) / 17;
      const snap = Math.min(...[steps[0], steps[2], between].map((speed) => apart(steps[1], speed))) / frame;
      if (snap > worst[0]) worst = [snap, id, Math.round(frames[i].time - frames[0].time), steps];
    }
  }
  return worst;
}, only);

test("the cartridge turns its screen to the player, and saving or loading works from the ring itself", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "RINGONE", program: PROGRAMS.flicker });
  await openRing(page);
  const facing = (slot) => page.locator(`.ring-cart[data-slot="${slot}"]`).evaluate((cart) =>
    new window.DOMMatrix(cart.style.transform).m11);
  assert.ok(await facing("new") < -0.9, "its back faces the player");
  const console = await page.locator(".handheld").boundingBox();
  assert.ok(console.y > page.viewportSize().height, "the console has made way");
  const front = await page.locator(".ring-cart").boundingBox();
  const centre = [front.x + front.width / 2, front.y + front.height / 2];
  await page.mouse.click(...centre);
  await title(page, "Slot 1");
  assert.equal(await page.locator(".ring-cart").count(), 2);
  await ringAtRest(page);
  assert.ok(await facing(0) < -0.9, "the saved cartridge still faces the player");
  // The front one covers what is behind it.
  assert.equal(await page.evaluate(([x, y]) =>
    document.elementFromPoint(x, y).closest(".ring-cart")?.dataset.slot, centre), "0");
  await page.mouse.click(...centre);
  await page.locator(".save-ring").waitFor({ state: "detached" });
  await page.locator(".cartridge-hover-target").waitFor();
  assert.ok((await page.locator(".handheld").boundingBox()).y < 200);
  await page.locator(".desk-status[data-live=true]").waitFor();
  // Clicking the desk beside the ring closes it.
  await openRing(page);
  await page.mouse.click(1200, 160);
  await page.locator(".save-ring").waitFor({ state: "detached" });
});

// One spot high on the game's picture, in the picture itself and as the ring drew it.
const spots = (page, slot) => page.evaluate((slot) => {
  const read = (source, [x, y]) => {
    const sheet = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
    sheet.drawImage(source, -Math.round(x), -Math.round(y));
    return [...sheet.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const cart = document.querySelector(`.ring-cart[data-slot="${slot}"]`), canvas = document.querySelector(".ring-view");
  const [box, area] = [cart, canvas].map((el) => el.getBoundingClientRect());
  const k = canvas.width / area.width;
  return [
    read(cart.querySelector("img"), [80, 20]),
    read(canvas, [(box.left + box.width / 2 - area.left) * k, (box.top + box.height * 0.155 - area.top) * k]),
  ];
}, slot);

test("the new cartridge shows the moment it would save as the screen does, each time the ring opens", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "RINGNOW" });
  // Twice as the console's screen shows it, and then in plain pixels.
  for (const plain of [false, false, true]) {
    if (plain) {
      await page.evaluate(() => {
        const button = [...document.querySelectorAll(".lcd-options button")].find((each) => each.textContent === "Sharp");
        button.click();
      });
      await page.waitForTimeout(100);
    }
    await openRing(page);
    const [picture, shown] = await spots(page, "new");
    assert.ok(Math.max(...picture) > 100, "the picture itself isn't dark there");
    assert.ok(Math.max(...shown) > 100, `the cartridge shows ${shown}`);
    assert.equal(picture.every((n, i) => Math.abs(n - shown[i]) < 16), plain, `${shown} for ${picture}`);
    await closeRing(page);
  }
});

test("a saved cartridge's picture is shown as the screen shows it too", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "RINGKEPT" });
  await saveMany(page, 1);
  await closeRing(page);
  for (const plain of [false, true]) {
    if (plain) await page.evaluate(() => [...document.querySelectorAll(".lcd-options button")].find((each) => each.textContent === "Sharp").click());
    await page.waitForTimeout(100);
    await openRing(page);
    await page.keyboard.press("ArrowRight");
    await title(page, "Slot 1");
    await ringAtRest(page);
    const [picture, shown] = await spots(page, 0);
    assert.ok(Math.max(...shown) > 100, `the cartridge shows ${shown}`);
    assert.equal(picture.every((n, i) => Math.abs(n - shown[i]) < 16), plain, `${shown} for ${picture}`);
    await closeRing(page);
  }
});

test("the ring turns by drag, flick, wheel, arrows and a click on another cartridge", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "RINGTURNS", program: PROGRAMS.flicker, banks: 4 });
  await saveMany(page, 4);
  // From new to old: New, 4, 3, 2, 1.
  await page.keyboard.press("ArrowRight");
  await title(page, "Slot 4");
  await page.keyboard.press("ArrowRight");
  await title(page, "Slot 3");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await title(page, "New save");
  await page.keyboard.press("ArrowLeft");
  await title(page, "Slot 1");
  await ringAtRest(page);
  await page.mouse.move(660, 330);
  await page.mouse.wheel(0, 120);
  await title(page, "New save");
  await ringAtRest(page);

  const side = await page.locator('.ring-cart[data-slot="3"]').boundingBox();
  await page.mouse.click(side.x + side.width * 0.8, side.y + side.height / 2);
  await title(page, "Slot 4");
  await ringAtRest(page);

  // A slow drag that is let go most of the way rolls into the next notch.
  await page.mouse.move(800, 330);
  await page.mouse.down();
  for (let x = 800; x >= 450; x -= 10) await page.mouse.move(x, 330);
  await page.waitForTimeout(120);
  await page.mouse.up();
  await title(page, "Slot 3");
  await ringAtRest(page);
  await page.mouse.move(800, 330);
  await page.mouse.down();
  await page.mouse.move(790, 330);
  await page.mouse.up();
  await ringAtRest(page);
  await title(page, "Slot 3");
  assert.equal(await page.locator(".save-ring").count(), 1, "a small drag is not a click");
});

test("nothing jumps when the ring is interrupted at any moment", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "RINGBREAK", program: PROGRAMS.flicker, banks: 8 });
  await saveMany(page, 3);
  await closeRing(page);
  await watch(page);
  const press = (selector) => page.evaluate((name) => document.querySelector(name).click(), selector);
  for (const wait of [60, 250, 480, 800]) {
    await press(".cartridge-hover-target");
    await page.waitForTimeout(wait);
    await press(".ring-close");
    await page.locator(".save-ring").waitFor({ state: "detached" });
    await waitForControls(page);
  }
  // Saved before the cartridge has even arrived.
  await press(".cartridge-hover-target");
  await page.waitForTimeout(300);
  await press(".save-state-save-button");
  await title(page, "Slot 4");
  await ringAtRest(page);
  // Cleared, and the ring turned while it falls.
  await press(".save-state-slot-actions button:last-child");
  await press(".save-state-slot-actions button:last-child");
  await title(page, "Slot 3");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(150);
  // Caught in the middle of a turn, then closed.
  await page.mouse.move(660, 330);
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.up();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(80);
  await press(".ring-close");
  await page.locator(".save-ring").waitFor({ state: "detached" });
  assert.ok(await page.evaluate(() => window.worstStretch < 1e-5), "depth follows the cartridge through every turn");
  const [snap, ...where] = await worstSnap(page);
  assert.ok(snap < 3, `snapped by ${snap.toFixed(1)}: ${JSON.stringify(where)}`);
  // The console only ever slides, so an uneven step in it is the clock's fault.
  const [judder] = await worstSnap(page, "console");
  assert.ok(judder < 0.8, `the console judders by ${judder.toFixed(2)}`);
  assert.equal(await page.locator(".device-rig[data-inspecting]").count(), 0);
  await page.locator(".cartridge-hover-target").waitFor();
});

test("the cartridge leaves from where the pointer raised it, stays down once it lands, and can be caught on its way", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "RINGHOVER", program: PROGRAMS.flicker, banks: 4 });
  const slot = await page.locator(".cartridge-hover-target").boundingBox();
  const middle = [slot.x + slot.width / 2, slot.y + 40];
  const rest = await page.locator(".game-cartridge").boundingBox();
  const close = (a, b, what) => assert.ok(Math.abs(a - b) < 6, `${what}: ${a} and ${b}`);
  const raise = async () => {
    await page.mouse.move(...middle, { steps: 3 });
    await page.waitForFunction((y) => document.querySelector(".game-cartridge").getBoundingClientRect().y < y - 20, rest.y);
    await page.waitForTimeout(400);
  };
  // Where the ring first draws it, before a frame has passed.
  await page.evaluate(() => {
    new window.MutationObserver((_, watcher) => {
      const cart = document.querySelector(".ring-cart");
      if (!cart) return;
      watcher.disconnect();
      window.firstDrawn = cart.getBoundingClientRect().y;
    }).observe(document.querySelector(".workspace"), { childList: true });
  });
  await raise();
  const raised = await page.locator(".game-cartridge").boundingBox();
  await page.mouse.down();
  await page.mouse.up();
  await ringAtRest(page);
  close(await page.evaluate(() => window.firstDrawn), raised.y, "it starts where it was");

  // The pointer is still over the slot, but it has not asked for anything.
  await page.keyboard.press("Escape");
  await page.locator(".save-ring").waitFor({ state: "detached" });
  await waitForControls(page);
  await page.waitForTimeout(400);
  close((await page.locator(".game-cartridge").boundingBox()).y, rest.y, "it stays seated");

  await raise();
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await page.locator(".save-ring[data-open=false]").waitFor();
  await page.locator(".ring-cart").dispatchEvent("pointerdown", { button: 0, isPrimary: true, clientX: middle[0], clientY: 5 });
  await page.locator(".save-ring[data-open=true]").waitFor();
  await ringAtRest(page);
  await closeRing(page);
  assert.equal(await page.locator(".is-paused, .device-rig[data-inspecting]").count(), 0);
  await waitForMotion(page);
});

test("opening the library or ejecting from the ring puts everything back", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "RINGLEAVE", program: PROGRAMS.flicker, banks: 16 });
  await openRing(page);
  await page.locator(".tray-handle").click();
  await page.locator(".save-ring").waitFor({ state: "detached" });
  await waitForControls(page);
  assert.equal(await page.locator(".control-deck.open").getAttribute("id"), "library-drawer");
  const tray = await page.locator("#library-drawer").boundingBox();
  assert.ok((await page.locator(".game-cartridge").boundingBox()).x > tray.x + tray.width);
  await page.keyboard.press("Escape");
  await waitForControls(page);
  await openRing(page);
  await page.locator(".eject-button").click({ delay: 1100 });
  await page.locator(".idle-open").waitFor();
  await page.locator(".save-ring").waitFor({ state: "detached" });
  assert.equal(await page.locator(".game-cartridge").count(), 0);
  assert.ok((await page.locator(".handheld").boundingBox()).y < 200);
});

test("a finger can flick the ring on a phone, and the panel fits either way round", async (t) => {
  const page = await openDesk(t, { viewport: { width: 390, height: 844 }, ...PHONE });
  await playCart(page, { title: "RINGPHONE", type: 0x1b, ram: 2, program: PROGRAMS.flicker, banks: 32 });
  await saveMany(page, 2);
  await flick(page, [280, 270, 250, 230, 210, 190, 170].map((x) => [x, 380]));
  await ringAtRest(page);
  assert.doesNotMatch(await page.locator(".ring-title h2").textContent(), /New save/);
  for (const [width, height] of [[390, 844], [320, 568], [844, 390], [740, 360], [667, 375], [768, 1024]]) {
    await page.setViewportSize({ width, height });
    await ringAtRest(page);
    // Whatever the panel says about a save, it stays the same height.
    const heights = await page.evaluate(() => {
      const panel = document.querySelector(".save-deck");
      const note = panel.querySelector(".ring-title p");
      const before = note.innerHTML;
      const tall = ["Slot 3 saved.", "GBC · DEC 27, 03:45 AM"].map((text) => {
        note.textContent = text;
        return panel.getBoundingClientRect().height;
      });
      note.innerHTML = before;
      return tall;
    });
    assert.equal(heights[0], heights[1], `the panel changes height at ${width} by ${height}: ${heights}`);
    const { panel, cart, controls } = await page.evaluate(() => {
      const box = (node) => node.getBoundingClientRect().toJSON();
      return {
        panel: box(document.querySelector(".save-deck")),
        cart: Math.max(...[...document.querySelectorAll(".ring-cart")].map((node) => box(node).bottom)),
        controls: [...document.querySelectorAll(".save-deck button")].map((button) => [button.textContent, box(button), button.scrollWidth - button.clientWidth]),
      };
    });
    const where = `${width} by ${height}`;
    assert.ok(panel.left >= 0 && panel.right <= width && panel.bottom <= height, `panel at ${where}`);
    assert.ok(cart <= panel.top + 1, `cartridges clear the panel at ${where}`);
    for (const [name, box] of controls) {
      const covers = controls.filter(([, other]) => box.left < other.left && box.right > other.left + 1 && box.top < other.bottom && box.bottom > other.top);
      assert.deepEqual(covers.map(([other]) => other), [], `${name} runs into its neighbour at ${where}`);
    }
    for (const [name, box, over] of controls) {
      assert.ok(box.left >= panel.left && box.right <= panel.right && box.bottom <= panel.bottom && box.top >= panel.top, `${name} at ${where}`);
      assert.ok(over <= 1, `${name} is cut off at ${where}`);
    }
  }
});
