import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import {
  addCart, assertSwap, geometry, insertGame, openDesk, playCart, playing, playTetris, recordSwap, waitForControls,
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
  const lamp = await page.evaluate(() => {
    const { colour, lit } = window.drawingIn(document.querySelector(".device-rig")).parts.find(({ item }) => item.part.lit).item;
    return colour.every((n, i) => Math.abs(n - lit[i]) < 0.02);
  });
  assert.ok(lamp, "the new console's power light is on");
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
  const insides = () => page.evaluate(() => window.drawingIn(document.querySelector(".device-rig")).parts
    .filter(({ item }) => item.part.layer === "inside" && !item.hidden).map(({ group }) => group));
  assert.deepEqual(await insides(), []);
  await page.locator(".shell-picker button:not(:disabled)").first().waitFor();
  await pick("High Tech Transparent");
  await page.locator('.device-rig:not([data-turning]) .handheld.dmg[data-shell="transparent"]').waitFor();
  assert.ok((await insides()).includes("main-board"), "the boards show through the clear DMG");
  await page.locator(".shell-picker button:not(:disabled)").first().waitFor();

  await page.locator(".model-switch button").nth(1).click();
  await page.locator('.handheld.cgb[data-shell="grape"]').waitFor();
  await waitForControls(page);
  await page.locator(".shell-picker button:not(:disabled)").first().waitFor();
  await pick("Atomic Purple");
  await page.locator('.device-rig:not([data-turning]) .handheld.cgb[data-shell="atomic"]').waitFor();
  assert.ok((await insides()).includes("main-board"), "and through the clear Color");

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
        const { find, land, viewOf } = window.drawingIn(rig), view = viewOf(find("case-front")[0]);
        frames.push({
          shell: rig.querySelector(".handheld").dataset.shell,
          back: land(view, [200, 300, 0])[2] < land(view, [200, 300, -50])[2],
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
  assert.equal(await page.locator(".handheld .solid-console").count(), 1);
  assert.equal(await page.locator(".handheld .shell-paint").count(), 1);
});

test("a see-through console keeps its boards and batteries inside while it turns", async (t) => {
  const page = await openDesk(t);
  await page.getByLabel("Options", { exact: true }).click();
  await waitForControls(page);
  await page.locator(".model-switch button").nth(1).click();
  await page.locator(".handheld.cgb").waitFor();
  await waitForControls(page);
  await page.locator('.shell-picker button[aria-label="Clear"]:enabled').click();
  await page.locator(".device-rig:not([data-turning]) .handheld[data-shell=clear]").waitFor();
  const seen = await page.evaluate(() => new Promise((resolve) => {
    const rig = document.querySelector(".device-rig");
    const look = () => {
      const inside = window.drawingIn(rig).parts.filter(({ item }) => item.part.layer === "inside" && !item.hidden);
      return {
        boards: inside.filter(({ item }) => item.part.plate && item.part.group === "main-board").length,
        depths: new Set(inside.map(({ item }) => Math.round(item.shape.points[2] + item.seat[14]))).size,
        cells: inside.filter(({ id }) => /^battery-\d+$/.test(id)).length,
      };
    };
    const sample = () => {
      if (!rig.dataset.turning) return window.requestAnimationFrame(sample);
      const turn = rig.querySelector(".handheld").getAnimations().find((animation) => !animation.effect.getKeyframes().length);
      turn.pause();
      turn.currentTime = 120;
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        const turned = look();
        turn.currentTime = 0;
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
          resolve({ turned, square: look() });
          turn.finish();
        }));
      }));
    };
    document.querySelector('.shell-picker button[aria-label="Atomic Purple"]').click();
    sample();
  }));
  assert.ok(seen.turned.boards > 0, "the main board is in");
  assert.ok(seen.turned.depths > 6, "parts sit at their own depths");
  assert.ok(seen.turned.cells >= 2, "the batteries are in");
  assert.deepEqual(seen.square, seen.turned, "and it is the same solid square on");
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
  await page.locator('.handheld[data-shell="transparent"]').waitFor();
  await page.getByRole("button", { name: /screen.only/i }).first().click();
  await page.locator(".workshop").waitFor({ state: "attached" });
  const { film, boards } = await page.evaluate(() => {
    const { parts } = window.drawingIn();
    const clear = (id) => parts.find((part) => part.id === id).item.colour[3] < 1;
    return {
      film: clear("case-front") && clear("case-back"),
      boards: [...new Set(parts.filter(({ id }) => /board|battery|chip/.test(id) && !/^board-screw/.test(id)).map(({ group }) => group))],
    };
  });
  assert.ok(film, "both halves stay clear");
  assert.ok(boards.length > 1 && !boards.includes("face"), `the boards are pieces of their own: ${boards}`);
  await page.locator(".workshop").waitFor({ state: "detached" });
  assert.equal(await page.locator(".handheld .solid-console").evaluate((canvas) => window.getComputedStyle(canvas).display), "none");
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
    assert.equal(await page.locator(".screen-only, .console-swap-shell").count(), 0);
    assert.equal(await rig.locator(kind === "shell" ? '.handheld.dmg[data-shell="red"]' : ".handheld.cgb").count(), 1);
  }
});

