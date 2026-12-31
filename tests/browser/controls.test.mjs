import assert from "node:assert/strict";
import test from "node:test";
import { fingers, openDesk, PHONE, screenOnly, waitForControls, waitForPressed } from "./helpers.mjs";

test("default keyboard alternatives keep simultaneous sources independent", async (t) => {
  const page = await openDesk(t);
  for (const [key, name] of [["w", "Up"], ["s", "Down"], ["a", "Left"], ["d", "Right"], ["j", "B"], ["k", "A"]]) {
    await page.keyboard.down(key);
    await waitForPressed(page, name);
    await page.keyboard.up(key);
    await waitForPressed(page, "");
  }
  await page.keyboard.down("ShiftRight");
  await waitForPressed(page, "Select");
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.up("ShiftRight");
  await waitForPressed(page, "Select");
  await page.keyboard.up("ShiftLeft");
  await waitForPressed(page, "");
});

test("the D-pad follows a sliding thumb and lets go cleanly", async (t) => {
  const page = await openDesk(t, { ...PHONE, viewport: { width: 390, height: 844 } });
  // Wait for the phone's initial scale transition before measuring touch targets.
  await page.locator(".device-rig").evaluate((rig) =>
    Promise.allSettled(rig.getAnimations().map((animation) => animation.finished)));
  const touch = await fingers(page);
  for (const mode of ["console", "screen"]) {
    if (mode === "screen") await screenOnly(page);
    const pad = await page.locator(".dpad:visible").boundingBox();
    const at = (x, y) => [pad.x + pad.width * (0.5 + x / 2), pad.y + pad.height * (0.5 + y / 2)];
    await touch("touchStart", at(0.7, 0));
    await waitForPressed(page, "Right");
    for (const [x, y, names] of [
      [0.6, -0.6, "Right+Up"], [0, -0.7, "Up"], [-0.6, -0.6, "Left+Up"], [-0.7, 0, "Left"],
      [-0.6, 0.6, "Down+Left"], [0, 0.7, "Down"], [0, 0, ""], [1.8, 0.1, "Right"],
    ]) {
      await touch("touchMove", at(x, y));
      await waitForPressed(page, names);
    }
    const a = await page.locator(".control-button.button-a:visible").boundingBox();
    const buttonA = [a.x + a.width / 2, a.y + a.height / 2];
    await touch("touchStart", at(0.7, 0), buttonA);
    await waitForPressed(page, "A+Right");
    await touch("touchMove", at(0, 0.7), buttonA);
    await waitForPressed(page, "A+Down");
    await touch("touchEnd");
    await waitForPressed(page, "");
  }
  // Leaving screen-only mode removes these controls while a thumb is on them.
  const b = await page.locator(".touch-deck .dpad").boundingBox();
  await touch("touchStart", [b.x + b.width - 10, b.y + b.height / 2]);
  await waitForPressed(page, "Right");
  await page.getByLabel("Show console", { exact: true }).evaluate((button) => button.click());
  await page.locator(".touch-deck").waitFor({ state: "detached" });
  await waitForPressed(page, "");
  await touch("touchEnd");
});

