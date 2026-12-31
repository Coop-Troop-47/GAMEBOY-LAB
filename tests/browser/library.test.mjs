import assert from "node:assert/strict";
import test from "node:test";
import { crc32 } from "../../app/lib/artwork.js";
import {
  PROGRAMS, addCart, geometry, makeCart, openDesk, playCart, playing, ringAtRest, savedRecords, waitForControls,
  waitForTable,
} from "./helpers.mjs";

test("tray follows the pointer, snaps back and returns input to the console", async (t) => {
  const page = await openDesk(t);
  await geometry(page, "dmg", 0.542, 0.851);
  const front = await page.evaluate(() => window.drawingIn().find("case-front")[0].item.part.art[0].markup);
  for (const word of ["PHONES", "Nintendo"]) assert.ok(front.includes(word), `${word} is printed on the case`);
  const handle = page.locator(".tray-handle");
  const tray = page.locator("#library-drawer");
  for (const [dx, open] of [
    [30, false],
    [210, true],
    [-180, false],
  ]) {
    const box = await handle.boundingBox();
    const x = box.x + box.width - 15;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 7 });
    const drawer = await tray.boundingBox();
    assert.ok(Math.abs(drawer.x - (dx > 0 ? dx - drawer.width : dx)) < 1);
    await page.mouse.up();
    await page.waitForFunction(
      (expected) =>
        document.querySelector(".tray-handle").ariaExpanded === String(expected) &&
        !document.querySelector("#library-drawer[data-moving]"),
      open,
    );
  }
  await page.getByLabel("Options", { exact: true }).click();
  await page.locator("#options-drawer.open").waitFor();
  const animatedTitles = await page
    .locator("#options-drawer :is(.drawer-heading, .section-heading)")
    .evaluateAll(
      (els) => els.filter((el) => window.getComputedStyle(el).animationName !== "none").length,
    );
  assert.equal(animatedTitles, 0);
  await page.locator(".model-switch[data-revealed]").waitFor();
  assert.equal(
    await page.locator(".model-switch").evaluate((el) => window.getComputedStyle(el).animationName),
    "pixel-reveal",
  );
  assert.ok(await handle.isVisible());
  await handle.click();
  await page.locator("#library-drawer.open").waitFor();
  assert.equal(await page.locator("#options-drawer").getAttribute("aria-hidden"), "true");
  await waitForControls(page);
  await page.keyboard.press("Escape");
  await page.keyboard.down("x");
  await page.locator(".button-a.is-pressed").waitFor();
  await page.keyboard.up("x");
  await page.locator(".button-a.is-pressed").waitFor({ state: "hidden" });
  await page.getByLabel("Screen only", { exact: true }).click();
  await page.locator(".screen-only").waitFor();
  await page.waitForFunction(() => !document.querySelector(".console-transition-shell"));
  assert.equal(await page.locator(".handheld-top").isVisible(), false);
});

test("a dropped cartridge seats once and a tap cannot replace it", async (t) => {
  const page = await openDesk(t);
  await page.locator(".idle-open").click();
  const cart = page.locator('.tabletop-cartridge[aria-label="Play Tetris"]');
  await page.waitForFunction(
    () =>
      document.querySelector("#library-drawer.open:not([data-moving])"),
  );
  if (!(await cart.count())) return t.skip("Local Tetris fixture unavailable");
  await page.locator("#library-drawer input").first().fill("Tetris");
  await cart.hover();
  await waitForTable(page);
  const start = await cart.boundingBox();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width + 20, start.y + 30, { steps: 6 });
  const ring = page.locator(".drop-ring");
  await ring.waitFor();
  const area = await ring.boundingBox();
  const shell = await page.locator(".handheld.dmg").boundingBox();
  assert.ok(area.x < shell.x && area.y < shell.y);
  assert.ok(area.width > shell.width && area.height > shell.height);
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 3, { steps: 7 });
  // Before insertion the flying copy must already match the raised
  // cartridge, including its width, without disappearing behind the header.
  // Look as the copy goes.
  await page.evaluate(() => {
    const matches = () => {
      const copy = document.querySelector(".cartridge-flight");
      const slot = document.querySelector(".cartridge-preflight .game-cartridge");
      if (!copy || !slot) return false;
      const flight = copy.getBoundingClientRect();
      const raised = slot.getBoundingClientRect();
      return (
        copy.parentElement.classList.contains("flight-layer") &&
        Number(window.getComputedStyle(copy.parentElement).zIndex) <
          Number(window.getComputedStyle(document.querySelector(".handheld")).zIndex) &&
        flight.top >= 0 &&
        flight.top < slot.closest(".console-wrap").getBoundingClientRect().top &&
        ["left", "top", "width", "height"].every((key) => Math.abs(flight[key] - raised[key]) < 1)
      );
    };
    // Its last pose is often never painted, as the raised one takes over in the same frame.
    const { remove } = window.Element.prototype;
    window.Element.prototype.remove = function leave() {
      if (this.matches(".cartridge-flight")) {
        // On a slow computer the console is still ducking to make room for it.
        document.querySelector(".device-rig").getAnimations().forEach((animation) => animation.finish());
        window.flightMatched = matches();
      }
      remove.call(this);
    };
  });
  await page.mouse.up();
  await page.locator(".cartridge-flight").waitFor();
  await page.waitForFunction(() => window.flightMatched !== undefined);
  assert.ok(await page.evaluate(() => window.flightMatched), "the copy lands exactly on the raised cartridge");
  await page.locator(".cartridge-inserting .game-cartridge").waitFor();
  const names = await page
    .locator(".device-rig")
    .evaluate((el) => el.getAnimations({ subtree: true }).map((animation) => animation.animationName));
  assert.ok(names.includes("cartridge-slide-in") && names.includes("cartridge-shell-knockback"));
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
  assert.equal(await page.locator(".cartridge-flight, [data-lifting]").count(), 0);
  assert.equal(await page.locator(".cartridge-prompt-hint").isVisible(), false);
  await page.locator(".tray-handle").click();
  await page.locator(".lcd-output[data-paused=on]").waitFor();
  assert.equal(await page.locator(".screen-inner [role=status]").textContent(), "Paused");
  assert.equal(await page.locator(".pause-overlay").count(), 0);
  const protectedCart = page.locator(".tabletop-cartridge").first();
  assert.equal(await page.locator(".tabletop-surface[data-loose]").count(), 0);
  assert.equal(await protectedCart.getAttribute("data-requires-hold"), "true");
  await protectedCart.click();
  assert.equal(await page.locator(".tray-handle").getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  await page.locator('.desk-status[data-live="true"]').waitFor();

  await page.locator(".cartridge-hover-target").click();
  await page.getByLabel("Save current game to slot 1").click();
  const preview = page.getByAltText("Slot 1 preview");
  await preview.waitFor();
  await page.locator(".ring-title").filter({ hasText: "Slot 1 saved." }).waitFor();
  assert.equal(await page.locator(".desk-message").count(), 0);
  await preview.evaluate((image) => image.decode());
  assert.deepEqual(
    await preview.evaluate((image) => [image.naturalWidth, image.naturalHeight]),
    [160, 144],
  );
  const savedAt = async () =>
    (await savedRecords(page, "meta")).find(([key]) => key.startsWith("gbc-lab-state:"))[1].savedAt;
  const before = await savedAt();
  await page.getByLabel(/Hold for 1 second to overwrite save state slot 1/).click();
  assert.equal(await savedAt(), before);
  await page.keyboard.press("Escape");
  await page.locator(".save-ring").waitFor({ state: "detached" });
  await page.getByLabel("Options", { exact: true }).click();
  await page.locator(".model-switch button:last-child").click();
  const dialog = page.getByRole("alertdialog");
  await dialog.waitFor();
  assert.equal(await dialog.locator("button:focus").textContent(), "CANCEL");
  await page.keyboard.press("Shift+Tab");
  assert.match(await dialog.locator("button:focus").textContent(), /SWITCH TO GBC/);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await page.locator(".handheld.dmg").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".cartridge-hover-target").click();
  await ringAtRest(page);
  assert.equal(await page.locator(".ring-cart").count(), 2);
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Load", exact: true }).waitFor();
  const eject = page.locator(".eject-button");
  await eject.click();
  await page.locator(".device-rig[data-inspecting] .game-cartridge").waitFor({ state: "attached" });
  await page.locator(".save-ring[data-open=true]").waitFor();
  await eject.focus();
  await page.keyboard.down("Space");
  await page.locator(".idle-open").waitFor();
  await page.keyboard.up("Space");
  assert.equal(await page.locator(".game-cartridge").count(), 0);
  assert.equal(await savedAt(), before);
  await page.locator(".idle-open").click();
  assert.equal(await cart.count(), 1);
});

