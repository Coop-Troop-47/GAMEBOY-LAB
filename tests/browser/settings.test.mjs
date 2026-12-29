import assert from "node:assert/strict";
import test from "node:test";
import { UPDATE_MANIFEST_URL } from "../../app/version.js";
import { closeMenu, geometry, openDesk, openMenu, settledHeader, waitForControls } from "./helpers.mjs";

test("touch preferences survive reload and a small screen keeps both bezels in proportion", async (t) => {
  const page = await openDesk(t, { hasTouch: true });
  await page.getByLabel("Options", { exact: true }).tap();
  const hints = page.getByLabel("Show hints");
  assert.equal(await hints.getAttribute("aria-pressed"), "false");
  await hints.tap();
  const ink = () => page.locator(".wordmark").evaluate(mark => window.getComputedStyle(mark).color);
  const originalInk = await ink();
  await page.locator(".surface-picker button:last-child").tap();
  await page.reload();
  await page.locator('main[data-hints="true"][data-surface="wood"]').waitFor();
  assert.equal(await ink(), originalInk);
  await page.getByLabel("Options", { exact: true }).tap();
  await page.locator(".model-switch button:last-child").tap();
  await page.locator("#options-drawer .drawer-heading button").tap();
  assert.equal(await page.locator(".desk-message").count(), 0);
  for (const width of [320, 390, 768, 1320]) {
    await page.setViewportSize({ width, height: 820 });
    const [brand, tools] = await settledHeader(page);
    assert.ok(brand.x + brand.width < tools.x && tools.x + tools.width <= width);
    // Up to 740 pixels wide it is a phone, which keeps its own spacing.
    await geometry(page, "cgb", ...(width > 740 ? [0.564, 0.891] : [0.547, 0.888]));
  }
  await page.getByLabel("Options", { exact: true }).tap();
  await page.locator("#options-drawer").getByRole("button", { name: "Screen only", exact: true }).tap();
  await page.locator(".screen-only .handheld.cgb").waitFor();
  assert.equal(
    await page
      .locator(".screen-only .handheld.cgb .display-bezel")
      .evaluate((el) => window.getComputedStyle(el).backgroundImage),
    "none",
  );
  assert.equal(
    await page
      .locator(".screen-only .handheld.cgb .display-bezel")
      .evaluate((el) => window.getComputedStyle(el).backgroundColor),
    "rgba(0, 0, 0, 0)",
  );
});

test("dark, narrow drawers keep one toolbar, readable cards and reachable settings", async (t) => {
  const page = await openDesk(t, {
    viewport: { width: 320, height: 700 },
    colorScheme: "dark",
    hasTouch: true,
  });
  const drawer = page.locator(".control-deck.open");
  const fits = async () =>
    assert.equal(await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth), true);
  for (const name of ["Options", "Emulation"]) {
    await page.getByLabel(name, { exact: true }).tap();
    const tabs = drawer.locator(".drawer-tabs button");
    if (name === "Emulation") {
      assert.equal(await tabs.count(), 0);
      assert.deepEqual(await drawer.locator(".section-heading h2").allTextContents(), [
        "Starting games",
        "Display",
        "Audio",
        "Timing",
      ]);
      assert.equal(await drawer.locator(".section-heading .setting-icon").count(), 4);
      await fits();
    }
    for (const button of await tabs.all()) {
      await button.tap();
      assert.equal(await button.getAttribute("aria-pressed"), "true");
      assert.ok(
        await drawer
          .locator(name === "Options" ? ".deck-section:visible" : ".advanced-setting:visible")
          .count(),
      );
      if ((await button.textContent()) === "Screen & sound") {
        assert.equal(await drawer.locator(".range-control:visible").count(), 4);
        assert.equal(await drawer.locator(".sound-toggle:visible").count(), 1);
      }
      if ((await button.textContent()) === "System") {
        await drawer.locator(".app-data-section summary").tap();
        await drawer.locator(".app-data-section details[open]").waitFor();
      }
      await fits();
    }
    const ends = await drawer
      .locator(".deck-section:visible")
      .last()
      .evaluate((el) => window.getComputedStyle(el).borderBottomWidth);
    assert.equal(ends, "0px");
    await drawer.locator(".drawer-heading button").tap();
  }
  await page.locator(".tray-handle").tap();
  const search = drawer.getByLabel("Search game library");
  await search.fill("Tetris");
  await drawer.getByLabel("List view").tap();
  assert.equal(await search.inputValue(), "Tetris");
  await search.clear();
  await fits();
  const card = drawer.locator(".library-card").first();
  if (await card.count()) {
    const cartridge = await card.locator(".library-cartridge-graphic").boundingBox();
    const copy = await card.locator(".library-card-copy").boundingBox();
    assert.ok(cartridge.x + cartridge.width < copy.x);
  }
});