test("phones get full-size controls either way up, in both views", async (t) => {
  const page = await openDesk(t, { ...PHONE, viewport: { width: 844, height: 390 } });
  // Everything holds still, with the loose controls landed the right way round.
  const settle = () => page.evaluate(async () => {
    const read = () => JSON.stringify([".device-rig", ".dpad", ".topbar"].map((name) =>
      document.querySelector(name)?.getBoundingClientRect()));
    const landed = (deck) => !deck || deck.matches(".beside") === window.innerWidth > window.innerHeight && !deck.getAnimations({ subtree: true }).length;
    for (let first = null; first !== read() || !landed(document.querySelector(".touch-deck"));) {
      first = read();
      await new Promise((resolve) => { window.setTimeout(resolve, 120); });
    }
  });
  const layout = () => page.evaluate(() => {
    const visible = (name) => [...document.querySelectorAll(name)].map((node) => node.getBoundingClientRect().toJSON())
      .filter((rect) => rect.width);
    return {
      screen: visible(".screen-frame")[0], pad: visible(".dpad")[0], buttons: visible(".action-buttons .control-button"),
      meta: visible(".meta-buttons .control-button > span"), plates: visible(".touch-plate"),
      tools: visible(".desk-tools .desk-button"), brand: visible(".brand-lockup")[0],
      width: window.innerWidth, height: window.innerHeight, scroll: document.scrollingElement.scrollWidth,
    };
  });
  for (const model of ["dmg", "cgb"]) {
    if (model === "cgb") {
      await page.getByLabel("Options", { exact: true }).tap();
      await page.locator(".model-switch button:last-child").tap();
      await page.locator(".device-rig .handheld.cgb").waitFor();
      await page.waitForFunction(() => !document.querySelector(".device-rig[data-swapping]"));
      await waitForControls(page);
    }
    for (const view of ["console", "screen"]) {
      if (view === "screen") await screenOnly(page);
      for (const [width, height] of [[844, 390], [667, 375], [390, 844], [375, 667], [320, 568]]) {
        await page.setViewportSize({ width, height });
        await settle();
        const at = `${model} ${view} ${width}x${height}`;
        const now = await layout();
        assert.ok(now.scroll <= width, `${at} fits`);
        assert.ok(now.tools.every((box) => box.width >= 40 && box.height >= 40 && box.right <= width), `${at} top bar`);
        assert.ok(now.brand.right <= now.tools[0].left, `${at} logo clears the buttons`);
        if (view === "console" && width < height) continue;
        // Forty pixels is the smallest arm, on a small phone.
        assert.ok(now.pad.width / 3 >= 39.5, `${at} pad ${now.pad.width}`);
        assert.ok(now.buttons.every((box) => box.width >= 44), `${at} buttons`);
        assert.ok(now.meta.every((box) => box.width >= 44 && box.height >= 38), `${at} start and select`);
        assert.ok([now.pad, ...now.buttons, ...now.plates].every((box) =>
          box.left >= 0 && box.right <= width && box.bottom <= height), `${at} on the page`);
        if (width > height) {
          assert.ok(now.pad.right < now.screen.left && now.buttons.every((box) => box.left > now.screen.right), `${at} sides`);
        } else {
          assert.ok(now.plates.every((box) => box.top > now.screen.bottom), `${at} below`);
        }
      }
      await page.setViewportSize({ width: 844, height: 390 });
      await settle();
    }
    await page.getByLabel("Show console", { exact: true }).tap();
    await page.locator(".touch-deck").waitFor({ state: "detached" });
    await waitForControls(page);
  }
});

test("loose controls fly in from their own sides when a phone is turned", async (t) => {
  const [width, height] = [390, 844];
  const page = await openDesk(t, { ...PHONE, viewport: { width, height } });
  await screenOnly(page);
  await page.evaluate(() => {
    window.flights = [];
    const sample = () => {
      const plates = [...document.querySelectorAll(".touch-deck.beside .touch-plate")].map((plate) => plate.getBoundingClientRect());
      if (plates.length) window.flights.push(plates.map(({ left, right }) => [left, right]));
      window.widest = Math.max(window.widest ?? 0, document.scrollingElement.scrollWidth);
      window.requestAnimationFrame(sample);
    };
    sample();
  });
  await page.setViewportSize({ width: height, height: width });
  await page.locator(".touch-deck.beside").waitFor();
  await page.waitForFunction(() => document.querySelector(".touch-deck.beside").getAnimations({ subtree: true }).length === 0);
  const { flights, widest } = await page.evaluate(() => ({ flights: window.flights, widest: window.widest }));
  assert.ok(widest <= height, "without widening the page");
  const [left, right] = flights[0];
  assert.ok(left[1] <= 0 && right[0] >= height, `they start off the page: ${flights[0]}`);
  const [settledLeft, settledRight] = flights.at(-1);
  assert.ok(settledLeft[0] >= 0 && settledRight[1] <= height, "and land on it");
});

test("a short desktop window keeps the upright console", async (t) => {
  const page = await openDesk(t, { viewport: { width: 844, height: 390 } });
  assert.equal(await page.locator(".handheld.wide").count(), 0);
  await page.getByLabel("Screen only", { exact: true }).click();
  await page.locator(".screen-only").waitFor();
  assert.equal(await page.locator(".touch-deck").count(), 0);
});

