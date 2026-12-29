import assert from "node:assert/strict";
import test from "node:test";
import { PROGRAMS, addCart, ejectGame, geometry, openDesk, resizeWindow, waitForControls } from "./helpers.mjs";

// The LCD's true size and turn. Its bounding box grows as it turns.
const installLcdPose = (page) => page.evaluate(() => {
  window.lcdPose = (node) => {
    const box = node.getBoundingClientRect();
    const { a, b } = new window.DOMMatrixReadOnly(window.getComputedStyle(node.closest(".screen-frame")).transform);
    const angle = Math.atan2(b, a);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const shape = node.offsetHeight / node.offsetWidth;
    const width = box.width / (Math.abs(cos) + shape * Math.abs(sin));
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, width, height: width * shape, angle, cos, sin };
  };
});

// Records every frame from the click until the parts have been cleared away.
async function recordTeardown(page, name) {
  await installLcdPose(page);
  await page.evaluate(() => {
    window.teardownFrames = [];
    const box = (selector) => document.querySelector(selector)?.getBoundingClientRect();
    const sample = () => {
      const lcd = document.querySelector(".device-rig .lcd-output");
      window.teardownFrames.push({
        layers: document.querySelectorAll(".console-parts").length,
        arms: document.querySelectorAll(".robot-arm").length,
        hands: Array.from(document.querySelectorAll(".arm-part:last-child"), (hand) => hand.getBoundingClientRect().bottom),
        face: box(".part-face"),
        lens: box(".part-lens"),
        counts: ["circuit", "mat", "screw", "shell", "ribbon"].map((part) => document.querySelectorAll(`.part-${part}`).length),
        bufferWidth: lcd.width,
        lcdWidth: window.lcdPose(lcd).width,
        lcdUpright: window.lcdPose(lcd).cos,
        lcdVisible: window.getComputedStyle(lcd).visibility === "visible",
        shellVisible: [...document.querySelectorAll(".device-rig .handheld, .device-rig .hardware-controls *")]
          .some((node) => window.getComputedStyle(node).visibility === "visible"),
        fits: document.scrollingElement.scrollHeight <= window.innerHeight
          && document.scrollingElement.scrollWidth <= window.innerWidth,
      });
      window.teardownSampler = window.requestAnimationFrame(sample);
    };
    sample();
  });
  await page.getByRole("button", { name, exact: true }).first().click();
  await page.locator(name === "Screen only" ? ".screen-only" : ".app-shell:not(.screen-only)").waitFor();
  await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
  const frames = await page.evaluate(() => {
    window.cancelAnimationFrame(window.teardownSampler);
    return window.teardownFrames;
  });
  assert.ok(frames.every((frame) => frame.lcdVisible && frame.fits), "the live LCD never disappears");
  return frames;
}

test("robotic arms take the console apart for screen-only mode and rebuild it", async (t) => {
  const page = await openDesk(t);
  for (const model of ["dmg", "cgb"]) {
    if (model === "cgb") {
      await page.getByLabel("Options", { exact: true }).click();
      await page.locator(".model-switch button:last-child").click();
      await page.locator(".device-rig .handheld.cgb").waitFor();
      await waitForControls(page);
      await page.locator("#options-drawer .drawer-heading button").click();
    }
    for (const name of ["Screen only", "Show console"]) {
      const frames = await recordTeardown(page, name);
      const reused = frames.some((frame, i) => i > 0
        && frame.bufferWidth === frames[i - 1].bufferWidth
        && Math.abs(frame.lcdWidth - frames[i - 1].lcdWidth) >= 1);
      assert.ok(reused, "the drawing buffer is reused during small scale changes");
      await page.waitForFunction(() => {
        const lcd = document.querySelector(".device-rig .lcd-output");
        return lcd.dataset.lcdRenderer === "2d-fallback"
          || Math.abs(lcd.width - Math.round(lcd.getBoundingClientRect().width * window.devicePixelRatio)) <= 1;
      }, null, { timeout: 1500 });
      const moving = frames.filter((frame) => frame.layers);
      assert.ok(moving.length > 10, "the parts are visible");
      assert.ok(moving.every((frame) => frame.arms === 2 && !frame.shellVisible));
      assert.ok(Math.max(...moving.flatMap((frame) => frame.hands)) > 250, "the arms reach the console");
      // The DMG splits its electronics over three boards, the GBC has one.
      assert.ok(moving.every((frame) => frame.counts.join() === `${model === "dmg" ? 3 : 1},3,6,1,1`));
      assert.ok(moving.some((frame) => Math.abs(frame.lens.x - frame.face.x) > 40), "the lens comes away from the faceplate");
      const { width } = page.viewportSize();
      const away = ({ face }) => face.bottom < 0 || face.left > width;
      assert.ok(away(moving.at(name === "Screen only" ? -1 : 0)), "the faceplate leaves the desk and comes back to it");
      assert.ok(moving.some((frame) => frame.lcdUpright < -0.8), "the LCD turns over in the air");
      assert.ok(frames.at(-1).lcdUpright > 0.9999, "and lands upright");
      const widths = frames.map((frame) => frame.lcdWidth);
      const grows = widths.at(-1) > widths[0] * 1.5;
      assert.equal(grows, name === "Screen only");
    }
    await geometry(page, model, model === "cgb" ? 0.564 : 0.542, model === "cgb" ? 0.891 : 0.851);
    assert.equal(await page.locator(".handheld .dpad").isVisible(), true);
  }
});