test("preference strips share the same clipped edge and growth animation", async (t) => {
  const page = await openDesk(t);
  const strips = await page.locator(".preference-toggle").evaluateAll((rows) =>
    rows.map((row) => {
      const strip = window.getComputedStyle(row, "::before");
      return {
        width: strip.width,
        radius: strip.borderTopLeftRadius,
        overflow: window.getComputedStyle(row).overflow,
        property: strip.transitionProperty,
        duration: strip.transitionDuration,
        easing: strip.transitionTimingFunction,
      };
    }),
  );
  assert.ok(strips.length >= 8);
  assert.equal(strips[0].radius, "0px");
  assert.equal(strips[0].overflow, "hidden");
  assert.equal(strips[0].property, "transform");
  assert.notEqual(strips[0].duration, "0s");
  for (const strip of strips) assert.deepEqual(strip, strips[0]);
});

test("scale reset keeps its place and diagnostics use the full desktop width", async (t) => {
  const page = await openDesk(t, { viewport: { width: 1180, height: 660 } });
  await page.getByLabel("Emulation", { exact: true }).click();
  const drawer = page.locator("#emulation-drawer");
  const readout = page.locator(".technical-readout");
  await drawer.getByRole("button", { name: /Show technical readout/ }).click();
  await page.locator(".technical-readout.visible").waitFor();
  const scale = drawer.getByLabel("Manual Game Boy scale");
  if (!(await scale.isVisible()))
    await drawer.getByRole("button", { name: /Integer display scaling/ }).click();
  const reset = drawer.locator(".scale-default");
  await scale.focus();
  await drawer.evaluate((el) => (el.scrollTop = 115));
  const position = () =>
    drawer.evaluate((el) => [
      el.scrollTop,
      el.scrollHeight,
      el.querySelector(".manual-scale-control").getBoundingClientRect().top,
    ]);
  const before = await position();
  await page.keyboard.press("ArrowRight");
  await drawer.locator(".scale-default[data-default=false]").waitFor();
  assert.deepEqual(await position(), before);
  await reset.click();
  assert.equal(await scale.inputValue(), "90");
  assert.deepEqual(await position(), before);
  await page.keyboard.press("Escape");
  for (const width of [1180, 1440, 1920]) {
    await page.setViewportSize({ width, height: 820 });
    assert.equal((await readout.boundingBox()).width, width);
    assert.deepEqual(
      await readout
        .locator("dt,dd")
        .evaluateAll((rows) =>
          rows.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent),
        ),
      [],
    );
  }
});

test("emulation presets are independent and survive reopening the standalone app", async (t) => {
  const page = await openDesk(t);
  const choices = [
    ["Audio buffering", "Low"],
    ["Host catch-up budget", "Cool"],
    ["Frame skipping", "Skip 1"],
  ];
  for (const firstVisit of [true, false]) {
    await page.getByRole("button", { name: "Emulation", exact: true }).click();
    for (const [label, name] of choices) {
      const group = page.locator(`.segmented[aria-label="${label}"]`);
      const button = group.getByRole("button", { name, exact: true });
      if (firstVisit) await button.click();
      assert.equal(await button.getAttribute("aria-pressed"), "true", label);
      assert.equal(await group.locator('[aria-pressed="true"]').count(), 1);
    }
    if (firstVisit) await page.reload();
  }
});