test("the shelf stays where it is, with an empty spot, while a picked cartridge leaves", async (t) => {
  const page = await openDesk(t);
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer.open").waitFor();
  const cart = page.locator('.tabletop-cartridge[aria-label^="Play"]').last();
  if (await page.locator(".tabletop-cartridge").count() < 20) return t.skip("Local library unavailable");
  await cart.scrollIntoViewIfNeeded();
  await waitForControls(page);
  await page.evaluate(() => {
    window.shelf = [];
    const results = document.querySelector(".library-results");
    const sample = () => {
      const flying = document.querySelector(".cartridge-flight");
      const spot = document.querySelector("[data-held] .tabletop-cartridge-graphic");
      if (document.querySelector("#library-drawer").getBoundingClientRect().right > 1) {
        window.shelf.push({ top: results.scrollTop, flying: Boolean(flying), empty: Boolean(spot) });
      }
      window.requestAnimationFrame(sample);
    };
    sample();
  });
  await cart.click();
  await page.locator("#library-drawer:not(.open)").waitFor({ state: "attached" });
  await page.waitForFunction(() => document.querySelector(".library-results").scrollTop === 0);
  const frames = await page.evaluate(() => window.shelf);
  assert.ok(frames[0].top > 200, "the shelf is scrolled");
  assert.ok(frames.every((frame) => Math.abs(frame.top - frames[0].top) < 2), "the shelf does not jump");
  assert.ok(frames.some((frame) => frame.flying));
  assert.ok(frames.every((frame) => frame.empty || !frame.flying), "the picked cartridge is not left behind");
  await page.waitForFunction(() => !document.querySelector("[data-held]"));
});

// Records where each cartridge on the table is drawn, on every frame.
async function recordTable(page) {
  await page.evaluate(() => {
    window.table = new Map();
    const sample = (time) => {
      for (const card of document.querySelectorAll(".tabletop-cartridge")) {
        const body = card.querySelector(".cart-body");
        const { a, b, e, f } = new window.DOMMatrix(window.getComputedStyle(body).transform);
        if (!window.table.has(card)) window.table.set(card, []);
        window.table.get(card).push({
          time, x: e, y: f, turn: Math.atan2(b, a) * 180 / Math.PI, scale: Math.hypot(a, b),
          show: Number(window.getComputedStyle(body).opacity), mask: window.getComputedStyle(body).maskImage,
          raised: card.hasAttribute("data-raised"),
        });
      }
      window.requestAnimationFrame(sample);
    };
    window.requestAnimationFrame(sample);
  });
  return (index) => page.evaluate((at) => window.table.get(document.querySelectorAll(".tabletop-cartridge")[at]), index);
}

test("tabletop cartridges rise once in a staggered wave without pixel masks", async (t) => {
  const page = await openDesk(t);
  await page.locator(".tray-handle").click();
  await page.locator("#library-drawer[aria-busy=false]").waitFor();
  const games = page.locator(".tabletop-cartridge");
  if ((await games.count()) < 10) return t.skip("Needs a scrollable local library");
  await waitForTable(page);
  const frames = await recordTable(page);
  const filters = page.locator(".tabletop-filter-tabs");
  // Changing the list puts new cartridges on the table.
  await filters.getByRole("button", { name: "GB", exact: true }).click();
  await filters.getByRole("button", { name: "GBC", exact: true }).click();
  await page.locator(".tabletop-cartridge[data-revealed]").nth(3).waitFor();
  await waitForTable(page);
  const starts = [];
  for (const index of [0, 1, 3]) {
    const seen = await frames(index);
    const [first] = seen;
    assert.ok(first.y > 40 && first.show === 0 && Math.abs(first.turn) > 0, "it starts low, tilted and out of sight");
    assert.ok(seen.every(({ mask }) => mask === "none"));
    const end = seen.at(-1);
    assert.ok(Math.abs(end.y) < 0.5 && end.show === 1 && Math.abs(end.scale - 1) < 0.002);
    starts.push(seen.find(({ show }) => show > 0).time);
  }
  assert.ok(starts[0] < starts[1] && starts[0] < starts[2], "nearer cartridges set off first");
  await games.last().scrollIntoViewIfNeeded();
  await page.waitForFunction(() =>
    document.querySelector(".tabletop-cartridge:last-child")?.hasAttribute("data-revealed"),
  );
  await waitForTable(page);
  const seen = (await frames(0)).length;
  await games.first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  assert.ok((await frames(0)).slice(seen).every(({ show, scale }) => show === 1 && scale > 0.99), "it doesn't arrive twice");
});