test("no arm joint spins the long way round between two poses", async (t) => {
  const page = await openDesk(t);
  for (const name of ["Screen only", "Show console"]) {
    await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".arm-behind").first().waitFor({ state: "attached" });
    const { joints, turn } = await page.evaluate(() => {
      const arms = document.getAnimations().filter(({ effect }) => effect.target.matches(".arm-part"));
      const turns = arms.flatMap(({ effect }) => {
        const angles = effect.getKeyframes().map(({ transform }) => Number(/rotate\(([^r]+)rad/.exec(transform)[1]));
        return angles.slice(1).map((angle, index) => Math.abs(angle - angles[index]));
      });
      return { joints: arms.length, turn: Math.max(...turns) };
    });
    assert.equal(joints, 8);
    assert.ok(turn < 1, `${name}: a joint turns ${turn} radians in one pose`);
  }
});

test("the claws hold the LCD by its edge without slipping", async (t) => {
  const page = await openDesk(t);
  await installLcdPose(page);
  // Both hands hold it once it is caught, and before it is thrown.
  const holds = { "Screen only": [[2200, 2630]], "Show console": [[200, 330], [1255, 1295]] };
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const [name, times] of Object.entries(holds)) {
      await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
      await page.getByRole("button", { name, exact: true }).first().click();
      await page.locator(".arm-behind").first().waitFor({ state: "attached" });
      const grips = await page.evaluate((spans) => {
        const moving = document.getAnimations().filter(({ effect }) => effect.target.closest(".console-parts, .screen-frame"));
        const found = [];
        for (const [from, to] of spans) {
          for (let time = from; time <= to; time += 20) {
            for (const animation of moving) {
              animation.pause();
              animation.currentTime = time;
            }
            const lcd = window.lcdPose(document.querySelector(".screen-frame"));
            // Where the middle of each rubber stop is, seen from the LCD.
            for (const stop of document.querySelectorAll(".arm-stop")) {
              const box = stop.getBoundingClientRect();
              const [x, y] = [box.x + box.width / 2 - lcd.x, box.y + box.height / 2 - lcd.y];
              const across = Math.abs(x * lcd.cos + y * lcd.sin);
              const down = y * lcd.cos - x * lcd.sin;
              found.push(window.innerWidth < 600
                ? { gap: -down - lcd.height / 2, slip: across - lcd.width * 0.35 }
                : { gap: across - lcd.width / 2, slip: down });
            }
          }
        }
        for (const animation of moving) animation.finish();
        return found;
      }, times);
      const gaps = grips.map(({ gap }) => gap);
      const slip = Math.max(...grips.map((grip) => Math.abs(grip.slip)));
      // The stop is 8 units deep, so its middle is up to 5 pixels from the edge.
      assert.ok(Math.min(...gaps) > 1 && Math.max(...gaps) < 6, `${name} at ${viewport.width}: ${gaps}`);
      assert.ok(Math.max(...gaps) - Math.min(...gaps) < 1, `${name} at ${viewport.width}: ${gaps}`);
      assert.ok(slip < 1, `${name} at ${viewport.width} slips ${slip}`);
    }
  }
});

