import assert from "node:assert/strict";
import test from "node:test";
import {
  addCart, assertSwap, geometry, insertGame, openDesk, playing, playTetris, recordSwap, waitForControls,
} from "./helpers.mjs";

test("switching model drops the old console and lands the new one", async (t) => {
  const page = await openDesk(t);
  for (const model of ["cgb", "dmg"]) {
    assertSwap(await recordSwap(page, model));
    await geometry(page, model, model === "cgb" ? 0.564 : 0.542, model === "cgb" ? 0.891 : 0.851);
  }
  await page.getByLabel("Screen only", { exact: true }).click();
  await page.locator(".screen-only").waitFor();
  await page.waitForFunction(() => !document.querySelector(".console-transition-shell"));
  const still = await recordSwap(page, "cgb");
  assert.ok(still.every((frame) => !frame.copies && !frame.swapping));
});

test("on a sideways phone the old console drops clear of the new one", async (t) => {
  const page = await openDesk(t, { viewport: { width: 844, height: 390 }, hasTouch: true });
  for (const model of ["cgb", "dmg"]) {
    const old = (await recordSwap(page, model)).map((frame) => frame.old).filter((top) => top !== null);
    assert.ok(old.at(-1) > 390, `its top is still at ${old.at(-1)}`);
  }
});

test("a seated cartridge follows the new console", async (t) => {
  const page = await openDesk(t);
  await page.locator(".idle-open").click();
  await page.locator("#library-drawer.open").waitFor();
  const cart = page.locator('.tabletop-cartridge[aria-label="Play Tetris"]');
  if (!(await cart.count())) return t.skip("Local Tetris fixture unavailable");
  await cart.click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
  await waitForControls(page);
  const follow = assertSwap(await recordSwap(page, "cgb"));
  assert.ok(Math.max(...follow.map((frame) => frame.cart - frame.shell)) > 400, "cartridge waits above the slot");
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
});

test("the system reduced-motion preference does not switch animation off", async (t) => {
  const page = await openDesk(t, { reducedMotion: "reduce" });
  assertSwap(await recordSwap(page, "cgb"));
  await geometry(page, "cgb", 0.564, 0.891);
});

test("Escape closes Options after switching a paused game", async (t) => {
  const page = await openDesk(t);
  if (!(await playTetris(page))) return t.skip("Local Tetris fixture unavailable");
  await page.getByLabel("Options", { exact: true }).click();
  await page.locator(".lcd-output[data-paused=on]").waitFor();
  await page.locator(".model-switch button:last-child").click();
  await page.getByRole("alertdialog").locator("button").last().click();
  await page.locator(".handheld.cgb").waitFor();
  await page.locator(".device-rig[data-swapping]").waitFor({ state: "detached" });
  await waitForControls(page);
  await page.keyboard.press("Escape");
  await page.locator('#options-drawer[aria-hidden="true"]').waitFor({ state: "attached" });
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
});

for (const [name, viewport] of [
  ["portrait", { width: 390, height: 800 }],
  ["landscape", { width: 844, height: 390 }],
]) {
  test(`a ${name} phone closes Options before the consoles swap`, async (t) => {
    const page = await openDesk(t, { viewport, hasTouch: true });
    if (!(await playTetris(page))) return t.skip("Local Tetris fixture unavailable");
    await page.getByLabel("Options", { exact: true }).tap();
    await page.locator(".model-switch button:last-child").tap();
    await page.evaluate(() => {
      const sample = () => {
        if (!document.querySelector(".console-swap-shell")) return window.requestAnimationFrame(sample);
        window.drawerAtSwap = document.querySelector("#options-drawer").getBoundingClientRect().left;
      };
      sample();
    });
    await page.getByRole("alertdialog").locator("button").last().tap();
    await page.waitForFunction(() => window.drawerAtSwap !== undefined);
    assert.ok((await page.evaluate(() => window.drawerAtSwap)) > viewport.width - 20, "drawer is clear");
    await page.locator(".device-rig[data-swapping]").waitFor({ state: "detached" });
    await page.locator('.desk-status[data-live="true"]').waitFor({ state: "attached", timeout: 20000 });
  });
}