test("the LAB shell's badge and scale are on the front alone, so nothing reads backwards", async (t) => {
  const page = await openDesk(t);
  await page.evaluate(() => {
    localStorage.setItem("gbc-lab-preferences", JSON.stringify({ dmgShell: "lab", cgbShell: "lab" }));
  });
  await page.reload();
  await page.locator(".handheld .shell-paint canvas").waitFor({ state: "attached" });
  for (const model of ["dmg", "cgb"]) {
    if (model === "cgb") await recordSwap(page, "cgb");
    const worn = await page.evaluate(async () => {
      // The paint runs on round the sides and back, so no lettering may be in it.
      const { canvas } = window.drawingIn(document.querySelector(".device-rig"));
      const paint = document.querySelector(".device-rig .shell-paint canvas");
      const { data } = paint.getContext("2d").getImageData(0, 0, paint.width, paint.height);
      const count = (r, g, b) => {
        let found = 0;
        for (let i = 0; i < data.length; i += 4) found += data[i] === r && data[i + 1] === g && data[i + 2] === b;
        return found;
      };
      const faces = canvas.drawn.models.flatMap(({ parts }) => parts)
        .flatMap(({ part, prints }) => prints.filter(({ art }) => art?.markup?.includes("#c9ee62")).map(({ art }) => `${part.id} ${art.face}`));
      return { lime: count(0xc9, 0xee, 0x62), cream: count(0xf6, 0xf0, 0xdd), faces };
    });
    assert.deepEqual(worn, { lime: 0, cream: 0, faces: ["case-front front"] }, model);
  }
});

