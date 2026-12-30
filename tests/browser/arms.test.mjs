import assert from "node:assert/strict";
import test from "node:test";
import { PHONE, PROGRAMS, addCart, ejectGame, geometry, openDesk, resizeWindow, waitForControls } from "./helpers.mjs";
import { installClipping } from "./clipping.mjs";
import { settledView } from "./drawing.mjs";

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

// Holding every pose to look at it takes longer than the page allows a move that got stuck.
const allowMoreTime = (page) => page.evaluate(() => {
  if (window.moreTime) return;
  window.moreTime = true;
  const wait = window.setTimeout;
  window.setTimeout = (act, ms, ...rest) => wait(act, ms > 2800 ? ms * 20 : ms, ...rest);
});

// Holds each pose of the move in turn and runs `look` in the page at every one.
const LENGTH = 2900;
const stepThrough = (page, look, step = 40) => page.evaluate(async ([source, length, by]) => {
  const act = (0, eval)(`(${source})`), moving = window.movingNow(), seen = [];
  for (let time = 0; time < length; time += by) {
    for (const animation of moving) {
      animation.pause();
      animation.currentTime = time;
    }
    await window.twoFrames();
    seen.push(act(time));
  }
  for (const animation of moving) animation.finish();
  return seen;
}, [look.toString(), LENGTH, step]);