test("the LCD's surround keeps its proportions through the whole move", async (t) => {
  const page = await openDesk(t);
  const rim = () => page.locator(".screen-frame").evaluate((frame) => {
    const lcd = frame.querySelector(".lcd-output").offsetWidth;
    return (frame.offsetWidth - lcd) / frame.offsetWidth;
  });
  for (const name of ["Screen only", "Show console"]) {
    const before = await rim();
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".arm-behind").first().waitFor({ state: "attached" });
    const rims = await page.evaluate(() => {
      const moving = document.getAnimations().filter(({ effect }) => effect.target.closest(".console-parts, .screen-frame"));
      const frame = document.querySelector(".screen-frame");
      const lcd = frame.querySelector(".lcd-output");
      // Turned parts have bigger boxes, so compare the lengths of their sides.
      const width = (node) => {
        let scale = 1;
        for (let el = node; el; el = el.parentElement) {
          const style = window.getComputedStyle(el);
          const { a: x, b: y } = new window.DOMMatrix(style.transform);
          scale *= Math.hypot(x, y) * (parseFloat(style.scale) || 1);
        }
        return node.offsetWidth * scale;
      };
      const found = [];
      for (let time = 0; time < 2900; time += 1000 / 60) {
        for (const animation of moving) {
          animation.pause();
          animation.currentTime = time;
        }
        found.push(1 - width(lcd) / width(frame));
      }
      for (const animation of moving) animation.finish();
      return found;
    });
    await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
    const all = [before, ...rims, await rim()];
    const steps = all.slice(1).map((value, i) => Math.abs(value - all[i]));
    assert.ok(Math.max(...steps) < 0.003, `${name}: the surround changes by ${Math.max(...steps)} in one frame`);
  }
});

// How wide the surround looks on the LCD's left side, in device pixels.
async function surroundWidth(page) {
  const { x, y, height } = await page.locator(".screen-frame").boundingBox();
  const picture = await page.locator(".lcd-output").boundingBox();
  const shot = await page.screenshot();
  return page.evaluate(async ({ url, left, right, row }) => {
    const image = await window.createImageBitmap(await (await window.fetch(url)).blob());
    const canvas = new window.OffscreenCanvas(image.width, 1);
    const context = canvas.getContext("2d");
    const density = image.width / window.innerWidth;
    context.drawImage(image, 0, -Math.round(row * density));
    const from = Math.round(left * density) - 6;
    const { data } = context.getImageData(from, 0, Math.round(right * density) + 6 - from, 1);
    let dark = 0;
    // Lighter than the surround but darker than the lens counts as part of a pixel.
    for (let i = 0; i < data.length; i += 4) dark += Math.max(0, Math.min(1, (110 - data[i + 1]) / 60));
    return dark;
  }, { url: `data:image/png;base64,${shot.toString("base64")}`, left: x, right: picture.x, row: y + height * 0.3 });
}

test("the LCD's surround is as wide in the arms' hands as in the resting console", async (t) => {
  const page = await openDesk(t, { density: 2 });
  await resizeWindow(page, 1320, 900);
  // The console grows into the bigger window over a moment.
  await page.waitForFunction(() => {
    const now = document.querySelector(".screen-frame").getBoundingClientRect().width;
    const still = now === window.lastWidth;
    window.lastWidth = now;
    return still;
  }, null, { polling: 300 });
  const hold = (end) => page.evaluate((last) => {
    window.held = document.getAnimations().filter(({ effect }) => effect.target.closest(".console-parts, .screen-frame"));
    for (const animation of window.held) {
      animation.pause();
      animation.currentTime = last ? animation.effect.getTiming().duration - 1 : 0;
    }
    return new Promise((resolve) => {
      window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
    });
  }, end);
  const resting = await surroundWidth(page);
  assert.ok(resting > 5, `the surround is ${resting} pixels wide`);
  for (const [name, end] of [["Screen only", false], ["Show console", true]]) {
    await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".arm-behind").first().waitFor({ state: "attached" });
    await hold(end);
    const moving = await surroundWidth(page);
    await page.evaluate(() => window.held.forEach((animation) => animation.finish()));
    // Its edges fall between pixels, which can be worth half a pixel each.
    assert.ok(Math.abs(moving - resting) < 1.5, `${name}: ${resting} pixels at rest and ${moving} in the scene`);
  }
});