test("the LAB shell's bubbles and glitter never stop", async (t) => {
  const page = await openDesk(t);
  await page.evaluate(() => {
    localStorage.setItem("gbc-lab-preferences", JSON.stringify({ dmgShell: "lab", cgbShell: "lab" }));
  });
  await page.reload();
  await page.locator(".handheld .shell-paint canvas").waitFor({ state: "attached" });
  // The longest any paint on show went without changing while `act` ran.
  const longestRest = async (act, places) => {
    await page.evaluate(() => {
      const rests = window.paintRests = { longest: 0, seen: new Set() };
      const canvases = new Map();
      const sample = (time) => {
        for (const canvas of document.querySelectorAll(".shell-paint canvas")) {
          // The page never shows this canvas: a solid console wears its picture.
          const host = canvas.closest(".handheld"), drawing = window.drawingIn(host) ?? (host.dataset.lent && window.drawingIn());
          if (!drawing?.find("case-front").some(({ item }) => item.painted)) {
            canvases.delete(canvas);
            continue;
          }
          const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
          const pixels = new Uint32Array(data.buffer);
          let picture = 0;
          for (let i = 0; i < pixels.length; i += 1) picture = Math.imul(picture ^ pixels[i], 16777619);
          const before = canvases.get(canvas);
          const { drawn } = drawing.canvas;
          if (before?.picture !== picture && before?.drawn !== drawn) canvases.set(canvas, { picture, drawn, time });
          else rests.longest = Math.max(rests.longest, time - before.time);
          rests.seen.add(host.dataset.lent ? ".workshop" : [".console-swap-shell", ".device-rig"].find((place) => canvas.closest(place)));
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
      await page.locator(".workshop").waitFor({ state: "attached" });
      await page.waitForFunction(() => !document.querySelector(".workshop"));
    }, [".workshop"]],
    "as the arms rebuild it": [async () => {
      await press("Show console");
      await page.locator(".workshop").waitFor({ state: "attached" });
      await page.waitForFunction(() => !document.querySelector(".workshop"));
    }, [".workshop"]],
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

test("the light on living paint glides from where it was, never jumps to the pointer", async (t) => {
  const page = await openDesk(t);
  // The paint loop on its own, with a stand-in that notes where the light is put.
  const source = readFileSync(new URL("../../app/lib/shellPaint.js", import.meta.url), "utf8")
    .replace('import { mixPaint } from "./labPaint";', "const mixPaint = () => (x, y) => window.lit.push([x, y]);");
  const steps = await page.evaluate(async (moduleSource) => {
    const { startPaint } = await import("data:text/javascript," + encodeURIComponent(moduleSource));
    const wait = (ms) => new Promise((resolve) => { window.setTimeout(resolve, ms); });
    const rig = document.createElement("div");
    rig.style.cssText = "position:fixed;left:0;top:0;width:200px;height:200px";
    document.body.append(rig);
    const point = (x, y) => window.dispatchEvent(new window.PointerEvent("pointermove", { clientX: x, clientY: y }));
    const console = () => {
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "display:block;width:200px;height:200px";
      rig.replaceChildren(canvas);
      startPaint(canvas, "settled", 200, 200);
    };
    const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const next = async () => {
      const from = window.lit.at(-1);
      window.lit = [];
      while (!window.lit.length) await wait(5);
      return gap(from, window.lit[0]);
    };
    window.lit = [];
    console();
    point(200, 200);
    await wait(900);
    // New paint, as after a colour change, with the pointer holding still.
    const before = window.lit.at(-1);
    window.lit = [];
    console();
    const changed = gap(before, window.lit[0]);
    await wait(900);
    // A long task while the pointer has moved across the case.
    point(0, 0);
    const start = window.performance.now();
    while (window.performance.now() - start < 500);
    const stalled = await next();
    await wait(900);
    return { changed, stalled, arrived: gap(window.lit.at(-1), [-1, -1]) };
  }, source);
  assert.equal(steps.changed, 0, "new paint starts where the light was");
  assert.ok(steps.stalled < 1.3, `the light leapt ${steps.stalled} after a long task`);
  assert.ok(steps.arrived < 0.05, "the light still reaches the pointer");
});

test("a turning console ends exactly as it lies, with its cartridge at the same height", async (t) => {
  const page = await openDesk(t);
  await playCart(page, { title: "LANDS" });
  await page.getByLabel("Options", { exact: true }).click();
  for (const model of ["dmg", "cgb"]) {
    if (model === "cgb") {
      await page.locator(".model-switch button:last-child").click();
      await page.getByRole("alertdialog").locator("button").last().click();
      await page.locator(".device-rig:not([data-swapping]) .handheld.cgb").waitFor();
    }
    await waitForControls(page);
    await page.evaluate(() => {
      const corners = (land, view, width, height, z = 0) => [[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => land(view, [x, y, z]).slice(0, 2)).flat();
      window.lying = () => {
        const { land } = window.drawingIn(), { models } = document.querySelector(".solid-console").drawn;
        const { offsetWidth, offsetHeight } = document.querySelector(".handheld");
        // Its back faces the player.
        const back = models.length > 1 && Math.min(...models[0].parts.map(({ shape }) => shape.points.reduce((least, n, i) => i % 3 === 2 ? Math.min(least, n) : least, 0)));
        return { console: corners(land, models.at(-1).view, offsetWidth, offsetHeight), cart: models.length > 1 && corners(land, models[0].view, 570, 0, back) };
      };
    });
    await page.locator(".shell-picker button").nth(2).click();
    // Hold it a moment before the end, where nothing is left to move.
    const last = await page.evaluate(async () => {
      while (!document.querySelector("[data-turning]")) await window.twoFrames();
      const [clock] = document.querySelector(".handheld").getAnimations().filter(({ effect }) => !effect.getKeyframes().length);
      clock.pause();
      clock.currentTime = clock.effect.getComputedTiming().endTime - 0.01;
      // The console may still be gliding aside for the drawer.
      let held;
      for (let still = 0, before; still < 5; before = String(held.console)) {
        await window.twoFrames();
        held = window.lying();
        still = String(held.console) === before ? still + 1 : 0;
      }
      clock.play();
      return held;
    });
    await page.locator("[data-turning]").waitFor({ state: "detached" });
    const { rest, cart } = await page.evaluate(() => {
      const { left, right, top } = document.querySelector(".game-cartridge").getBoundingClientRect();
      return { rest: window.lying(), cart: { left, right, top } };
    });
    last.console.forEach((n, i) => assert.ok(Math.abs(n - rest.console[i]) < 0.1, `${model}: ${last.console}, not ${rest.console}`));
    const [x, y] = [last.cart.filter((_, i) => i % 2 === 0), last.cart.filter((_, i) => i % 2)];
    assert.ok(Math.abs(Math.min(...y) - cart.top) < 1 && Math.abs(Math.min(...x) - cart.left) < 1 && Math.abs(Math.max(...x) - cart.right) < 1,
      `${model}: ${last.cart}, not ${JSON.stringify(cart)}`);
  }
});