test("a cartridge pointed at while it is still arriving carries on from where it is", async (t) => {
  const { page, carts, middle } = await openShelf(t);
  if ((await carts.count()) < 9) return t.skip("Needs a full shelf");
  const { x, y } = await middle(4);
  await page.mouse.move(x, y);
  await waitForTable(page);
  const frames = await recordTable(page);
  await page.getByLabel("List view").click();
  await page.locator(".library-card").first().waitFor();
  await page.mouse.move(700, 790);
  await page.getByLabel("Grid view").click();
  await page.waitForFunction(() => Number(document.querySelectorAll(".cart-body")[4]?.style.opacity || 0) > 0.05);
  await page.mouse.move(x, y);
  await page.locator(".tabletop-cartridge[data-raised]").waitFor();
  await page.mouse.move(700, 790);
  await waitForTable(page);
  const seen = await frames(4);
  assert.ok(seen.some(({ raised, show }) => raised && show < 1), "it is caught on the way in");
  for (let i = 1; i < seen.length; i += 1) {
    // Its fastest is under 1.4 pixels a millisecond. A snap covers the trip in one frame.
    const limit = 3 + 1.4 * Math.min(50, seen[i].time - seen[i - 1].time);
    assert.ok(Math.abs(seen[i].y - seen[i - 1].y) < limit, `frame ${i} moves ${seen[i].y - seen[i - 1].y} pixels`);
    assert.ok(seen[i].show >= seen[i - 1].show, "it never disappears again");
  }
  const end = seen.at(-1);
  assert.ok(Math.abs(end.y) < 0.5 && Math.abs(end.scale - 1) < 0.002, "it settles in its place");
});

test("cartridges glide to their new spots when the list changes", async (t) => {
  const { page, carts } = await openShelf(t);
  if ((await carts.count()) < 20) return t.skip("Needs a full shelf");
  await page.evaluate(() => {
    window.paths = new Map();
    const table = document.querySelector(".library-results");
    const sample = (time) => {
      const { top, bottom } = table.getBoundingClientRect();
      for (const card of document.querySelectorAll(".tabletop-cartridge")) {
        const body = card.querySelector(".cart-body");
        const box = body.getBoundingClientRect();
        if (!window.paths.has(card)) window.paths.set(card, []);
        window.paths.get(card).push({
          time, x: box.x + box.width / 2, y: box.y + box.height / 2,
          seen: box.bottom > top && box.top < bottom && Number(window.getComputedStyle(body).opacity) > 0.5,
        });
      }
      window.requestAnimationFrame(sample);
    };
    window.requestAnimationFrame(sample);
  });
  const search = page.getByLabel("Search game library");
  await search.fill("mario");
  // Changed again before they have settled.
  await page.waitForTimeout(120);
  await search.fill("mario l");
  await page.waitForTimeout(120);
  await search.fill("");
  await waitForTable(page);
  await page.getByLabel("Sort game library").selectOption("size");
  await waitForTable(page);
  const paths = await page.evaluate(() => [...window.paths.values()]);
  let furthest = 0;
  for (const path of paths) {
    const seen = path.filter((place) => place.seen);
    for (let i = 2; i < path.length; i += 1) {
      if (!path[i].seen || !path[i - 1].seen) continue;
      // Places are read before or after the page moves them, so a step can belong to the frame before.
      const passed = Math.min(50, Math.max(path[i].time - path[i - 1].time, path[i - 1].time - path[i - 2].time));
      const step = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
      // Right across the table is under 5 pixels a millisecond at its fastest.
      assert.ok(step < 12 + 5 * passed, `a cartridge jumps ${step} pixels in one frame`);
    }
    if (seen.length) furthest = Math.max(furthest, Math.hypot(seen.at(-1).x - seen[0].x, seen.at(-1).y - seen[0].y));
  }
  assert.ok(furthest > 150, "some of them have moved");
  // Every one ends in its own spot.
  const off = await carts.evaluateAll((cards) => cards.filter((card) => card.dataset.revealed).map((card) => {
    const { e, f } = new window.DOMMatrix(window.getComputedStyle(card.querySelector(".cart-body")).transform);
    return Math.hypot(e, f);
  }));
  assert.ok(Math.max(...off) < 0.5);
});

test("a game can be removed during a search, and the rest close up", async (t) => {
  const page = await openDesk(t);
  await addCart(page, { title: "PLUM A" });
  await addCart(page, { title: "PLUM B", banks: 4 });
  await addCart(page, { title: "PLUM C", banks: 8 });
  const search = page.getByLabel("Search game library");
  const rows = page.locator(".library-card");
  const remove = async () => {
    const button = rows.first().locator(".library-card-actions button").last();
    await button.click({ delay: 1100 });
    await rows.first().getByRole("button", { name: "CONFIRM REMOVE" }).click();
    await page.locator(".removal").waitFor({ state: "attached" });
  };
  await search.fill("plum");
  await page.getByLabel("Sort game library").selectOption("alphabetic");
  await page.getByLabel("List view").click();
  await rows.nth(2).waitFor();
  // The search changes while the hand has the cartridge.
  await remove();
  await search.fill("plum c");
  await search.fill("plum");
  await page.waitForFunction(() => document.querySelectorAll(".library-card").length === 2);
  await page.locator(".removal").waitFor({ state: "detached" });
  assert.deepEqual(await rows.locator(".overflow-title").evaluateAll((titles) => titles.map((node) => node.title)), ["Plum B", "Plum C"]);
  assert.ok((await rows.first().boundingBox()).height > 60);

  // The table comes back while the next one is still being removed, and its neighbour takes the spot.
  await remove();
  const frames = await recordTable(page);
  await page.getByLabel("Grid view").click();
  await page.waitForFunction(() => document.querySelectorAll(".tabletop-cartridge").length === 1);
  await waitForTable(page);
  assert.equal(await page.locator(".removal").count(), 0);
  const seen = (await frames(0)).filter(({ show }) => show > 0);
  assert.ok(seen.some(({ x }) => x > 60), "it starts from its old spot");
  assert.ok(Math.abs(seen.at(-1).x) < 0.5 && Math.abs(seen.at(-1).y) < 0.5, "and ends in the new one");
});