test("the LCD rattles inside the console while the arms shake it", async (t) => {
  const page = await openDesk(t);
  await installLcdPose(page);
  // The moments when the console is tilted furthest, or has just swung back.
  for (const [name, times] of [["Screen only", [385, 600]], ["Show console", [2440, 2610]]]) {
    await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".arm-behind").first().waitFor({ state: "attached" });
    const tilts = await page.evaluate((moments) => {
      const moving = document.getAnimations().filter(({ effect }) => effect.target.closest(".console-parts, .screen-frame"));
      const found = moments.map((time) => {
        for (const animation of moving) {
          animation.pause();
          animation.currentTime = time;
        }
        const lcd = window.lcdPose(document.querySelector(".screen-frame")).angle * 180 / Math.PI;
        const stage = document.querySelector(".part-face").closest(".parts-stage");
        return Math.abs(lcd - parseFloat(window.getComputedStyle(stage).rotate));
      });
      // Only the compositor moves it, so a slow page can't add to the rattle.
      const together = moving.some(({ effect }) => effect.target.matches(".screen-frame")
        && effect.getKeyframes().some((frame) => "transform" in frame && "borderRadius" in frame));
      for (const animation of moving) animation.finish();
      return { found, together };
    }, times);
    assert.ok(tilts.found.every((tilt) => tilt > 2 && tilt < 14), `${name}: ${tilts.found}`);
    assert.equal(tilts.together, false);
  }
});

test("every big part is carried by a claw with one jaw on each side of it", async (t) => {
  const page = await openDesk(t);
  // [the part, the hand, from, to]
  const carried = {
    "Screen only": [
      [".part-lens", 0, 865, 1000], [".part-face", 1, 210, 1080], [".part-ribbon", 0, 1285, 1400], [".screen-frame", 1, 1235, 1510],
      [".front-board", 0, 1550, 1685], [".main-board", 1, 1690, 1825], [".part-shell", 0, 1855, 1990],
    ],
    "Show console": [
      [".part-shell", 0, 475, 720], [".main-board", 1, 605, 850], [".front-board", 0, 865, 1085], [".screen-frame", 1, 1255, 1650],
      [".part-ribbon", 0, 1470, 1585], [".part-face", 1, 1785, 2610], [".part-lens", 0, 1900, 2195],
    ],
  };
  for (const [name, holds] of Object.entries(carried)) {
    await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".arm-behind").first().waitFor({ state: "attached" });
    const found = await page.evaluate((list) => {
      const moving = document.getAnimations().filter(({ effect }) => effect.target.closest(".console-parts, .screen-frame"));
      const depth = (node) => Number(window.getComputedStyle(node.closest(".console-parts, .console-wrap")).zIndex);
      const stops = document.querySelectorAll(".arm-stop");
      const rear = document.querySelectorAll(".arm-behind");
      const jaws = document.querySelectorAll(".robot-arm .arm-jaw");
      const result = list.map(([selector, hand, from, to]) => {
        const part = document.querySelector(selector);
        const samples = [];
        for (let i = 0; i <= 6; i += 1) {
          for (const animation of moving) {
            animation.pause();
            animation.currentTime = from + (to - from) * i / 6;
          }
          const [stop, box] = [stops[hand].getBoundingClientRect(), part.getBoundingClientRect()];
          const { a, b } = new window.DOMMatrixReadOnly(window.getComputedStyle(jaws[hand]).transform);
          samples.push({
            jaw: Math.abs(Math.atan2(b, a) * 180 / Math.PI),
            behind: depth(rear[hand]), part: depth(part), front: depth(stops[hand]),
            reach: Math.hypot(stop.x + stop.width / 2 - box.x - box.width / 2, stop.y + stop.height / 2 - box.y - box.height / 2)
              / (Number(window.getComputedStyle(part).scale) || 1),
          });
        }
        return { selector, samples };
      });
      for (const animation of moving) animation.finish();
      return result;
    }, holds);
    for (const { selector, samples } of found) {
      const label = `${name}: ${selector} ${JSON.stringify(samples)}`;
      assert.ok(samples.every(({ jaw }) => jaw < 1), `the claw stays shut on ${label}`);
      assert.ok(samples.every(({ behind, part, front }) => behind < part && part < front), `a jaw on each side of ${label}`);
      // The faceplate swings like a door, and the ribbon turns on one end.
      if ([".part-lens", ".front-board", ".main-board", ".part-shell"].includes(selector)) {
        const reaches = samples.map(({ reach }) => reach);
        assert.ok(Math.max(...reaches) - Math.min(...reaches) < 2, `the claw does not slip on ${label}`);
      }
    }
  }
});