test("settings keep their colour and can interrupt a moving library tray", async (t) => {
  const page = await openDesk(t);
  const buttons = page.locator(".desk-button[aria-controls]");
  const appearance = () => buttons.evaluateAll(nodes => nodes.map(node => {
    const { backgroundColor, opacity, color } = window.getComputedStyle(node);
    return { backgroundColor, opacity, color };
  }));
  const idle = await appearance();
  assert.equal(idle.length, 2);
  await page.locator(".idle-open").click();
  const tray = page.locator("#library-drawer");
  await tray.evaluate(node => {
    for (const animation of node.getAnimations()) {
      if (animation.transitionProperty === "transform") animation.pause();
    }
  });
  assert.deepEqual(await appearance(), idle);
  for (const button of await buttons.all()) assert.ok(await button.isEnabled());
  await page.getByRole("button", { name: "Emulation", exact: true }).click();
  await page.locator("#emulation-drawer.open").waitFor();
  assert.equal(await tray.getAttribute("aria-hidden"), "true");
  await tray.evaluate(node => node.getAnimations().forEach(animation => animation.finish()));
  await page.locator("#emulation-drawer").getByLabel("Close emulation settings").click();
  await page.getByRole("button", { name: "Screen only", exact: true }).click();
  // The closed menu's button fades back over a few frames.
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".desk-button[aria-controls]")].every((node) => !node.getAnimations().length));
  assert.deepEqual(await appearance(), idle);
  await page.getByRole("button", { name: "Options", exact: true }).click();
  await page.locator("#options-drawer.open").waitFor();
});

test("a new theme sweeps across the desk and a quick second change wins", async (t) => {
  const page = await openDesk(t, { colorScheme: "light" });
  await page.getByLabel("Options", { exact: true }).click();
  await waitForControls(page);
  const themes = page.locator("#options-drawer [aria-label='Color theme'] button");
  await page.evaluate(() => {
    window.sweeps = [];
    const sample = () => {
      for (const animation of document.getAnimations()) {
        if (animation.animationName === "theme-sweep") window.sweeps.push(document.documentElement.dataset.theme);
      }
      window.requestAnimationFrame(sample);
    };
    sample();
  });
  await themes.nth(2).click();
  await page.locator("html[data-theme=dark]").waitFor({ state: "attached" });
  await page.waitForFunction(() => !("themeSweep" in document.documentElement.dataset));
  assert.ok((await page.evaluate(() => window.sweeps)).includes("dark"));
  await page.evaluate(() => {
    const buttons = document.querySelectorAll("#options-drawer [aria-label='Color theme'] button");
    buttons[1].click();
    window.setTimeout(() => buttons[2].click(), 20);
  });
  await page.waitForTimeout(100);
  await page.waitForFunction(() => !("themeSweep" in document.documentElement.dataset));
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  assert.equal(await page.locator("main.theme-dark").count(), 1);
});