test("the tray can be caught on its way out and pushed back", async (t) => {
  const page = await openDesk(t);
  const handle = page.locator(".tray-handle");
  const place = () => page.locator("#library-drawer").evaluate((el) => el.getBoundingClientRect().right);
  // The hand waits where the tab will pass.
  const box = await handle.boundingBox();
  const y = box.y + box.height / 2;
  await handle.evaluate((el) => el.click());
  await page.waitForFunction(() => document.querySelector("#library-drawer").getBoundingClientRect().right > 60);
  const caught = await handle.evaluate((el, at) => {
    // Pressed and read in one frame, so the tray can't move in between.
    const tab = el.getBoundingClientRect();
    const before = document.querySelector("#library-drawer").getBoundingClientRect().right;
    const send = (type, x) => el.dispatchEvent(new window.PointerEvent(type, {
      bubbles: true, clientX: x, clientY: at, pointerId: 1, isPrimary: true, button: 0, buttons: 1,
    }));
    el.setPointerCapture = () => {};
    send("pointerdown", tab.right - 15);
    // The first few pixels only tell a pull from a press.
    send("pointermove", tab.right - 21);
    send("pointermove", tab.right - 41);
    return { before, after: document.querySelector("#library-drawer").getBoundingClientRect().right };
  }, y);
  assert.ok(Math.abs(caught.after - (caught.before - 20)) < 2, `it jumps from ${caught.before} to ${caught.after}`);
  await page.waitForTimeout(200);
  assert.ok(Math.abs((await place()) - caught.after) < 1, "it stays in the hand");
});

test("search keeps matching cartridges steady and only new list rows pixel in", async (t) => {
  const page = await openDesk(t);
  const open = () => page.locator(".tray-handle").click();
  await open();
  await page.locator("#library-drawer[aria-busy=false]").waitFor();
  if (!(await page.getByLabel("Play Tetris", { exact: true }).count()))
    return t.skip("Local test game unavailable");
  const search = page.locator(".tabletop-search input");
  const tetris = page.getByLabel("Play Tetris", { exact: true });
  await search.fill("Tetr");
  await page.locator(".tabletop-cartridge[data-revealed=rise]").first().waitFor();
  const frames = await recordTable(page);
  await tetris.evaluate((el) => {
    window.tetris = el;
    window.tilt = el.style.getPropertyValue("--cart-tilt");
  });
  await search.pressSequentially("is");
  await waitForTable(page);
  assert.ok(await tetris.evaluate((el) => el === window.tetris && el.style.getPropertyValue("--cart-tilt") === window.tilt));
  const rise = await frames(0);
  assert.ok(rise.every(({ show }, i) => !i || show >= rise[i - 1].show), "it doesn't start again");
  await search.fill("xyzzy");
  const empty = page.locator(".library-no-results");
  await empty.waitFor();
  assert.equal(await empty.evaluate((el) => window.getComputedStyle(el).borderStyle), "none");
  await page.locator(".tabletop-filter-tabs").getByRole("button", { name: "GB", exact: true }).click();
  await empty.getByRole("button", { name: "Search all games" }).click();
  assert.equal(await search.inputValue(), "xyzzy");
  await empty.getByRole("button", { name: "Clear search" }).click();
  assert.equal(await search.inputValue(), "");
  assert.ok(await search.evaluate((el) => el === document.activeElement));
  await page.locator(".tabletop-cartridge[data-revealed=rise]").first().waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#library-drawer:not(.open)").waitFor({ state: "attached" });
  await open();
  await page.locator(".tabletop-cartridge[data-revealed=rise]").first().waitFor();
  await page.getByLabel("List view").click();
  await page.locator(".library-card[data-revealed=pixel]").first().waitFor();
  await search.fill("xyzzy");
  await empty.waitFor();
  // A valid mask position alone missed a flash when the first few cells
  // were transparent. Compare the centre of the rendered card directly.
  await page.evaluate(() => {
    const capture = (event) => {
      if (event.animationName !== "pixel-reveal" || !event.target.matches("[data-library-id]")) return;
      const animation = event.target
        .getAnimations()
        .find((a) => a.animationName === event.animationName);
      animation.pause();
      animation.currentTime = 0;
      window.cardReveal = animation;
      document.removeEventListener("animationstart", capture);
    };
    document.addEventListener("animationstart", capture);
  });
  await search.fill("Tetris");
  await page.waitForFunction(() => Boolean(window.cardReveal));
  // The patterned shelf is attached to the sliding drawer. Wait for it
  // to stop moving before comparing the same viewport pixels.
  await page.locator("#library-drawer:not([data-moving])").waitFor();
  const box = await page.locator("[data-library-id]").first().boundingBox();
  const capture = () =>
    page.screenshot({
      clip: { x: box.x + box.width / 2 - 22, y: box.y + box.height / 2 - 22, width: 44, height: 44 },
    });
  const blank = await capture();
  for (const progress of [0.04, 0.07, 0.09]) {
    await page.evaluate((p) => {
      window.cardReveal.currentTime = p * window.cardReveal.effect.getTiming().duration;
    }, progress);
    assert.ok(blank.equals(await capture()), "card centre flashed before the sweep reached it");
  }
  await page.evaluate(() => window.cardReveal.finish());
  assert.ok(!blank.equals(await capture()), "finished cover is visible");
  await search.fill("Tetri");
  const first = page.locator(".library-card").first();
  assert.equal(
    await first.evaluate(
      (el) => el.getAnimations().filter((a) => a.animationName === "pixel-reveal").length,
    ),
    0,
  );
  await search.clear();
  await page.locator(".library-card[data-revealed=pixel]").nth(1).waitFor();
});