async function seatCartridge(page) {
  await (await addCart(page, { title: "ZOOM", program: PROGRAMS.flicker })).click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
  await waitForControls(page);
}

test("the console comes apart and returns both with a cartridge and after ejecting it", async (t) => {
  const page = await openDesk(t);
  await seatCartridge(page);
  for (const name of ["Screen only", "Show console"]) {
    await page.locator(".topbar button:not(:disabled)").nth(1).waitFor();
    await recordTeardown(page, name);
    await page.locator(".cartridge-inserting").waitFor();
    await page.waitForFunction(() => !document.querySelector(".cartridge-inserting"));
    assert.equal(await page.locator(".game-cartridge").count(), 1);
    assert.ok(await page.locator(".game-cartridge").isVisible());
  }
  await ejectGame(page);
  for (const name of ["Screen only", "Show console"]) {
    const frames = await recordTeardown(page, name);
    assert.ok(frames.some(({ arms }) => arms === 2), `${name} runs after eject`);
    assert.ok(frames.some(({ lcdUpright }) => lcdUpright < -0.8), "the LCD still turns over");
    assert.equal(await page.locator(".game-cartridge").count(), 0);
  }
});

test("the game stands still, without a pause screen, until the cartridge is back in", async (t) => {
  const page = await openDesk(t);
  await seatCartridge(page);
  await installLcdPose(page);
  // Every new game picture is uploaded to the LCD once. Redrawing the same
  // picture at a new size uploads nothing.
  await page.evaluate(() => {
    const { prototype } = window.WebGL2RenderingContext;
    const upload = prototype.texSubImage2D;
    window.pictures = 0;
    prototype.texSubImage2D = function count(...args) {
      window.pictures += 1;
      return upload.apply(this, args);
    };
  });
  const running = () => page.evaluate(() => {
    window.pictures = 0;
    return new Promise((resolve) => window.setTimeout(() => resolve(window.pictures > 5), 1000));
  });
  await page.waitForFunction(() => window.pictures > 20);
  for (const name of ["Screen only", "Show console"]) {
    await page.locator(".topbar button:not(:disabled)").nth(1).waitFor();
    await page.evaluate(() => {
      window.heldFrames = [];
      // A message arrives after every animation callback, so the LCD has
      // already been redrawn for this frame.
      const settled = new window.MessageChannel();
      const sample = () => {
        const parts = document.querySelector(".console-parts");
        const seating = document.querySelector(".cartridge-inserting");
        if (parts || seating) {
          const canvas = document.querySelector(".device-rig .lcd-output");
          window.heldFrames.push({
            pictures: window.pictures,
            seating: Boolean(seating),
            paused: Boolean(document.querySelector(".is-paused")) || canvas.dataset.paused === "on",
            resolution: canvas.width / (window.lcdPose(canvas).width * window.devicePixelRatio),
          });
        }
        window.heldSampler = window.requestAnimationFrame(() => settled.port2.postMessage(null));
      };
      settled.port1.onmessage = sample;
      sample();
    });
    await page.getByRole("button", { name, exact: true }).first().click();
    // Seating takes half a second, and a locator may only look twice a second.
    await page.waitForFunction(() =>
      window.heldFrames.some(({ seating }) => seating) && !document.querySelector(".cartridge-inserting"));
    const frames = await page.evaluate(() => {
      window.cancelAnimationFrame(window.heldSampler);
      return window.heldFrames;
    });
    assert.ok(frames.length > 20 && frames.some((frame) => frame.seating));
    assert.equal(frames.at(-1).pictures, frames[1].pictures, "no new game picture arrives");
    assert.ok(
      frames.every((frame) => Math.abs(frame.resolution - 1) < 0.02),
      "the picture is redrawn at the size of the LCD in every frame",
    );
    assert.ok(frames.every((frame) => !frame.paused), "nothing says the game is paused");
    assert.ok(await running(), "the game carries on afterwards");
  }
});