// Records the whole move, pose by pose, and the view before and after it. Measuring every
// part takes longer than a frame, so the move waits for each one.
async function recordTeardown(page, name) {
  await installLcdPose(page);
  await allowMoreTime(page);
  await page.evaluate(() => {
    window.teardownFrames = [];
    window.sampleTeardown = () => {
      const lcd = document.querySelector(".device-rig .lcd-output");
      const workshop = document.querySelector(".workshop");
      const drawing = workshop && window.drawingIn();
      window.teardownFrames.push({
        layers: document.querySelectorAll(".workshop").length,
        arms: drawing?.stops().length,
        hands: drawing?.stops().map(({ at }) => at[1]),
        face: drawing?.box("face"),
        lens: drawing?.box("lens"),
        pieces: Object.fromEntries(drawing?.groups.map((group) => [group, drawing.box(group)]) ?? []),
        bufferWidth: lcd.width,
        lcdWidth: window.lcdPose(lcd).width,
        lcdUpright: window.lcdPose(lcd).cos,
        lcdVisible: window.getComputedStyle(lcd).visibility === "visible",
        shellVisible: Boolean(document.querySelector(".device-rig .solid-console")),
        fits: document.scrollingElement.scrollHeight <= window.innerHeight
          && document.scrollingElement.scrollWidth <= window.innerWidth,
      });
    };
    window.sampleTeardown();
  });
  await page.getByRole("button", { name, exact: true }).first().click();
  await page.locator(name === "Screen only" ? ".screen-only" : ".app-shell:not(.screen-only)").waitFor();
  await page.locator(".workshop").waitFor({ state: "attached" });
  await stepThrough(page, () => window.sampleTeardown());
  await settledView(page);
  const frames = await page.evaluate(() => {
    window.sampleTeardown();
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
      const pieces = [...new Set(moving.flatMap((frame) => Object.keys(frame.pieces)))];
      const counts = ["-board$", "^mat-", "^screw-", "^back$", "^ribbon$"].map((kind) => pieces.filter((piece) => new RegExp(kind).test(piece)).length);
      assert.equal(counts.join(), `${model === "dmg" ? 3 : 1},3,6,1,1`);
      assert.ok(moving.some((frame) => Math.abs(frame.lens.x - frame.face.x) > 40), "the lens comes away from the faceplate");
      const { width, height } = page.viewportSize();
      // Nothing vanishes from the desk, or appears on it. The ribbon folds up flat.
      const ways = name === "Screen only" ? moving : moving.toReversed();
      for (const piece of pieces.filter((each) => each !== "ribbon")) {
        const last = ways.findLast((frame) => frame.pieces[piece]).pieces[piece];
        const near = last.bottom > 0 && last.top < height && last.right > 0 && last.left < width;
        assert.ok(!near, `${piece} is left, or goes while it can be seen, at ${JSON.stringify(last)}`);
      }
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

test("every button, its rubber and its board stay in order, and the front goes on last and comes off first", async (t) => {
  for (const model of ["dmg", "cgb"]) {
    const page = await openDesk(t);
    await allowMoreTime(page);
    if (model === "cgb") {
      await page.getByLabel("Options", { exact: true }).click();
      await page.locator(".model-switch button:last-child").click();
      await page.locator(".device-rig .handheld.cgb").waitFor();
      await waitForControls(page);
      await page.locator("#options-drawer .drawer-heading button").click();
    }
    for (const name of ["Screen only", "Show console"]) {
      await settledView(page);
      await page.getByRole("button", { name, exact: true }).first().click();
      await page.locator(".workshop").waitFor({ state: "attached" });
      const poses = await stepThrough(page, (time) => {
        const drawing = window.drawingIn(), { parts, land, viewOf, nearness } = drawing;
        const middle = (part, keep = () => true) => {
          const { points } = part.item.shape, sum = [0, 0, 0];
          const rear = Math.min(...points.filter((_, i) => i % 3 === 2));
          const spots = Array.from({ length: points.length / 3 }, (_, i) => points.slice(i * 3, i * 3 + 3)).filter((p) => keep(p, rear));
          for (const axis of [0, 1, 2]) {
            const along = spots.map((p) => p[axis]);
            sum[axis] = (Math.min(...along) + Math.max(...along)) / 2;
          }
          return land(viewOf(part), sum);
        };
        const domes = parts.filter(({ id }) => /^mat-.+-dome-/.test(id));
        const boards = parts.filter(({ id, group }) => /-board$/.test(group) && id === group);
        const sunk = domes.filter((dome) => {
          const at = middle(dome);
          return boards.some((board) => nearness(board, at) > nearness(dome, at));
        }).map(({ id }) => id);
        const mats = { a: "ab", b: "ab", select: "meta", start: "meta", dpad: "dpad" };
        const apart = Object.entries(mats).map(([id, mat]) => {
          const from = middle(parts.find((part) => part.id === id), ([, , z], rear) => z < rear + 0.1);
          const near = domes.filter(({ group }) => group === `mat-${mat}`).map((dome) => middle(dome));
          return Math.min(...near.map((at) => Math.hypot(from[0] - at[0], from[1] - at[1])));
        });
        const [front, back] = ["case-front", "case-back"].map((id) => middle(parts.find((part) => part.id === id)));
        return { time, sunk, apart: Math.max(...apart), open: Math.hypot(front[0] - back[0], front[1] - back[1]) };
      });
      const sunk = poses.filter((pose) => pose.sunk.length);
      assert.deepEqual(sunk.map(({ time, sunk: which }) => `${time}: ${which}`), [], `${model}, ${name}: no rubber goes through a board`);
      // Together, a button and its rubber share one middle.
      const together = name === "Screen only" ? poses[0] : poses.at(-1);
      assert.ok(together.apart < 2.5, `${model}, ${name}: a button is ${together.apart} pixels from its contact`);
      if (name === "Show console") {
        const home = poses.findLast(({ apart }) => apart > 12).time, shut = poses.findLast(({ open }) => open > 30).time;
        assert.ok(home < shut, `${model}: the buttons are in at ${home} and the front at ${shut}`);
      } else {
        const off = poses.find(({ apart }) => apart > 12).time, open = poses.find((pose) => pose.open > 30).time;
        assert.ok(open < off, `${model}: the front opens at ${open} and the buttons leave at ${off}`);
      }
    }
  }
});

test("no arm joint spins the long way round between two poses", async (t) => {
  const page = await openDesk(t);
  await allowMoreTime(page);
  for (const name of ["Screen only", "Show console"]) {
    await settledView(page);
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".workshop").waitFor({ state: "attached" });
    const { joints, turn } = await page.evaluate(async () => {
      const moving = window.movingNow();
      let last = null, most = 0, count = 0;
      for (let time = 0; time < 2850; time += 20) {
        for (const animation of moving) {
          animation.pause();
          animation.currentTime = time;
        }
        await window.twoFrames();
        const { cards, angleOf } = window.drawingIn();
        const now = new Map(cards.filter(({ hand }) => hand).map(({ name: piece, hand, view }) => [`${piece} ${hand}`, angleOf(view)]));
        count = now.size;
        for (const [key, angle] of now) if (last) {
          const by = Math.abs(angle - last.get(key));
          most = Math.max(most, Math.min(by, 2 * Math.PI - by));
        }
        last = now;
      }
      for (const animation of moving) animation.finish();
      return { joints: count, turn: most };
    });
    assert.equal(joints, 12, "six pieces to an arm");
    assert.ok(turn < 1.2, `${name}: a joint turns ${turn} radians in 20 ms`);
  }
  // The arm that turns the volume wheel is on the page, where the browser fills in between
  // poses and could go either way round.
  await settledView(page);
  await waitForControls(page);
  await page.locator(".sound-button").click();
  await page.locator(".dial-arm .arm-behind").waitFor({ state: "attached" });
  const { joints, turn } = await page.evaluate(() => {
    const arms = document.getAnimations().filter(({ effect }) => effect.target.matches(".arm-part"));
    const turns = arms.flatMap(({ effect }) => {
      const angles = effect.getKeyframes().map(({ transform }) => Number(/rotate\(([^r]+)rad/.exec(transform)[1]));
      return angles.slice(1).map((angle, index) => Math.abs(angle - angles[index]));
    });
    return { joints: arms.length, turn: Math.max(...turns) };
  });
  assert.equal(joints, 4);
  assert.ok(turn < 1, `the volume arm turns ${turn} radians in one pose`);
});

test("the claws hold the LCD by its edge without slipping", async (t) => {
  const page = await openDesk(t);
  await allowMoreTime(page);
  await installLcdPose(page);
  // Both hands hold it once it is caught, and before it is thrown.
  const holds = { "Screen only": [[2200, 2630]], "Show console": [[200, 330], [1255, 1295]] };
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const [name, times] of Object.entries(holds)) {
      await settledView(page);
      await page.getByRole("button", { name, exact: true }).first().click();
      await page.locator(".workshop").waitFor({ state: "attached" });
      const grips = await page.evaluate(async (spans) => {
        const moving = window.movingNow();
        const found = [];
        for (const [from, to] of spans) {
          for (let time = from; time <= to; time += 20) {
            for (const animation of moving) {
              animation.pause();
              animation.currentTime = time;
            }
            await window.twoFrames();
            const lcd = window.lcdPose(document.querySelector(".screen-frame"));
            // Where the middle of each rubber stop is, seen from the LCD.
            for (const { at } of window.drawingIn().stops()) {
              const [x, y] = [at[0] - lcd.x, at[1] - lcd.y];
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
    await page.locator(".workshop").waitFor({ state: "attached" });
    const rims = await page.evaluate(() => {
      const moving = window.movingNow();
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
    await settledView(page);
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
  await allowMoreTime(page);
  await resizeWindow(page, 1320, 900);
  // The console grows into the bigger window over a moment.
  await page.waitForFunction(() => {
    const now = document.querySelector(".screen-frame").getBoundingClientRect().width;
    const still = now === window.lastWidth;
    window.lastWidth = now;
    return still;
  }, null, { polling: 300 });
  const hold = (end) => page.evaluate((last) => {
    window.held = window.movingNow();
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
    await settledView(page);
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".workshop").waitFor({ state: "attached" });
    await hold(end);
    const moving = await surroundWidth(page);
    await page.evaluate(() => window.held.forEach((animation) => animation.finish()));
    // Its edges fall between pixels, which can be worth half a pixel each.
    assert.ok(Math.abs(moving - resting) < 1.5, `${name}: ${resting} pixels at rest and ${moving} in the scene`);
  }
});

test("the LCD rattles inside the console while the arms shake it", async (t) => {
  const page = await openDesk(t);
  await allowMoreTime(page);
  await installLcdPose(page);
  // The moments when the console is tilted furthest, or has just swung back.
  for (const [name, times] of [["Screen only", [385, 600]], ["Show console", [2440, 2610]]]) {
    await settledView(page);
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".workshop").waitFor({ state: "attached" });
    const tilts = await page.evaluate(async (moments) => {
      const moving = window.movingNow();
      const found = [];
      for (const time of moments) {
        for (const animation of moving) {
          animation.pause();
          animation.currentTime = time;
        }
        await window.twoFrames();
        const lcd = window.lcdPose(document.querySelector(".screen-frame")).angle * 180 / Math.PI;
        const { find, angleOf } = window.drawingIn();
        found.push(Math.abs(lcd - angleOf(find("back")[0].view) * 180 / Math.PI));
      }
      // One clock moves it and shapes its corners, the page's own, so it can't part from
      // the hole it shows through.
      const together = moving.some(({ effect }) => effect.target.matches(".screen-frame")
        && effect.getKeyframes().some((frame) => "transform" in frame && "borderRadius" in frame));
      for (const animation of moving) animation.finish();
      return { found, together };
    }, times);
    assert.ok(tilts.found.every((tilt) => tilt > 2 && tilt < 14), `${name}: ${tilts.found}`);
    assert.equal(tilts.together, true);
  }
});

test("every big part is carried by a claw with one jaw on each side of it", async (t) => {
  const page = await openDesk(t);
  await allowMoreTime(page);
  // [the part, the hand, from, to]
  const carried = {
    "Screen only": [
      ["lens", 0, 865, 1000], ["face", 1, 210, 1080], ["ribbon", 0, 1315, 1400], ["lcd", 1, 1255, 1510],
      ["front-board", 0, 1550, 1685], ["main-board", 1, 1730, 1865], ["back", 0, 1865, 2000],
    ],
    "Show console": [
      ["back", 0, 475, 720], ["main-board", 1, 605, 850], ["front-board", 0, 865, 1085], ["lcd", 1, 1255, 1650],
      ["ribbon", 0, 1470, 1585], ["face", 1, 1785, 2610], ["lens", 0, 1900, 2195],
    ],
  };
  for (const [name, holds] of Object.entries(carried)) {
    await settledView(page);
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".workshop").waitFor({ state: "attached" });
    const found = await page.evaluate(async (list) => {
      const moving = window.movingNow();
      const result = [];
      for (const [group, hand, from, to] of list) {
        const samples = [];
        for (let i = 0; i <= 6; i += 1) {
          for (const animation of moving) {
            animation.pause();
            // The arms are posed every 5 ms, and the claw starts to open at `to`.
            animation.currentTime = Math.round((from + (to - 5 - from) * i / 6) / 5) * 5;
          }
          await window.twoFrames();
          const { cards, hole, land, stops, angleOf, under } = window.drawingIn();
          const own = cards.filter((card) => card.hand === (hand ? 1 : -1));
          const [palm, jaw, rear] = ["palm", "jaw", "rear"].map((name) => own.find((card) => card.name === name));
          const near = ({ view }) => land(view, [0, 0])[2];
          const spot = group !== "lcd" && under(group, stops().find((stop) => stop.hand === palm.hand).at);
          samples.push({
            jaw: Math.abs(angleOf(jaw.view) - angleOf(palm.view)) * 180 / Math.PI % 360,
            // The LCD is on the page, seen through a hole as deep in the scene as it is.
            around: [spot ? spot.rear : near(hole)].every((back) => near(rear) < back && near(palm) > back),
            at: spot?.at,
          });
        }
        result.push({ group, samples });
      }
      for (const animation of moving) animation.finish();
      return result;
    }, holds);
    for (const { group, samples } of found) {
      const label = `${name}: ${group} ${JSON.stringify(samples)}`;
      assert.ok(samples.every(({ jaw }) => Math.min(jaw, 360 - jaw) < 1), `the claw stays shut on ${label}`);
      assert.ok(samples.every(({ around }) => around), `a jaw on each side of ${label}`);
      // The faceplate swings like a door, and the ribbon turns on one end.
      if (["lens", "front-board", "main-board", "back"].includes(group)) {
        const slip = Math.max(...samples.map(({ at }) => Math.hypot(at[0] - samples[0].at[0], at[1] - samples[0].at[1])));
        assert.ok(slip < 2, `the claw slips ${slip} on ${label}`);
      }
    }
  }
});

async function seatCartridge(page) {
  await (await addCart(page, { title: "ZOOM", program: PROGRAMS.flicker })).click();
  await page.locator('.desk-status[data-live="true"]').waitFor({ state: "attached", timeout: 20000 });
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
        const parts = document.querySelector(".workshop");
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

// How far the LCD is from the middle of its opening in the lens.
const installLensGap = (page) => page.evaluate(() => {
  window.lensGap = () => {
    const lcd = document.querySelector(".device-rig .screen-frame").getBoundingClientRect();
    return Math.abs(lcd.left + lcd.width / 2 - window.drawingIn().opening()[0]);
  };
});

test("resizing mid-zoom keeps the LCD in the lens in both directions", async (t) => {
  const page = await openDesk(t);
  await installLensGap(page);
  for (const [name, time, width] of [["Screen only", 0, 1080], ["Show console", 2730, 1280]]) {
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.locator(".workshop").waitFor({ state: "attached" });
    // Hold the parts together so a displaced screen can't be mistaken for the toss.
    await page.evaluate((at) => {
      window.moving = window.movingNow();
      for (const animation of window.moving) {
        animation.pause();
        animation.currentTime = at;
      }
    }, time);
    await page.setViewportSize({ width, height: 775 });
    await page.waitForFunction((w) => window.innerWidth === w && window.lensGap() < 2, width,
      { timeout: 2000 });
    const cover = await page.evaluate(() => {
      const { left, top, width: w, height } = document.querySelector(".workshop").getBoundingClientRect();
      return [left, top, w - window.innerWidth, height - window.innerHeight];
    });
    assert.ok(cover.every((off) => Math.abs(off) < 1), `${name}: the scene must stay as big as the window`);
    await page.evaluate(() => window.moving.forEach((animation) => animation.finish()));
    await settledView(page);
  }
});

test("the LCD stays in the console when full screen is pressed as a drawer slides", async (t) => {
  const page = await openDesk(t, { viewport: { width: 1280, height: 800 } });
  await installLensGap(page);
  // How far the LCD is from the middle of the shell's own LCD opening, as the parts appear.
  const gap = async (name) => {
    await page.evaluate((label) => {
      window.lcdGap = null;
      // A message arrives once the console has been drawn for this frame.
      const settled = new window.MessageChannel();
      const next = () => window.requestAnimationFrame(() => settled.port2.postMessage(null));
      // The shell is only the same shape around the LCD while its lens is on.
      const [first, last] = label === "Screen only" ? [0, 200] : [2280, 2350];
      let started = false, held = [];
      const look = () => {
        if (!document.querySelector(".workshop")) return started ? undefined : next();
        started = true;
        // The move's own clock, as a slow frame puts any other out of step with it.
        const time = window.movingNow()[0]?.currentTime ?? 0;
        if (time >= first && time <= last) {
          window.lcdGap = Math.max(window.lcdGap ?? 0, window.lensGap());
          for (const animation of held.splice(0)) animation.play();
        } else if (time > last && window.lcdGap === null) {
          // One slow frame can step right over it, so go back and hold still for the next.
          held = window.movingNow();
          for (const animation of held) {
            animation.pause();
            animation.currentTime = first;
          }
        }
        return next();
      };
      settled.port1.onmessage = look;
      look();
      document.querySelector(`[aria-label="${label}"]`).click();
    }, name);
    await page.locator(".workshop").waitFor({ state: "attached" });
    await settledView(page);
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
      await page.locator(".workshop").waitFor({ state: "attached" });
      await settledView(page);
      await waitForControls(page);
    }
    if (name === "Screen only") {
      await page.evaluate(() => document.querySelector('[aria-label="Screen only"]').click());
      await page.locator(".workshop").waitFor({ state: "attached" });
      await settledView(page);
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
  await page.locator(".workshop").waitFor({ state: "attached", timeout: 2500 });
  await page.locator('.topbar [aria-label="Show console"]:enabled').waitFor({ timeout: 7000 });
  await page.evaluate(() => window.slide.cancel());
  assert.equal(await page.locator(".workshop, #options-drawer.open").count(), 0);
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
  await page.waitForFunction(() => !document.querySelector(".workshop"));
  const { colours, bottom } = await page.evaluate(() => new Promise((resolve) => {
    // The colours that cover the most of it.
    const coloursOf = (cart) => {
      const canvas = cart.querySelector(".cart-view");
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      const counts = new Map();
      for (const pixel of new Uint32Array(data.buffer)) if (pixel >>> 24 === 255) counts.set(pixel, (counts.get(pixel) ?? 0) + 1);
      return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([pixel]) => pixel.toString(16));
    };
    const seated = coloursOf(document.querySelector(".device-rig .game-cartridge"));
    document.querySelector('.topbar [aria-label="Show console"]').click();
    // The copy that flies is the one that isn't part of the console.
    const flying = () => [...document.querySelectorAll(".console-parts > .game-cartridge")].at(0);
    let last;
    const sample = () => {
      const cart = flying();
      if (cart) last = { colours: last?.colours ?? [seated, coloursOf(cart)], bottom: cart.getBoundingClientRect().bottom };
      else if (last) return resolve(last);
      window.requestAnimationFrame(sample);
    };
    sample();
  }));
  assert.deepEqual(colours[1], colours[0], "it keeps its colours");
  assert.ok(bottom < 0, `no corner is left on the page at ${bottom}`);
});

test("the cartridge comes back from off the page, never from nowhere", async (t) => {
  for (const options of [undefined, { ...PHONE, viewport: { width: 390, height: 844 } }, { ...PHONE, viewport: { width: 844, height: 390 } }]) {
    const page = await openDesk(t, options);
    await seatCartridge(page);
    await page.evaluate(() => {
      // Once out, it must not be seen again until its way back in begins.
      window.strays = [];
      const watch = () => {
        window.requestAnimationFrame(watch);
        const cart = document.querySelector(".game-cartridge");
        if (document.querySelector(".workshop, .console-parts")) window.isOut = window.isAway;
        else if (window.isOut && cart) {
          const moves = document.getAnimations().filter(({ effect }) => effect.target === cart || cart.contains(effect.target));
          if (!moves.some(({ animationName }) => animationName === "cartridge-slide-in")) {
            const { width, bottom } = cart.getBoundingClientRect();
            if (width && bottom > 0 && window.getComputedStyle(cart).visibility === "visible") window.strays.push(bottom);
            return;
          }
          window.isOut = window.isAway = false;
          window.path = [];
          for (let time = 0; time <= 900; time += 20) {
            for (const move of moves) {
              move.pause();
              move.currentTime = time;
            }
            window.path.push(cart.getBoundingClientRect().bottom);
          }
          for (const move of moves) move.play();
        }
      };
      watch();
    });
    for (const name of ["Screen only", "Show console"]) {
      await page.evaluate(() => { window.isAway = true; window.path = null; });
      await page.getByRole("button", { name, exact: true }).first().click();
      await page.waitForFunction(() => window.path);
      const { path, strays } = await page.evaluate(() => ({ path: window.path, strays: window.strays }));
      assert.deepEqual(strays, [], `${name}: the cartridge shows before it flies in`);
      assert.ok(path[0] <= 0, `${name}: the cartridge starts ${path[0]}px down the page`);
      assert.ok(path.at(-1) > 0, `${name}: it never lands`);
      const leaps = path.slice(1).map((bottom, i) => Math.abs(bottom - path[i]));
      assert.ok(Math.max(...leaps) < 120, `${name}: the cartridge leaps ${Math.max(...leaps)}px in 20 ms`);
      await page.waitForFunction(() => !document.querySelector(".cartridge-inserting"));
    }
    await page.close();
  }
});

test("a console held sideways comes apart and goes back together too", async (t) => {
  const page = await openDesk(t, { viewport: { width: 844, height: 390 }, ...PHONE });
  for (const name of ["Screen only", "Show console"]) {
    const frames = await recordTeardown(page, name);
    const moving = frames.filter((frame) => frame.layers);
    assert.ok(moving.length > 10 && moving.every((frame) => frame.arms === 2), `${name}: ${moving.length} of ${frames.length} frames`);
    assert.equal(await page.locator(".workshop").count(), 0);
  }
  assert.equal(await page.locator(".solid-console").count(), 1);
});

// When the LCD is off the hands, or they are throwing it.
const IN_AIR = { "Screen only": [1395, 2200], "Show console": [330, 1255] };
for (const [form, options] of [["desk", {}], ["upright phone", { viewport: { width: 390, height: 844 }, ...PHONE }], ["sideways phone", { viewport: { width: 844, height: 390 }, ...PHONE }]]) {
  test(`no two parts go through each other as the arms work, ${form}`, async (t) => {
    for (const model of ["dmg", "cgb"]) {
      const page = await openDesk(t, options);
      await allowMoreTime(page);
      if (model === "cgb") {
        await page.getByLabel("Options", { exact: true }).click();
        await page.locator(".model-switch button:last-child").click();
        await page.locator(".device-rig .handheld.cgb").waitFor();
        await waitForControls(page);
        await page.keyboard.press("Escape");
      }
      await page.evaluate(installClipping);
      for (const name of ["Screen only", "Show console"]) {
        await settledView(page);
        await page.getByRole("button", { name, exact: true }).first().click();
        await page.locator(".workshop").waitFor({ state: "attached" });
        // The console whole, at the start of one move and the end of the other.
        await page.evaluate(async ([time, inAir]) => {
          for (const animation of window.movingNow()) {
            animation.pause();
            animation.currentTime = time;
          }
          await window.twoFrames();
          window.takeHome();
          window.inAir = inAir;
        }, [name === "Screen only" ? 0 : LENGTH - 1, IN_AIR[name]]);
        const poses = await stepThrough(page, (time) => ({ time, ...window.clippingNow(time > window.inAir[0] && time < window.inAir[1]) }), 20);
        const clips = poses.flatMap(({ time, pairs }) => pairs.map((pair) => `${time}: ${pair.parts}, ${pair.deep.toFixed(1)} deep at ${pair.at}`));
        assert.deepEqual(clips, [], `${model}, ${name}: parts go through each other`);
        assert.deepEqual(poses.flatMap(({ time, hands }) => hands.map((hand) => `${time}: ${hand}`)), [], `${model}, ${name}: a hand goes through a part`);
        assert.deepEqual(poses.flatMap(({ time, splits }) => splits.map((split) => `${time}: ${split}`)), [], `${model}, ${name}: a claw is cut in two`);
        assert.deepEqual(poses.flatMap(({ time, empty }) => empty.map((claw) => `${time}: ${claw}`)), [], `${model}, ${name}: a claw closes on nothing`);
        assert.deepEqual(poses.flatMap(({ time, swaps }) => swaps.map((swap) => `${time}: ${swap}`)), [], `${model}, ${name}: an arm jumps to the other side of a part it is over`);
        assert.deepEqual(poses.flatMap(({ time, covered }) => covered.map((part) => `${time}: ${part}`)), [], `${model}, ${name}: a loose part is cut off by another`);
        assert.deepEqual(poses.flatMap(({ time, pops }) => pops.map((part) => `${time}: ${part}`)), [], `${model}, ${name}: a part comes from nowhere, or changes its size`);
        assert.deepEqual([...new Set(poses.flatMap(({ cut }) => cut))], [], `${model}, ${name}: parts come too near to be drawn`);
      }
      await page.close();
    }
  });
}