test("a GBC-only game brings out the GBC, and later games stay on it", async (t) => {
  const page = await openDesk(t);
  await (await addCart(page, { title: "COLORONLY", cgb: 0xc0 })).click();
  const landed = await page.waitForFunction(() => {
    window.sawSwap ||= Boolean(document.querySelector(".console-swap-shell"));
    window.sawHover ||= Boolean(document.querySelector("[data-swapping] .cartridge-flight"));
    return document.querySelector('.desk-status[data-live="true"]') && [window.sawSwap, window.sawHover];
  }, null, { timeout: 20000 });
  assert.deepEqual(await landed.jsonValue(), [true, true]);
  await page.locator(".device-rig .handheld.cgb").waitFor();
  await page.locator(".desk-status").filter({ hasText: "GBC" }).waitFor();
  assert.equal(await page.locator(".console-swap-shell, .cartridge-flight").count(), 0);
  await waitForControls(page);
  await page.locator(".cartridge-hover-target").click();
  await page.locator(".save-ring[data-open=true]").waitFor();
  await waitForControls(page);
  await page.locator(".eject-button").focus();
  await page.keyboard.down("Space");
  await page.locator(".idle-open").waitFor();
  await page.keyboard.up("Space");
  await (await addCart(page, { title: "EITHERONE", banks: 4 })).click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
  await page.locator(".device-rig .handheld.cgb").waitFor();
});

test("a GBC-only game runs on the DMG when automatic switching is off", async (t) => {
  const page = await openDesk(t);
  await page.getByLabel("Options", { exact: true }).click();
  const option = page.getByRole("button", { name: /Switch to GBC for Color-only games/ });
  assert.equal(await option.getAttribute("aria-pressed"), "true");
  await option.click();
  await page.reload();
  await page.getByLabel("Options", { exact: true }).click();
  assert.equal(await option.getAttribute("aria-pressed"), "false");
  await page.locator("#options-drawer .drawer-heading button").click();
  await waitForControls(page);
  await (await addCart(page, { title: "COLORONLY", cgb: 0xc0 })).click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
  await page.locator(".desk-status").filter({ hasText: "DMG" }).waitFor();
  await page.locator(".device-rig .handheld.dmg").waitFor();
});

test("each console remembers its own case colour, and clear ones show the boards", async (t) => {
  const page = await openDesk(t);
  const options = page.getByRole("button", { name: /^(open )?options$/i }).first();
  const pick = (name) => page.locator(".shell-picker").getByRole("button", { name, exact: true }).click();
  await options.click();
  await waitForControls(page);
  await pick("Radiant Red");
  await page.locator('.handheld.dmg[data-shell="red"]').waitFor();
  await page.locator(".device-rig[data-turning]").waitFor({ state: "detached" });
  assert.equal(await page.locator(".shell-insides").count(), 0);
  await page.locator(".shell-picker button:not(:disabled)").first().waitFor();
  await pick("High Tech Transparent");
  await page.locator(".shell-insides .pcb").first().waitFor();
  await page.locator(".device-rig[data-turning]").waitFor({ state: "detached" });
  await page.locator(".shell-picker button:not(:disabled)").first().waitFor();

  await page.locator(".model-switch button").nth(1).click();
  await page.locator('.handheld.cgb[data-shell="grape"]').waitFor();
  await waitForControls(page);
  await page.locator(".shell-picker button:not(:disabled)").first().waitFor();
  await pick("Atomic Purple");
  await page.locator('.handheld.cgb[data-shell="atomic"] .shell-insides').waitFor();

  await page.reload();
  await page.locator('.handheld.dmg[data-shell="transparent"]').waitFor();
});