// The hole cut in the lens is the shell's LCD opening.
const installLensGap = (page) => page.evaluate(() => {
  window.lensGap = (lens) => {
    const [,,,,, from,, to] = lens.style.clipPath.match(/-?[\d.]+/g).map(Number);
    const { left, width } = lens.getBoundingClientRect();
    const centre = left + (from + to) / 2 * width / lens.offsetWidth;
    const lcd = document.querySelector(".device-rig .screen-frame").getBoundingClientRect();
    return Math.abs(lcd.left + lcd.width / 2 - centre);
  };
});

test("resizing mid-zoom keeps the LCD in the lens in both directions", async (t) => {
  const page = await openDesk(t);
  await installLensGap(page);
  for (const [name, time, width] of [["Screen only", 0, 1080], ["Show console", 2730, 1280]]) {
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".robot-arm").first().waitFor({ state: "attached" });
    // Hold the parts together so a displaced screen can't be mistaken for the toss.
    await page.evaluate((at) => {
      window.moving = document.getAnimations().filter(({ effect }) => effect.target.closest(".console-parts, .screen-frame"));
      for (const animation of window.moving) {
        animation.pause();
        animation.currentTime = at;
      }
    }, time);
    await page.setViewportSize({ width, height: 775 });
    await page.waitForFunction((w) => window.innerWidth === w && window.lensGap(document.querySelector(".part-lens")) < 2, width,
      { timeout: 2000 });
    const armWrappers = await page.evaluate(() => [...document.querySelectorAll(".parts-arms")].map((node) => {
      const box = node.getBoundingClientRect();
      return { left: box.left, top: box.top, width: box.width, height: box.height, w: window.innerWidth, h: window.innerHeight };
    }));
    assert.ok(armWrappers.length === 4 && armWrappers.every(({ left, top, width: w, height: h, w: vw, h: vh }) => (
      Math.abs(left) < 1 && Math.abs(top) < 1 && Math.abs(w - vw) < 1 && Math.abs(h - vh) < 1
    )), `${name}: .parts-arms must stay full-viewport on resize`);
    await page.evaluate(() => window.moving.forEach((animation) => animation.finish()));
    await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
  }
});

test("the LCD stays in the console when full screen is pressed as a drawer slides", async (t) => {
  const page = await openDesk(t, { viewport: { width: 1280, height: 800 } });
  await installLensGap(page);
  // How far the LCD is from the middle of the shell's own LCD opening, as the parts appear.
  const gap = async (name) => {
    await page.evaluate((label) => {
      window.lcdGap = null;
      // The shell is only the same shape around the LCD while its lens is on.
      const [first, last] = label === "Screen only" ? [0, 200] : [2300, 2350];
      let start = 0;
      const look = () => {
        const lens = document.querySelector(".part-lens");
        if (!lens) return start ? undefined : window.requestAnimationFrame(look);
        start ||= window.performance.now();
        const time = window.performance.now() - start;
        if (time >= first && (time <= last || window.lcdGap === null)) {
          window.lcdGap = Math.max(window.lcdGap ?? 0, window.lensGap(lens));
        }
        return window.requestAnimationFrame(look);
      };
      look();
      document.querySelector(`[aria-label="${label}"]`).click();
    }, name);
    await page.locator(".part-lens").waitFor({ state: "attached" });
    await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
    await waitForControls(page);
    return page.evaluate(() => window.lcdGap);
  };
  for (const name of ["Screen only", "Show console"]) {
    for (const open of [".tray-handle", '[aria-label="Options"]']) {
      await page.locator(open).click();
      await waitForControls(page);
      await page.keyboard.press("Escape");
      // Well before the console is back in the middle.
      await page.waitForTimeout(60);
      const apart = await gap(name);
      assert.ok(apart !== null && apart < 2, `${name} after ${open}: ${apart}`);
      await page.evaluate((label) => document.querySelector(`[aria-label="${label}"]`).click(), name === "Screen only" ? "Show console" : "Screen only");
      await page.locator(".part-lens").waitFor({ state: "attached" });
      await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
      await waitForControls(page);
    }
    if (name === "Screen only") {
      await page.evaluate(() => document.querySelector('[aria-label="Screen only"]').click());
      await page.locator(".part-lens").waitFor({ state: "attached" });
      await page.waitForFunction(() => !document.querySelector(".console-parts, .view-zoom-in, .view-zoom-out"));
      await waitForControls(page);
    }
  }
});

