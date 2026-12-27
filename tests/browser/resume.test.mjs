import assert from "node:assert/strict";
import test from "node:test";
import { closeRing } from "./helpers.mjs";
import {
  ejectGame, insertGame, openDesk, playing, recordSwap, savedRecords, waitForControls
} from "./helpers.mjs";

const resumePoints = async (page) =>
  (await savedRecords(page)).filter(([key]) => key.startsWith("gbc-lab-resume:")).map(([, value]) => JSON.parse(value));

test("an ejected game offers its place back, and either answer works from the console", async (t) => {
  const page = await openDesk(t);
  if (!(await insertGame(page, "Donkey Kong"))) return t.skip("Local cartridge unavailable");
  await playing(page);
  await ejectGame(page);
  const [left] = await resumePoints(page);
  assert.equal(left.model, "dmg");

  await insertGame(page, "Donkey Kong");
  const menu = page.locator(".resume-choice");
  await menu.waitFor({ timeout: 20000 });
  assert.equal(await page.locator(".resume-choice [data-chosen=true]").getAttribute("aria-label"), "Resume where you left off");
  // The question waits. Leaving it unanswered keeps the same place.
  await ejectGame(page);
  assert.equal((await resumePoints(page))[0].savedAt, left.savedAt);

  await insertGame(page, "Donkey Kong");
  await menu.waitFor({ timeout: 20000 });
  await waitForControls(page);
  await page.keyboard.press("ArrowDown");
  await page.locator(".resume-choice [data-chosen=true][aria-label='Power on']").waitFor({ state: "attached" });
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("KeyX");
  await playing(page);
  await page.locator('.desk-status[data-live="true"]').waitFor();
  // Play on for a moment, or a quick eject can land on the same frame.
  await page.waitForTimeout(500);
  await ejectGame(page);
  const [later] = await resumePoints(page);
  assert.ok(later.savedAt > left.savedAt);
  assert.ok(later.state.scalars.frameNumber > left.state.scalars.frameNumber, "time carried on");

  await insertGame(page, "Donkey Kong");
  await menu.waitFor({ timeout: 20000 });
  await waitForControls(page);
  await page.getByRole("button", { name: "Power on" }).click();
  await page.locator("main > .visually-hidden").filter({ hasText: "DMG BIOS running" }).waitFor({ state: "attached" });
  // Closing during the start-up sequence must not replace the place either.
  await page.evaluate(() => window.dispatchEvent(new window.Event("pagehide")));
  assert.equal((await resumePoints(page))[0].savedAt, later.savedAt);
});

test("a game resumes on the console it was left on after the page reopens", async (t) => {
  const page = await openDesk(t);
  if (!(await insertGame(page, "Donkey Kong"))) return t.skip("Local cartridge unavailable");
  await playing(page);
  await recordSwap(page, "cgb");
  await playing(page, "GBC");
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await page.locator(".idle-open").waitFor();
  assert.equal((await resumePoints(page))[0].model, "cgb");
  await page.locator(".handheld.dmg").waitFor();
  await insertGame(page, "Donkey Kong");
  await page.locator(".resume-choice").waitFor({ timeout: 20000 });
  await waitForControls(page);
  // Changing the console by hand asks nothing and keeps the question open.
  await page.getByLabel("Options", { exact: true }).click();
  await page.locator(".model-switch button:last-child").click();
  await page.locator(".handheld.cgb").waitFor();
  assert.equal(await page.getByRole("alertdialog").count(), 0);
  await waitForControls(page);
  await page.locator(".model-switch button:first-child").click();
  await page.locator(".handheld.dmg").waitFor();
  await waitForControls(page);
  await page.locator("#options-drawer .drawer-heading button").click();
  await waitForControls(page);
  await page.locator(".resume-choice").waitFor();
  await page.getByRole("button", { name: "Resume where you left off" }).click();
  await page.locator(".handheld.cgb").waitFor();
  await playing(page, "GBC");
  assert.equal(await page.locator(".resume-choice").count(), 0);
});

test("turning off the resume offer powers every game on and keeps no place", async (t) => {
  const page = await openDesk(t);
  if (!(await insertGame(page, "Donkey Kong"))) return t.skip("Local cartridge unavailable");
  await playing(page);
  await ejectGame(page);
  const [left] = await resumePoints(page);
  await page.getByLabel("Emulation", { exact: true }).click();
  const toggle = page.getByRole("button", { name: "Offer to resume games" });
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  await toggle.click();
  await page.locator("#emulation-drawer .drawer-heading button").click();
  await waitForControls(page);
  await insertGame(page, "Donkey Kong");
  await playing(page);
  assert.equal(await page.locator(".resume-choice").count(), 0);
  await waitForControls(page);
  await page.locator(".cartridge-hover-target").click();
  await page.getByLabel("Hold for 1 second to eject cartridge. Unsaved progress will be lost.").waitFor();
  await closeRing(page);
  await ejectGame(page);
  assert.equal((await resumePoints(page))[0].savedAt, left.savedAt);
});