test("a gamepad moves the console's buttons and lets go when it disconnects or loses focus", async (t) => {
  const page = await openDesk(t);
  // Headless Chromium has no pads, so stand in for the browser's pad list.
  await page.evaluate(() => {
    const pad = {
      id: "Test Pad (STANDARD GAMEPAD Vendor: 0000 Product: 0000)", index: 0, connected: true,
      mapping: "standard", axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    };
    window.testPad = pad;
    window.navigator.getGamepads = () => [null, pad];
    window.dispatchEvent(new window.Event("gamepadconnected"));
  });
  const hold = (index, pressed) => page.evaluate(
    ([i, value]) => { window.testPad.buttons[i].pressed = value; }, [index, pressed]);
  const released = (selector) => page.locator(selector).waitFor({ state: "detached" });

  await hold(1, true);
  await page.locator(".button-a.is-pressed").waitFor();
  await hold(1, false);
  await released(".button-a.is-pressed");

  await page.evaluate(() => { window.testPad.axes = [0.8, -0.8, 0, 0]; });
  await page.locator(".dpad.press-up.press-right").waitFor();
  await page.evaluate(() => { window.testPad.axes = [0, 0, 0, 0]; });
  await released(".dpad:is(.press-up, .press-right)");

  await hold(0, true);
  await page.locator(".button-b.is-pressed").waitFor();
  await page.evaluate(() => {
    document.hasFocus = () => false;
    window.dispatchEvent(new window.Event("blur"));
  });
  await released(".button-b.is-pressed");
  await page.evaluate(() => { delete document.hasFocus; });
  await page.locator(".button-b.is-pressed").waitFor();

  await page.getByLabel("Options", { exact: true }).click();
  await page.getByRole("tab", { name: "Controls" }).or(page.getByRole("button", { name: "Controls", exact: true })).first().click();
  assert.match(await page.locator(".gamepad-status").innerText(), /Test Pad$/);
  await page.evaluate(() => {
    window.testPad.connected = false;
    window.dispatchEvent(new window.Event("gamepaddisconnected"));
  });
  await released(".button-b.is-pressed");
  assert.match(await page.locator(".gamepad-status").innerText(), /Press any button/);
});

test("on-screen controls work on tablets and can be turned off", async (t) => {
  const page = await openDesk(t, { ...PHONE, viewport: { width: 1024, height: 768 } });
  const gap = () => page.evaluate(() => {
    const screen = document.querySelector(".screen-frame").getBoundingClientRect();
    return {
      width: screen.width,
      clear: [...document.querySelectorAll(".touch-plate")].map((node) => node.getBoundingClientRect())
        .every((box) => box.right <= screen.left || box.left >= screen.right || box.top >= screen.bottom),
      inside: [...document.querySelectorAll(".touch-plate")].map((node) => node.getBoundingClientRect())
        .every((box) => box.left >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight),
    };
  });
  const rest = () => page.waitForFunction(() => !document.querySelector(".workspace").getAnimations({ subtree: true })
    .some((animation) => animation.effect.target.matches(".touch-plate, .screen-frame, .device-rig, .control-deck")));
  const flip = async (state) => {
    await page.getByLabel("Options", { exact: true }).tap();
    const setting = page.getByLabel("On-screen controls in screen-only mode");
    await setting.tap();
    assert.equal(await setting.getAttribute("aria-pressed"), String(state));
    await page.locator("#options-drawer .drawer-heading button").tap();
    await waitForControls(page);
    await rest();
  };
  await screenOnly(page);
  let shown;
  for (const [width, height] of [[768, 1024], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise((done) => window.requestAnimationFrame(() => window.requestAnimationFrame(done))));
    await rest();
    shown = await gap();
    assert.ok(shown.clear && shown.inside, `${width} x ${height}`);
  }
  await flip(false);
  assert.ok((await gap()).width > shown.width, "the screen takes the space back");
  assert.ok(await page.locator(".touch-plate").first().evaluate((node) => node.getBoundingClientRect().right <= 0), "and the controls are off the page");
  await page.reload();
  await page.locator(".screen-only .touch-deck[data-state=away]").waitFor({ state: "attached" });
  await flip(true);
  await page.locator('.touch-deck[data-state="ready"]').waitFor();
});

test("the on-screen controls setting stays off desktops", async (t) => {
  const page = await openDesk(t);
  await page.getByLabel("Options", { exact: true }).click();
  await page.getByLabel("Show hints").waitFor();
  assert.equal(await page.getByLabel("On-screen controls in screen-only mode").count(), 0);
});

test("a pointer tap cannot release a button held on the keyboard", async (t) => {
  const page = await openDesk(t);
  await page.locator(".device-rig").focus();
  await page.keyboard.down("x");
  await waitForPressed(page, "A");
  await page.locator(".button-a:visible").first().click();
  await page.waitForTimeout(125);
  assert.equal(await page.locator(".button-a.is-pressed:visible").count(), 1);
  await page.keyboard.up("x");
  await waitForPressed(page, "");
});