test("a queued zoom survives a replaced slide and a paused effect without a second command", async (t) => {
  const page = await openDesk(t);
  await page.evaluate(() => {
    const wrap = document.querySelector(".console-wrap");
    const slide = () => wrap.animate([{ marginLeft: "3px" }, { marginLeft: "0px" }], 60000);
    window.slide = slide();
    document.querySelector('.topbar [aria-label="Screen only"]').click();
    document.querySelector('.topbar [aria-label="Options"]').click();
    window.slide.cancel();
    window.slide = slide();
  });
  await page.locator(".workspace[aria-disabled=true]").waitFor({ timeout: 2000 });
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(resolve => window.requestAnimationFrame(resolve));
  });
  assert.equal(await page.locator(".screen-only, #options-drawer.open").count(), 0);
  await page.evaluate(() => window.slide.pause());
  await page.locator(".console-parts").first().waitFor({ state: "attached", timeout: 2500 });
  await page.locator('.topbar [aria-label="Show console"]:enabled').waitFor({ timeout: 7000 });
  await page.evaluate(() => window.slide.cancel());
  assert.equal(await page.locator(".console-parts, #options-drawer.open").count(), 0);
});

test("the cartridge slide owns startup even when the browser delays its finish", async (t) => {
  const page = await openDesk(t);
  const cart = await addCart(page, { title: "WAITFORCART", program: PROGRAMS.flicker });
  await page.evaluate(() => {
    document.addEventListener("animationstart", (event) => {
      if (event.animationName !== "cartridge-slide-in") return;
      window.slide = event.target.getAnimations().find((animation) => animation.animationName === event.animationName);
      window.slide.pause();
    });
  });
  await cart.click();
  await page.waitForFunction(() => window.slide?.playState === "paused");
  const duration = await page.evaluate(() => window.slide.effect.getTiming().duration);
  await page.waitForTimeout(duration + 50);
  assert.equal(await page.locator(".cartridge-inserting").count(), 1);
  await page.evaluate(() => window.slide.finish());
  await page.waitForFunction(() => !document.querySelector(".cartridge-inserting"));
  await page.locator('.desk-status[data-live="true"]').waitFor({ timeout: 20000 });
});

test("the cartridge flies right off the page before the console is rebuilt", async (t) => {
  const page = await openDesk(t);
  await (await addCart(page, { title: "FLIGHT", banks: 4 })).click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ state: "attached" });
  await waitForControls(page);
  await page.getByLabel("Screen only", { exact: true }).click();
  await page.locator('.topbar [aria-label="Show console"]:enabled').waitFor();
  await page.waitForFunction(() => !document.querySelector(".console-parts"));
  const { shadow, bottom } = await page.evaluate(() => new Promise((resolve) => {
    const inkOf = (cart) => window.getComputedStyle(cart.querySelector(".cart-label-shadow")).fill;
    const seated = inkOf(document.querySelector(".device-rig .game-cartridge"));
    document.querySelector('.topbar [aria-label="Show console"]').click();
    // The copy that flies is the one that isn't part of the console.
    const flying = () => [...document.querySelectorAll(".console-parts > .game-cartridge")].at(0);
    let last;
    const sample = () => {
      const cart = flying();
      if (cart) last = { shadow: [seated, inkOf(cart)], bottom: cart.getBoundingClientRect().bottom };
      else if (last) return resolve(last);
      window.requestAnimationFrame(sample);
    };
    sample();
  }));
  assert.equal(shadow[1], shadow[0], "its label keeps the colour of its shadow");
  assert.ok(bottom < 0, `no corner is left on the page at ${bottom}`);
});