test("the tray keeps its speed when let go and the D-pad springs back slower than it presses", async (t) => {
  const page = await openDesk(t);
  const handle = page.locator(".tray-handle");
  const box = await handle.boundingBox();
  await page.evaluate(() => {
    window.slide = [];
    const drawer = document.querySelector("#library-drawer");
    const sample = (time) => {
      window.slide.push({ time, right: drawer.getBoundingClientRect().right });
      window.requestAnimationFrame(sample);
    };
    window.requestAnimationFrame(sample);
    window.addEventListener("pointerup", () => { window.letGoAt = window.performance.now(); }, { capture: true, once: true });
  });
  await page.mouse.move(box.x + box.width - 15, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 200, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();
  await page.locator("#library-drawer.open:not([data-moving])").waitFor();
  const slide = await page.evaluate(() => window.slide.filter(({ time }) => time > window.letGoAt).map(({ right }) => right));
  const end = slide.at(-1);
  assert.ok(slide[0] > 150 && slide[0] < end, "it carries on from the hand");
  assert.ok(slide[1] > slide[0] && slide[2] > slide[1], "and doesn't stop first");
  assert.ok(Math.max(...slide) <= end + 1, "the rail has a hard stop");
  await handle.evaluate((el) => el.click());
  await page.locator("#library-drawer:not(.open, [data-moving])").waitFor({ state: "attached" });

  // How long the pad takes to reach each end, and how far past its rest it swings.
  const { down, up, past } = await page.evaluate(async () => {
    const lean = () => window.drawingIn().find("dpad")[0].item.pose?.[8] ?? 0;
    const until = async (done) => {
      const start = window.performance.now();
      let most = 0;
      for (let still = 0, last = null; !done(lean()) || still < 3;) {
        await new Promise(window.requestAnimationFrame);
        const now = lean();
        most = Math.min(most, now);
        still = now === last ? still + 1 : 0;
        last = now;
        if (window.performance.now() - start > 5000) throw new Error("the D-pad never settled");
      }
      return [window.performance.now() - start, most];
    };
    const key = (type) => document.dispatchEvent(new window.KeyboardEvent(type, { key: "ArrowRight", code: "ArrowRight", bubbles: true }));
    key("keydown");
    const [pressing] = await until((now) => now > 0);
    key("keyup");
    const [resting, swing] = await until((now) => Math.abs(now) < 1e-6);
    return { down: pressing, up: resting, past: swing };
  });
  assert.ok(up > down + 60, `${up} ms to come back and ${down} to go down`);
  assert.ok(past < 0, "it springs past its rest");
});

// What each menu page holds, by the names a screen reader announces.
const MENUS = {
  Options: {
    Console: [
      "DMG 1989", "GBC 1998", "Switch to GBC for Color-only games", "Console", "Screen only", "System", "Light", "Dark",
      "Grid", "Plain", "Tabletop", "Show hints",
    ],
    "Screen & sound": [
      "Sharp", "LCD", "Ghosting", "Ghosting strength", "Game Boy contrast adjustment", "GBC LCD color correction",
      "Game sound", "Audio volume", "Desk sounds", "Desk sound volume",
    ],
    Controls: ["up", "down", "left", "right", "a", "b", "start", "select"].map((key) => `Bind ${key}`).concat("RESET KEYBINDS"),
    System: ["Opening a drawer pauses gameplay", "DOWNLOAD ALL SAVES", "RESTORE BACKUP"],
  },
  Emulation: {
    "": [
      "Offer to resume games", "Show technical readout", "Integer display scaling", "Manual Game Boy scale", "Reset to 90%",
      "Minimal", "Balanced", "Deep", "Analog audio coupling", "Cool", "Aggressive", "Skip 1", "Skip 2", "Pause in background",
    ],
  },
};

test("every setting is on its own menu page, named, and on no other", async (t) => {
  const page = await openDesk(t);
  for (const [menu, pages] of Object.entries(MENUS)) {
    await openMenu(page, menu);
    const drawer = page.locator(`#${menu.toLowerCase()}-drawer`);
    const everyName = Object.values(pages).flat();
    for (const [tab, expected] of Object.entries(pages)) {
      if (tab) await drawer.locator(".drawer-tabs").getByRole("button", { name: tab, exact: true }).click();
      const controls = drawer.locator(".deck-section:visible").locator("button:visible, input[type=range]:visible, select:visible");
      const named = await controls.evaluateAll((nodes) => nodes.map((node) =>
        (node.ariaLabel || node.innerText).replace(/\s+/g, " ").trim()));
      assert.ok(named.every(Boolean), `${menu} ${tab}: every control has a name`);
      const has = (name) => named.some((label) => label === name || label.startsWith(`${name} `));
      assert.deepEqual(expected.filter((name) => !has(name)), [], `${menu} ${tab}: missing`);
      const strays = everyName.filter((name) => !expected.includes(name) && name.length > 7 && has(name));
      assert.deepEqual(strays, [], `${menu} ${tab}: belongs elsewhere`);
    }
    await closeMenu(page);
  }
});

test("a new key plays, swaps with the button that had it, survives a reload and can be reset", async (t) => {
  const page = await openDesk(t);
  const controls = async () => {
    await openMenu(page, "Options");
    await page.locator(".drawer-tabs").getByRole("button", { name: "Controls", exact: true }).click();
  };
  const presses = async (key, button) => {
    await page.keyboard.down(key);
    await page.locator(`.button-${button}.is-pressed`).waitFor();
    await page.keyboard.up(key);
    await page.locator(`.button-${button}.is-pressed`).waitFor({ state: "detached" });
  };
  await presses("x", "a");
  await presses("z", "b");
  await controls();
  await page.getByLabel("Bind a", { exact: true }).click();
  await page.keyboard.press("z");
  await closeMenu(page);
  await presses("z", "a");
  await presses("x", "b");
  await page.reload();
  await page.locator(".idle-open").waitFor();
  await presses("z", "a");
  await controls();
  await page.getByRole("button", { name: "RESET KEYBINDS" }).click();
  await closeMenu(page);
  await presses("x", "a");
});

test("only a build without built-in games asks the internet for updates, and it offers newer versions only", async (t) => {
  const page = await openDesk(t);
  // A new profile holds only the built-in games, once the library has loaded.
  await page.locator(".library-loading").waitFor({ state: "detached" });
  const label = await page.locator(".tray-handle").getAttribute("aria-label");
  const builtIn = Number(label.match(/(\d+) cartridges/)[1]);
  const asked = [];
  let version = "0.0.1";
  await page.route(/^https?:/, (route) => {
    asked.push(route.request().url());
    return route.fulfill({
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ version, downloadUrl: "https://example.test/gbc-lab.html", changes: ["Faster cartridges"] }),
    });
  });
  const visit = async () => {
    asked.length = 0;
    const answered = builtIn ? null : page.waitForResponse(UPDATE_MANIFEST_URL);
    await page.reload();
    await page.locator(".idle-open").waitFor();
    await answered;
    // The check runs 1.2 seconds after opening.
    await page.waitForTimeout(builtIn ? 2500 : 300);
    assert.deepEqual(asked, builtIn ? [] : [UPDATE_MANIFEST_URL]);
  };
  const news = page.getByText("Faster cartridges");
  await visit();
  assert.equal(await news.count(), 0);
  version = "999.0.0";
  await visit();
  if (builtIn) {
    assert.equal(await news.count(), 0);
    return;
  }
  await news.waitFor();
  await page.getByText(/999\.0\.0/).first().waitFor();
});