test("changing colour turns the console over and holds the game", async (t) => {
  const page = await openDesk(t);
  if (!(await insertGame(page, "Donkey Kong"))) return t.skip("Local cartridge unavailable");
  await playing(page);
  await page.getByLabel("Options", { exact: true }).click();
  await waitForControls(page);
  // Step the turn's own clock, so a slow computer still sees every pose.
  const seen = await page.evaluate(() => new Promise((resolve) => {
    const frames = [];
    let turn = null;
    const lcd = document.querySelector(".screen-frame canvas");
    const sample = () => {
      const rig = document.querySelector(".device-rig");
      if (rig.dataset.turning) {
        turn ??= rig.querySelector(".handheld").getAnimations().find((animation) => !animation.effect.getKeyframes().length);
        turn.pause();
        const next = turn.currentTime + 20;
        if (next < turn.effect.getTiming().duration) turn.currentTime = next;
        else turn.finish();
        const { transform } = window.getComputedStyle(rig.querySelector(".shell-reverse"));
        frames.push({
          shell: rig.querySelector(".handheld").dataset.shell,
          back: new window.DOMMatrix(transform).m33 > 0,
          top: rig.querySelector(".handheld").getBoundingClientRect().top,
          picture: lcd.toDataURL(),
        });
      } else if (frames.length) return resolve(frames);
      window.requestAnimationFrame(sample);
    };
    document.querySelector('.shell-picker button[aria-label="GAMEBOY LAB"]').click();
    sample();
  }));
  const worn = seen.map((frame) => frame.shell).filter((shell, i, all) => shell !== all[i - 1]);
  assert.deepEqual(worn, ["grey", "lab"], "straight from the old case to the new one");
  assert.ok(seen.some((frame) => frame.back), "the back comes round");
  assert.ok(seen.every((frame) => frame.top >= 0), "it stays inside the window");
  // The first frames may still finish the picture that was being drawn.
  assert.equal(new Set(seen.slice(4).map((frame) => frame.picture)).size, 1, "the game holds still");
  assert.equal(await page.locator(".shell-reverse, .shell-body").count(), 0);
  assert.equal(await page.locator(".handheld .shell-paint").count(), 1);
});

