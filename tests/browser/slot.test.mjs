import assert from "node:assert/strict";
import test from "node:test";
import { addCart, ejectGame, openDesk, openRing, openMenu, playCart, playing, waitForControls } from "./helpers.mjs";

// A real cartridge can't turn in its slot. Every frame, each cartridge drawn on the page
// is read for how far round and over it is, and whether any of it is below the slot's
// mouth. While it is, neither may change.
async function watch(page) {
  await page.evaluate(() => {
    const frame = document.querySelector(".screen-frame");
    const last = new Map();
    const seen = window.slot = { turned: [], inside: 0, clear: 0, stopped: false };
    // How far the element and what holds it lean, in degrees.
    const roll = (node) => {
      let total = 0;
      for (let at = node; at && at !== document.body; at = at.parentElement) {
        const { transform, rotate } = window.getComputedStyle(at);
        const m = new window.DOMMatrix(transform === "none" ? undefined : transform);
        // Only flat moves lean. A turned ring cartridge is read from its own numbers.
        if (m.is2D) total += Math.atan2(m.b, m.a) * 180 / Math.PI;
        total += parseFloat(rotate) || 0;
      }
      return total;
    };
    // Where the mouth of the slot is: the top of the case, or of the screen standing alone.
    const mouth = () => {
      const alone = document.querySelector(".screen-only");
      return (alone ? frame : document.querySelector(".device-rig .handheld")).getBoundingClientRect();
    };
    let resting = mouth();
    const read = () => {
      const now = mouth();
      // The take-apart hides the case and draws its pieces, so the last place it stood counts.
      const hidden = window.getComputedStyle(document.querySelector(".device-rig .handheld")).visibility === "hidden";
      // During a change of console the slot the cartridge came out of is on the one leaving.
      // The new one is no slot until it has landed.
      const leaving = document.querySelector(".console-swap-shell .handheld");
      const swapping = document.querySelector(".device-rig").dataset.swapping;
      const slot = leaving?.getBoundingClientRect() ?? (hidden || swapping ? resting : (resting = now));
      for (const node of document.querySelectorAll(".game-cartridge, .ring-cart[data-hero]")) {
        const style = window.getComputedStyle(node);
        const box = node.getBoundingClientRect();
        if (style.visibility === "hidden" || style.opacity === "0" || !box.width) continue;
        const ring = node.classList.contains("ring-cart");
        const spin = ring ? /rotateZ\((.+?)deg\) rotateX\((.+?)deg\) rotateY\((.+?)deg\)/.exec(node.style.transform) : null;
        const pose = ring
          ? (spin ? [Number(spin[3]), Number(spin[1]), Number(spin[2])] : null)
          : [Number(node.dataset.yaw), roll(node), 0];
        if (!pose) continue;
        const middle = box.left + box.width / 2;
        const inside = box.bottom > slot.top + 2 && box.top < slot.top && middle > slot.left && middle < slot.right;
        seen[inside ? "inside" : "clear"] += 1;
        const before = last.get(node);
        // Half a degree is the lean coming off a cartridge that was being pointed at.
        if (inside && before?.inside && pose.some((value, i) => Math.abs(value - before.pose[i]) > 0.6)) {
          seen.turned.push({ ring, from: before.pose.map(Math.round), to: pose.map(Math.round), depth: Math.round(box.bottom - slot.top) });
        }
        last.set(node, { inside, pose });
      }
      next();
    };
    // Read once every other frame callback has had its turn, as that is what gets painted.
    const next = () => window.requestAnimationFrame(() => window.setTimeout(() => {
      if (!seen.stopped) read();
    }));
    read();
  });
}

async function still(page, what) {
  const seen = await page.evaluate(() => {
    window.slot.stopped = true;
    return window.slot;
  });
  assert.ok(seen.inside > 0, `${what}: the cartridge was watched in its slot`);
  assert.deepEqual(seen.turned.slice(0, 5), [], `${what}: it turned while in the slot`);
}

const settle = (page) => page.waitForTimeout(1200);

for (const [name, model, cgb] of [["Game Boy", "DMG", 0], ["Game Boy Color", "GBC", 0xc0]]) {
  test(`no ${name} cartridge turns while any of it is in the slot`, async (t) => {
    const page = await openDesk(t);
    const first = { title: "FIRSTGAME", type: 3, ram: 2, cgb };
    const second = { title: "SECONDGAME", type: 3, ram: 2, cgb };

    const entry = await addCart(page, first);
    await watch(page);
    await entry.click();
    await playing(page, model);
    await waitForControls(page);
    await settle(page);
    await still(page, "picked from the library");

    await watch(page);
    await openRing(page);
    await settle(page);
    await page.keyboard.press("Escape");
    await page.locator(".device-rig[data-inspecting]").waitFor({ state: "detached" });
    await settle(page);
    await still(page, "out to the save ring and back");

    await watch(page);
    await ejectGame(page);
    await settle(page);
    await still(page, "ejected");

    await playCart(page, second, model);
    await settle(page);
    const other = await addCart(page, { ...first, title: "THIRDGAME" });
    await watch(page);
    // With a game in, another is picked by holding it.
    await other.click({ delay: 1100 });
    await playing(page, model);
    await waitForControls(page);
    await settle(page);
    await still(page, "swapped for another game");

    await watch(page);
    await page.getByRole("button", { name: "Screen only", exact: true }).first().click();
    await page.waitForTimeout(6000);
    await still(page, "taken apart for the big screen");

    await watch(page);
    await page.getByRole("button", { name: "Show console", exact: true }).first().click();
    await page.waitForTimeout(6000);
    await still(page, "rebuilt");

    await openMenu(page, "Options");
    await watch(page);
    await page.locator(".model-switch button").nth(model === "DMG" ? 1 : 0).click();
    const confirm = page.getByRole("alertdialog").locator("button").last();
    if (await confirm.count()) await confirm.click();
    await page.waitForTimeout(3000);
    await still(page, "moved to the other console");
  });
}