async function openShelf(t, options) {
  const page = await openDesk(t, options);
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer[aria-busy=false]").waitFor();
  const carts = page.locator(".tabletop-cartridge");
  await page.locator(".tabletop-cartridge[data-revealed], .library-empty").first().waitFor();
  await waitForTable(page);
  const middle = async (index) => {
    const box = await carts.nth(index).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  return { page, carts, middle };
}

test("a raised cartridge moves its neighbours, swings in the hand and returns to its spot", async (t) => {
  const { page, carts, middle } = await openShelf(t);
  if ((await carts.count()) < 9) return t.skip("Needs a full shelf");
  const shoved = page.locator("[data-shoved]");
  const start = await middle(4);
  await page.mouse.move(start.x, start.y);
  await page.waitForFunction(() => document.querySelectorAll("[data-shoved]").length >= 4);
  await waitForTable(page);
  const [left, right] = await carts.evaluateAll((nodes) => [nodes[3], nodes[5]].map((node) =>
    new window.DOMMatrix(window.getComputedStyle(node.querySelector(".cart-body")).transform).e),
  );
  assert.ok(left < 0 && right > 0, "neighbours move away from the raised cartridge");
  assert.ok((await shoved.count()) <= 8, "distant cartridges stay still");

  await page.mouse.down();
  await page.mouse.move(start.x + 260, start.y, { steps: 8 });
  const held = page.locator(".cartridge-held svg");
  await held.waitFor();
  assert.equal(await shoved.count(), 0);
  await page.waitForFunction(() => {
    const { a, b } = new window.DOMMatrix(document.querySelector(".cartridge-held svg").style.transform);
    return Math.abs(Math.atan2(b, a)) > 0.08;
  });
  // Escape puts it back without closing the library or starting the game.
  await page.keyboard.press("Escape");
  await held.waitFor({ state: "detached" });
  assert.equal(await page.locator("[data-held], .drop-ring").count(), 0);
  await page.mouse.up();
  assert.equal(await page.locator(".tray-handle").getAttribute("aria-expanded"), "true");
  assert.equal(await page.locator(".game-cartridge").count(), 0);
  await page.mouse.move(700, 790);
  await shoved.first().waitFor({ state: "detached" });
});

test("touch can scroll the shelf, hold a cartridge and drop it in the console", async (t) => {
  const { page, carts, middle } = await openShelf(t, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  if ((await carts.count()) < 9) return t.skip("Needs a scrollable shelf");
  const client = await page.context().newCDPSession(page);
  const touch = (type, x, y) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const drag = async (from, to) => {
    for (let i = 1; i <= 10; i += 1)
      await touch("touchMove", from.x + ((to.x - from.x) * i) / 10, from.y + ((to.y - from.y) * i) / 10);
  };
  const shelf = page.locator(".library-results");
  const first = await middle(2);
  await touch("touchStart", first.x, first.y);
  await drag(first, { x: first.x + 3, y: first.y - 200 });
  await touch("touchEnd");
  await page.waitForFunction(() => document.querySelector(".library-results").scrollTop > 60);
  assert.equal(await page.locator(".cartridge-held").count(), 0);
  // Let the flick run out before resetting the shelf.
  await shelf.evaluate(
    (el) =>
      new Promise((resolve) => {
        let previous = -1;
        const timer = window.setInterval(() => {
          if (el.scrollTop === previous) {
            window.clearInterval(timer);
            el.scrollTo(0, 0);
            resolve();
          }
          previous = el.scrollTop;
        }, 120);
      }),
  );

  const second = await middle(1);
  await page.evaluate(() => {
    window.trayAt = [];
    const sample = (time) => {
      window.trayAt.push({ time, x: document.querySelector("#library-drawer").getBoundingClientRect().x });
      if (window.trayAt.length < 120) window.requestAnimationFrame(sample);
    };
    window.requestAnimationFrame(sample);
  });
  await touch("touchStart", second.x, second.y);
  await page.locator(".cartridge-held").waitFor();
  // Over the console's buttons is a miss, so it goes back to the shelf.
  await drag(second, { x: 180, y: 520 });
  await page.waitForTimeout(500);
  const slide = await page.evaluate(() => window.trayAt);
  assert.ok(slide.at(-1).x < -380, "the tray clears the console");
  assert.ok(slide.some(({ x }) => x < -40 && x > -350), "it slides out of the way instead of vanishing");
  assert.equal(await shelf.evaluate((el) => el.scrollTop), 0, "the held cartridge does not scroll the shelf");
  assert.equal(await page.locator(".drop-ring[data-over]").count(), 0);
  await touch("touchEnd");
  await page.locator(".cartridge-held").waitFor({ state: "detached" });
  assert.equal(await page.locator(".game-cartridge").count(), 0);
  await page.locator("#library-drawer.open").waitFor();
  await waitForTable(page);

  await touch("touchStart", second.x, second.y);
  await page.locator(".cartridge-held").waitFor();
  await page.waitForTimeout(400);
  const ring = await page.locator(".drop-ring").boundingBox();
  await drag(second, { x: ring.x + ring.width / 2, y: ring.y + ring.height / 2 });
  await page.locator(".drop-ring[data-over]").waitFor();
  await touch("touchEnd");
  await page.locator(".seat-lines i").first().waitFor({ state: "attached" });
  await page.locator('.desk-status[data-live="true"]').waitFor({ state: "attached", timeout: 20000 });
  await page.locator(".seat-lines").waitFor({ state: "detached" });
  assert.equal(await page.locator(".cartridge-held, .cartridge-flight, [data-held]").count(), 0);
});

test("a slow cartridge read owns the import until shelving, even if the label decoder stalls", async (t) => {
  const page = await openDesk(t);
  const add = page.getByLabel("Choose a Game Boy ROM");
  await page.evaluate(() => {
    const read = window.File.prototype.arrayBuffer;
    window.reads = [];
    window.File.prototype.arrayBuffer = async function () {
      window.reads.push(this.name);
      if (this.name === "FIRST.gbc") await new Promise((resolve) => { window.releaseFile = resolve; });
      return read.call(this);
    };
    // This optional animation must never keep the modal over the whole app.
    const decode = window.Image.prototype.decode;
    window.Image.prototype.decode = function () {
      if (!this.src.startsWith("data:image/svg+xml")) return decode.call(this);
      window.decodingLabel = true;
      return new Promise(() => {});
    };
  });
  await add.setInputFiles(makeCart({ title: "FIRST" }));
  await page.waitForFunction(() => window.releaseFile);
  await add.setInputFiles(makeCart({ title: "SECOND" }));
  assert.deepEqual(await page.evaluate(() => window.reads), ["FIRST.gbc"]);
  await page.evaluate(() => window.releaseFile());
  await page.waitForFunction(() => window.decodingLabel);
  await page.locator(".catalogue-scrim").waitFor({ state: "detached", timeout: 10000 });
  await page.getByLabel(/^Play First$/i).click();
  await playing(page);
  // A new import can start and release the pause again.
  await add.setInputFiles(makeCart({ title: "SECOND" }));
  await page.locator("#library-drawer.open").waitFor();
  await page.locator(".catalogue-scrim").waitFor({ state: "detached" });
  await page.getByLabel(/to load Second\./i).waitFor();
  await page.keyboard.press("Escape");
  await page.locator('.desk-status[data-live="true"]').waitFor();
});

test("adding a game builds it, paints its label and drops it on its place in the tray", async (t) => {
  const page = await openDesk(t);
  await page.evaluate(() => {
    window.signs = [];
    new window.MutationObserver(() => {
      const word = document.querySelector(".catalogue-sign canvas")?.dataset.word;
      if (word && word !== window.signs.at(-1)) window.signs.push(word);
    }).observe(document.body, { subtree: true, childList: true, attributeFilter: ["data-word"] });
  });
  const add = (cart) => page.getByLabel("Choose a Game Boy ROM").setInputFiles(cart);
  const phase = (name) => page.locator(`.catalogue-${name}`).waitFor({ timeout: 15000 });
  // How many different colours the label's plates show, and whether the frame is on.
  const label = () => page.evaluate(() => {
    const canvas = document.querySelector(".label-plates");
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    return {
      colours: new Set(Array.from({ length: 196 }, (_, i) => {
        const at = ((Math.floor(i / 14) * 64 + 32) * canvas.width + (i % 14) * 64 + 32) * 4;
        return data.slice(at, at + 4).join();
      })).size,
      framed: window.getComputedStyle(document.querySelector(".label-press")).visibility === "visible",
    };
  });
  const cart = makeCart({ title: "PAINTME", type: 0x1b, ram: 2 });
  await add(cart);
  await phase("outline");
  await page.waitForFunction(() => {
    const canvas = document.querySelector(".catalogue-view");
    const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
    copy.getContext("2d").drawImage(canvas, 0, 0);
    return copy.getContext("2d").getImageData(0, 0, copy.width, copy.height).data.some(Boolean);
  });
  assert.equal(await page.locator(".inspection-tilt[data-open]").count(), 1);
  assert.deepEqual(await label(), { colours: 1, framed: false });
  // Step through the scene and measure from each arm's rubber stop to what it holds.
  const { found: slips, strayed, hurry } = await page.evaluate(async () => {
    const scene = document.querySelector(".catalogue-scrim");
    const moves = document.getAnimations().filter(({ effect }) => scene.contains(effect.target) && effect.getTiming().iterations === 1);
    const times = moves.map((move) => move.currentTime);
    moves.forEach((move) => move.pause());
    const centre = (selector) => {
      const box = scene.querySelector(selector).getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2, box };
    };
    const at = (time, measure) => {
      moves.forEach((move) => { move.currentTime = time; });
      return measure();
    };
    // Which edge of a part a hand is on, and how far the hand is from it.
    const side = (arm, part, edge) => Math.abs(centre(`.arm-${arm} .arm-stop`).x - centre(part).box[edge]);
    const rim = (arm, part) => {
      const [hand, held] = [centre(`.arm-${arm} .arm-stop`), centre(part)];
      return Math.hypot(hand.x - held.x, hand.y - held.y) - held.box.width / 2;
    };
    const found = [
      at(900, () => side("left", ".inspection-tilt", "left")),
      at(1350, () => side("right", ".inspection-tilt", "right")),
      at(1900, () => rim("right", ".loose-screw")),
      at(2100, () => rim("right", ".loose-screw")),
      at(2100, () => side("left", ".cart-lid", "left")),
    ];
    // All the way in, the screw stays over its hole in the back.
    const strayed = [];
    for (const time of [1800, 1980, 2160]) {
      at(time, () => {});
      await window.twoFrames();
      const { find, land, viewOf } = window.drawingIn(scene);
      const [[screw], [back]] = [find("screw"), find("shell-back")];
      const [x, y] = screw.item.part.at;
      const [head, hole] = [land(viewOf(screw), [0, 0, 0]), land(viewOf(back), [x, y, 0])];
      strayed.push(Math.hypot(head[0] - hole[0], head[1] - hole[1]));
    }
    // The furthest the right hand goes in 10 ms while it changes from one grip to the next.
    const hurry = [[940, 1150], [2160, 2400]].map(([from, to]) => {
      const stops = Array.from({ length: (to - from) / 10 }, (_, i) => at(from + i * 10, () => centre(".arm-right .arm-stop")));
      return Math.max(...stops.slice(1).map((stop, i) => Math.hypot(stop.x - stops[i].x, stop.y - stops[i].y)));
    });
    moves.forEach((move, i) => {
      move.currentTime = times[i];
      move.play();
    });
    return { found, strayed, hurry };
  });
  assert.ok(slips.every((slip) => Math.abs(slip) < 16), `the arms are off what they hold by ${slips}`);
  assert.ok(Math.max(...strayed) < 3, `the screw is off its hole by ${strayed}`);
  assert.ok(Math.max(...hurry) < 80, `a hand jumps by ${hurry}`);
  await phase("painting");
  assert.equal(await page.locator(".catalogue-scrim .robot-arm").count(), 0);
  assert.equal(await page.locator(".inspection-tilt:is([data-open], [data-unscrewed])").count(), 0);
  assert.equal((await label()).framed, true);
  // The plates cover exactly the area that the artwork fills.
  const strays = await page.evaluate(() => {
    const plates = document.querySelector(".label-plates").getBoundingClientRect();
    const face = document.querySelector(".catalogue-scrim .inspection-front").getBoundingClientRect();
    const k = face.width / 570;
    const artwork = { left: face.left + 102 * k, top: face.top + 192 * k, width: 368 * k, height: 368 * k };
    return ["left", "top", "width", "height"].map((side) => Math.abs(plates[side] - artwork[side]));
  });
  assert.ok(Math.max(...strays) < 1.5, `the plates are off the label by ${strays}`);
  // No cover can be found in a test, so it also says that LAB is making the label.
  await page.getByRole("dialog", { name: "LAB is generating a label" }).waitFor();
  await phase("shelving");
  assert.ok((await label()).colours > 3, "the label is painted");
  await page.locator(".label-press").waitFor({ state: "hidden" });
  await page.locator("#library-drawer.open [data-arriving]").waitFor();
  await page.locator(".catalogue-scrim").waitFor({ state: "detached" });
  assert.equal(await page.locator("[data-arriving]").count(), 0);
  assert.deepEqual(await page.evaluate(() => window.signs), ["BUILDING", "FINDING ART", "NO ART FOUND", "GENERATING", "ADDED!"]);
  const entry = page.getByLabel(/^Play Paintme$/i);
  await entry.waitFor();
  await page.waitForTimeout(700);
  assert.equal(await page.locator("[data-shoved]").count(), 0);

  // The same file again, with a search that would hide its twin.
  await page.locator("#library-drawer input").first().fill("zzzz");
  await add(cart);
  await phase("duplicate");
  await phase("twin");
  await page.locator(".catalogue-scrim").waitFor({ state: "detached" });
  assert.equal(await entry.count(), 1);
  assert.equal(await page.locator("#library-drawer input").first().inputValue(), "");
  // The hint's time starts once the scene is out of its way, and it animates out.
  const hint = page.locator(".desk-message");
  await hint.filter({ hasText: "Already in your library" }).waitFor();
  await page.waitForTimeout(4500);
  assert.equal(await hint.getAttribute("data-leaving"), null);
  await page.waitForFunction(() => document.querySelector(".desk-message[data-leaving]"));
  await hint.waitFor({ state: "detached" });
  assert.equal(await page.locator(".catalogue-sign").count(), 0);

  // Not a game at all.
  await add({ name: "junk.gb", mimeType: "application/octet-stream", buffer: globalThis.Buffer.alloc(100) });
  await phase("error");
  await page.locator(".catalogue-reason").getByText("This file is too small to be a Game Boy cartridge.").waitFor();
  await page.locator(".catalogue-scrim").waitFor({ state: "detached" });
  assert.equal(await page.locator("[data-library-id]").filter({ hasText: /junk/i }).count(), 0);
});

test("a new game's cover is looked for in several places", async (t) => {
  const page = await openDesk(t);
  const picture = globalThis.Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const carts = [
    { ...makeCart({ title: "COVERONE", banks: 4 }), name: "backup 7.gb" },
    { ...makeCart({ title: "COVERTWO", banks: 8 }), name: "Cover Two - The Long Title.gb" },
    { ...makeCart({ title: "COVERTHREE", banks: 16 }), name: "Cover Three.gb" },
  ];
  const list = `game (\n\tname "Proper Name (USA)"\n\trom ( name "x.gb" crc ${crc32(carts[0].buffer)} )\n)\n`
    + `game (\n\tname "Proper Name (Europe)"\n\trom ( name "x.gb" crc 00000001 )\n)\n`;
  const headers = { "access-control-allow-origin": "*" };
  const found = {
    // GitHub turns the first one away, and its cover is filed under the other region.
    "cdn.jsdelivr.net/gh/libretro/libretro-database@master/metadat/no-intro/Nintendo - Game Boy.dat": list,
    "cdn.jsdelivr.net/gh/libretro-thumbnails/Nintendo_-_Game_Boy@master/Named_Boxarts/Proper Name (Europe).png": "Shared Cover.png",
    "cdn.jsdelivr.net/gh/libretro-thumbnails/Nintendo_-_Game_Boy@master/Named_Boxarts/Shared Cover.png": picture,
    "upload.wikimedia.org/two.png": picture,
    "raw.githubusercontent.com/gbdev/database/master/entries/cover-three/game.json": JSON.stringify({
      title: "Cover Three", screenshots: ["1.gif", "cover.png"],
    }),
    "raw.githubusercontent.com/gbdev/database/master/entries/cover-three/cover.png": picture,
  };
  await page.route(/^https?:/, (route) => {
    const url = new URL(route.request().url());
    const body = found[decodeURIComponent(url.host + url.pathname)];
    if (body) return route.fulfill({ body, headers });
    if (url.host === "en.wikipedia.org") {
      return route.fulfill({ headers, json: { query: { pages: [
        { index: 1, title: "Cover Two II", thumbnail: { source: "https://upload.wikimedia.org/wrong.png" } },
        {
          index: 2, title: "Cover Two (video game)", redirects: [{ title: "Cover Two: The Long Title" }],
          thumbnail: { source: "https://upload.wikimedia.org/two.png" },
        },
      ] } } });
    }
    const busy = url.pathname.startsWith("/libretro");
    return route.fulfill({ status: busy && url.host === "raw.githubusercontent.com" ? 429 : 404, headers, body: "" });
  });
  for (const cart of carts) {
    await page.getByLabel("Choose a Game Boy ROM").setInputFiles(cart);
    await page.locator(".catalogue-scrim").waitFor();
    await page.locator(".catalogue-scrim").waitFor({ state: "detached" });
  }
  const sources = await page.evaluate(() => new Promise((resolve) => {
    const open = window.indexedDB.open("gbc-lab-library");
    open.onsuccess = () => {
      const roms = open.result.transaction("roms").objectStore("roms").getAll();
      roms.onsuccess = () => {
        open.result.close();
        resolve(Object.fromEntries(roms.result.map((rom) => [rom.fileName, [rom.artworkSource, rom.artwork.slice(0, 15)]])));
      };
    };
  }));
  assert.deepEqual(sources, {
    "backup 7.gb": ["libretro", "data:image/png;"],
    "Cover Two - The Long Title.gb": ["wikipedia", "data:image/png;"],
    "Cover Three.gb": ["homebrew hub", "data:image/png;"],
  });
});

test("an unsupported cartridge is named and leaves the desk alone", async (t) => {
  const page = await openDesk(t);
  const add = page.getByLabel("Choose a Game Boy ROM");
  await add.setInputFiles(makeCart({ title: "TILTGAME", type: 0x22, cgb: 0xc0 }));
  const dialog = page.getByRole("alertdialog");
  await dialog.filter({ hasText: "MBC7" }).waitFor();
  assert.equal(await dialog.locator("button:focus").textContent(), "GOT IT");
  await page.keyboard.press("Tab");
  assert.equal(await dialog.locator("button:focus").count(), 1);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await page.locator(".handheld.dmg").waitFor();
  assert.equal(await page.locator(".game-cartridge").count(), 0);
});

test("a new game is added once, then found, sorted, listed and removed", async (t) => {
  const page = await openDesk(t);
  await addCart(page, { title: "ZEBRA" });
  await waitForTable(page);
  await recordTable(page);
  await addCart(page, { title: "AARDVARK", cgb: 0x80, banks: 8 });
  await waitForTable(page);
  // Its neighbours make room and close up again. They move off from rest, so none jumps.
  const moves = await page.evaluate(() => [...window.table.values()].map((seen) => seen.map(({ x, time }) => ({ x, time }))));
  assert.ok(moves.some((seen) => Math.max(...seen.map(({ x }) => Math.abs(x))) > 5), "the neighbours make room");
  for (const seen of moves) {
    for (let i = 1; i < seen.length; i += 1) {
      const step = Math.abs(seen[i].x - seen[i - 1].x);
      assert.ok(step < 2 + 0.3 * Math.min(50, seen[i].time - seen[i - 1].time), `a neighbour jumps ${step} pixels in one frame`);
    }
  }
  const search = page.getByLabel("Search game library");
  await search.fill("");
  const names = () => page.locator("[data-library-id] .overflow-title").evaluateAll((titles) => titles.map((node) => node.title));
  const filter = async (name) => {
    await page.getByRole("group", { name: "Filter game library" }).getByRole("button", { name, exact: true }).click();
    return names();
  };
  const everything = await names();
  assert.deepEqual([(await filter("GB")).includes("Zebra"), (await names()).includes("AardVARK")], [true, false]);
  assert.deepEqual([(await filter("GBC")).includes("Aardvark"), (await names()).includes("Zebra")], [true, false]);
  assert.deepEqual(await filter("All"), everything);
  const order = async (by) => {
    await page.getByLabel("Sort game library").selectOption(by);
    const list = await names();
    return list.indexOf("Aardvark") < list.indexOf("Zebra");
  };
  assert.ok(await order("alphabetic"));
  await order("size");
  await page.getByLabel("List view").click();
  const sizes = await page.locator(".library-card dl > div:first-child dd").allTextContents();
  const bytes = sizes.map((size) => parseFloat(size.replace(/,/g, "")) * (/MB|MiB/i.test(size) ? 1024 : 1));
  assert.equal(new Set([
    JSON.stringify(bytes), JSON.stringify(bytes.toSorted((a, b) => a - b)), JSON.stringify(bytes.toSorted((a, b) => b - a)),
  ]).size, 2, "sizes run in order");

  await search.fill("AARDVARK");
  const card = page.locator(".library-card");
  assert.equal(await card.count(), 1);
  assert.equal(await card.locator(".library-system-tag").textContent(), "GBC");
  assert.match(await card.getByRole("img").getAttribute("aria-label"), /^0 of 3 save-state slots used$/);

  // The same file again changes nothing.
  await page.getByLabel("Choose a Game Boy ROM").setInputFiles(makeCart({ title: "AARDVARK", cgb: 0x80, banks: 8 }));
  await page.getByRole("dialog").filter({ hasText: "Already in library" }).waitFor();
  await page.locator("#library-drawer.open").waitFor();
  assert.equal(await card.count(), 1);

  // The hint about it leaves first, clear of the button that confirms.
  const hint = page.locator(".desk-message:not([data-leaving])");
  await hint.waitFor();
  const remove = card.getByRole("button", { name: /Hold for 1 second to remove/ });
  await remove.click();
  assert.equal(await card.getByText("CONFIRM REMOVE").count(), 0);
  await remove.click({ delay: 1100 });
  await card.getByRole("button", { name: "CONFIRM REMOVE" }).waitFor();
  assert.equal(await hint.count(), 0);
  await card.getByRole("button", { name: "CONFIRM REMOVE" }).click();
  await page.locator(".removal .arm-right").waitFor({ state: "attached" });
  await card.waitFor({ state: "detached" });
  assert.equal(await page.locator(".removal").count(), 0);
  await page.reload();
  await page.locator(".tray-handle").click();
  await page.locator("#library-drawer[aria-busy=false] [data-library-id]").first().waitFor();
  await search.fill("ZEBRA");
  await card.waitFor();
  await search.fill("AARDVARK");
  await page.locator(".library-no-results").waitFor();
});

test("a file dropped on the desk joins the library, and other files are turned away", async (t) => {
  const page = await openDesk(t);
  const drop = async ({ name, buffer }) => {
    const data = await page.evaluateHandle(([file, bytes]) => {
      const transfer = new window.DataTransfer();
      transfer.items.add(new window.File([new Uint8Array(bytes)], file));
      return transfer;
    }, [name, [...buffer]]);
    await page.locator("main").dispatchEvent("drop", { dataTransfer: data });
  };
  await drop({ name: "holiday.txt", buffer: [1, 2, 3] });
  await page.locator(".desk-message").filter({ hasText: "not a .gb or .gbc cartridge" }).waitFor();
  await drop(makeCart({ title: "DROPPED" }));
  await page.locator("#library-drawer.open").waitFor();
  await page.getByLabel("Play Dropped", { exact: true }).waitFor();
  assert.equal(await page.locator(".game-cartridge").count(), 0, "it is not started");
});

test("with a game in the console, only a full hold swaps it", async (t) => {
  const page = await openDesk(t);
  await addCart(page, { title: "SECOND", banks: 4 });
  await page.keyboard.press("Escape");
  await waitForControls(page);
  await playCart(page, { title: "FIRST" });
  await page.locator(".tray-handle").click();
  await waitForControls(page);
  await page.getByLabel("Search game library").fill("SECOND");
  const second = page.locator(".tabletop-cartridge");
  await second.hover();
  await page.mouse.down();
  await page.locator(".tabletop-cartridge[data-holding=true]").waitFor();
  await page.mouse.up();
  await page.locator(".tabletop-cartridge[data-holding=false][data-told]").waitFor();
  assert.equal(await second.locator(".hold-gauge b").textContent(), "HOLD TO LOAD");
  await page.waitForTimeout(1200);
  assert.match(await page.locator(".cartridge-hover-target").getAttribute("aria-label"), /FIRST$/);
  await second.evaluate((cartridge) => {
    let start;
    new window.MutationObserver(() => {
      if (cartridge.dataset.holding === "true") start = window.performance.now();
      else window.heldFor = window.performance.now() - start;
    }).observe(cartridge, { attributeFilter: ["data-holding"] });
  });
  await page.mouse.down();
  await page.locator('.cartridge-hover-target[aria-label$="SECOND"]').waitFor();
  assert.ok(await page.evaluate(() => window.heldFor) > 900, "the hold lasts about a second");
  await page.mouse.up();
  await playing(page);
});

test("a label made in an older design is drawn again when the app opens", async (t) => {
  const page = await openDesk(t);
  await addCart(page, { title: "OLDLABEL" });
  // Reads the stored label, after replacing it if given another.
  const label = (replacement) => page.evaluate((artwork) => new Promise((resolve) => {
    const open = window.indexedDB.open("gbc-lab-library");
    open.onsuccess = () => {
      const transaction = open.result.transaction("roms", "readwrite");
      const roms = transaction.objectStore("roms");
      const all = roms.getAll();
      let stored = "";
      all.onsuccess = () => {
        const record = all.result.find(({ title }) => title === "Oldlabel");
        stored = artwork ?? record.artwork;
        if (artwork) roms.put({ ...record, artwork });
      };
      transaction.oncomplete = () => {
        open.result.close();
        resolve(stored);
      };
    };
  }), replacement);
  const current = await label();
  const old = "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E";
  assert.equal(await label(old), old);
  await page.reload();
  await page.locator(".idle-open").click();
  await page.locator(`.tabletop-cartridge image[href="${current}"]`).waitFor({ state: "attached" });
  assert.equal(await label(), current);
});

test("two different games that sample alike are both added", async (t) => {
  const page = await openDesk(t);
  // The first IDs read every 257th byte, and nothing there differs.
  await addCart(page, { title: "FIRSTDEMO" });
  await addCart(page, { title: "SECONDDEMO", program: PROGRAMS.flicker });
  await page.locator("#library-drawer input").first().fill("DEMO");
  await page.waitForFunction(() => document.querySelectorAll(".tabletop-cartridge").length === 2);
});