test("on a phone the options close before the console turns", async (t) => {
  const page = await openDesk(t, { viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
  await page.getByRole("button", { name: /options/i }).first().click();
  await waitForControls(page);
  await page.evaluate(() => {
    const rig = document.querySelector(".device-rig");
    new window.MutationObserver((_, observer) => {
      if (!rig.dataset.turning) return;
      observer.disconnect();
      window.atTurn = {
        shell: rig.querySelector(".handheld").dataset.shell,
        drawer: document.querySelector("#options-drawer").getBoundingClientRect().left,
      };
    }).observe(rig, { attributes: true });
  });
  await page.locator(".shell-picker").getByRole("button", { name: "Radiant Red", exact: true }).click();
  await page.waitForFunction(() => window.atTurn);
  const { shell, drawer } = await page.evaluate(() => window.atTurn);
  assert.equal(shell, "grey");
  assert.ok(drawer > 373, "the drawer is clear");
  await page.locator('.device-rig:not([data-turning]) .handheld[data-shell="red"]').waitFor();
});

test("a clear faceplate comes off without a copy of the boards", async (t) => {
  const page = await openDesk(t);
  await page.evaluate(() => window.localStorage.setItem("gbc-lab-preferences",
    JSON.stringify({ themeVersion: 2, dmgShell: "transparent" })));
  await page.reload();
  await page.locator(".handheld .shell-insides").waitFor();
  await page.getByRole("button", { name: /screen.only/i }).first().click();
  const drawn = ".part-face .shell-insides:not(.shell-film)";
  await page.locator(drawn).waitFor({ state: "attached" });
  assert.equal(await page.locator(".part-back").getAttribute("data-shell"), "transparent");
  await page.waitForFunction((selector) => window.getComputedStyle(document.querySelector(selector)).opacity === "0", drawn);
  await page.locator(".part-face").waitFor({ state: "detached" });
  assert.equal(await page.locator(".handheld .shell-insides").count(), 0);
});

test("phone shell and model changes wait for the actual drawer and keep one owner", async (t) => {
  const page = await openDesk(t, { viewport: { width: 390, height: 800 }, hasTouch: true });
  await page.addStyleTag({ content: "#options-drawer:not(.open) { transition-duration: 850ms !important; }" });
  const rig = page.locator(".device-rig");
  for (const kind of ["shell", "model"]) {
    await page.getByLabel("Options", { exact: true }).tap();
    await page.waitForFunction(() => document.querySelector("#options-drawer").getBoundingClientRect().left <= 1);
    await page.evaluate((kind) => {
      const shell = document.querySelector('.shell-picker [aria-label="Radiant Red"]');
      const model = document.querySelector(".model-switch button:last-child");
      const drawer = document.querySelector("#options-drawer");
      const rig = document.querySelector(".device-rig");
      window.firstMove = null;
      const watch = () => {
        if (rig.matches("[data-turning], [data-swapping]")) {
          window.firstMove = { left: drawer.getBoundingClientRect().left, turning: rig.hasAttribute("data-turning") };
        } else window.requestAnimationFrame(watch);
      };
      watch();
      (kind === "shell" ? shell : model).click();
      document.querySelector('.topbar [aria-label="Screen only"]').click();
    }, kind);
    await page.waitForFunction(() => window.firstMove, null, { timeout: 4500 });
    const first = await page.evaluate(() => window.firstMove);
    assert.ok(first.left >= 389, `drawer still covers the ${kind} at ${first.left}`);
    assert.equal(first.turning, kind === "shell");
    await waitForControls(page);
    assert.equal(await page.locator(".screen-only, .console-swap-shell, .shell-reverse").count(), 0);
    assert.equal(await rig.locator(kind === "shell" ? '.handheld.dmg[data-shell="red"]' : ".handheld.cgb").count(), 1);
  }
});

test("the LAB shell's bubbles and glitter never stop", async (t) => {
  const page = await openDesk(t);
  await page.evaluate(() => {
    localStorage.setItem("gbc-lab-preferences", JSON.stringify({ dmgShell: "lab", cgbShell: "lab" }));
  });
  await page.reload();
  await page.locator(".handheld .shell-paint canvas").waitFor();
  // The longest any paint on show went without changing while `act` ran.
  const longestRest = async (act, places) => {
    await page.evaluate(() => {
      const rests = window.paintRests = { longest: 0, seen: new Set() };
      const canvases = new Map();
      const sample = (time) => {
        for (const canvas of document.querySelectorAll(".shell-paint canvas")) {
          // The folded speaker corner is a copy that follows its console.
          if (canvas.closest(".speaker-corner")) continue;
          if (!canvas.checkVisibility({ visibilityProperty: true })) {
            canvases.delete(canvas);
            continue;
          }
          const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
          const pixels = new Uint32Array(data.buffer);
          let picture = 0;
          for (let i = 0; i < pixels.length; i += 1) picture = Math.imul(picture ^ pixels[i], 16777619);
          const before = canvases.get(canvas);
          if (before?.picture !== picture) canvases.set(canvas, { picture, time });
          else rests.longest = Math.max(rests.longest, time - before.time);
          rests.seen.add([".console-swap-shell", ".part-face", ".device-rig"].find((place) => canvas.closest(place)));
        }
        window.paintSampler = window.requestAnimationFrame(sample);
      };
      window.paintSampler = window.requestAnimationFrame(sample);
    });
    await act();
    const { longest, seen } = await page.evaluate(() => {
      window.cancelAnimationFrame(window.paintSampler);
      return { longest: window.paintRests.longest, seen: [...window.paintRests.seen] };
    });
    for (const place of places) assert.ok(seen.includes(place), `paint on show in ${place}`);
    return longest;
  };
  const press = (name) => page.getByRole("button", { name, exact: true }).first().click();
  const scenes = {
    "with the pointer away": [() => page.waitForTimeout(700), [".device-rig"]],
    "as the arms take it apart": [async () => {
      await press("Screen only");
      await page.locator(".console-parts").first().waitFor({ state: "attached" });
      await page.waitForFunction(() => !document.querySelector(".console-parts"));
    }, [".part-face"]],
    "as the arms rebuild it": [async () => {
      await press("Show console");
      await page.locator(".console-parts").first().waitFor({ state: "attached" });
      await page.waitForFunction(() => !document.querySelector(".console-parts"));
    }, [".part-face"]],
    "as one console replaces another": [async () => {
      await page.getByLabel("Options", { exact: true }).click();
      await page.locator(".model-switch button:last-child").click();
      await page.locator(".device-rig .handheld.cgb").waitFor({ state: "attached" });
      await page.waitForFunction(() => !document.querySelector(".device-rig[data-swapping]"));
    }, [".console-swap-shell", ".device-rig"]],
    "after the change": [() => page.waitForTimeout(500), [".device-rig"]],
  };
  for (const [name, [act, places]] of Object.entries(scenes)) {
    const rest = await longestRest(act, places);
    assert.ok(rest < 250, `the paint rested for ${Math.round(rest)} ms ${name}`);
  }
});