test("the line on a menu's edge rides all the way in and out with it", async (t) => {
  const page = await openDesk(t);
  const record = (selector) => page.evaluate((name) => {
    const menu = document.querySelector(name);
    window.edges = [];
    window.cancelAnimationFrame(window.edgeSampler);
    const sample = () => {
      const { left, right } = menu.getBoundingClientRect();
      const shadow = window.getComputedStyle(menu).boxShadow;
      window.edges.push({ left, right, line: Math.abs(parseFloat(shadow.replace(/^.*\)\s*/, "")) || 0) });
      window.edgeSampler = window.requestAnimationFrame(sample);
    };
    sample();
  }, selector);
  for (const [name, selector] of [["Options", "#options-drawer"], ["Emulation", "#emulation-drawer"]]) {
    await record(selector);
    await page.locator(".topbar").getByLabel(name, { exact: true }).click();
    await page.locator(`${selector}.open`).waitFor();
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForFunction((id) => document.querySelector(id).getBoundingClientRect().left >= window.innerWidth + 5, selector);
    const edges = await page.evaluate(() => window.edges);
    assert.ok(edges.some(({ left }) => left < 1000) && edges.every(({ line }) => line === 5), `${name} keeps its line`);
  }
  // The tray rests right at the edge of the page, so its line comes out with it.
  await record("#library-drawer");
  const handle = page.locator(".tray-handle");
  await handle.evaluate((el) => el.click());
  await page.locator("#library-drawer.open:not([data-moving])").waitFor();
  await handle.evaluate((el) => el.click());
  await page.locator("#library-drawer:not(.open, [data-moving])").waitFor({ state: "attached" });
  const edges = await page.evaluate(() => window.edges);
  assert.equal(edges.at(-1).line, 0);
  for (const { right, line } of edges) assert.ok(Math.abs(line - Math.min(5, right)) < 0.1, `${line} pixels of line at ${right}`);
});

test("a button's shadow appears with the button", async (t) => {
  const page = await openDesk(t);
  await page.getByLabel("Options", { exact: true }).click();
  await page.locator(".drawer-tabs").getByRole("button", { name: "Controls", exact: true }).click();
  const button = page.locator(".reset-bindings[data-revealed]");
  await button.waitFor();
  await page.locator("#options-drawer").evaluate((drawer) => Promise.allSettled(drawer.getAnimations().map((move) => move.finished)));
  // Stop its reveal two thirds of the way, when its left half is complete.
  await button.evaluate((el) => {
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
    const reveal = el.getAnimations().find((animation) => animation.animationName === "pixel-reveal");
    reveal.pause();
    const { delay, duration } = reveal.effect.getTiming();
    reveal.currentTime = delay + duration * 0.67;
    window.reveal = reveal;
  });
  const box = await button.boundingBox();
  const under = () => page.screenshot({ clip: { x: box.x + 20, y: box.y + box.height - 1, width: 60, height: 4 } });
  const early = await under();
  await page.evaluate(() => window.reveal.finish());
  assert.ok(early.equals(await under()), "the shadow is there before the reveal ends");
});
