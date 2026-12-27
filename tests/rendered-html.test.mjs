import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { Buffer } from "node:buffer";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

// Only what the built file must or must not contain. How the app looks and
// behaves is checked in a real browser, under tests/browser.

const htmlUrl = new URL("../dist/gbc-lab.html", import.meta.url);
const romRootUrl = new URL("../SELECT_ROMS/", import.meta.url);

test("builds the complete emulator as the only self-contained build output", async () => {
  assert.deepEqual(await readdir(new URL("../dist/", import.meta.url)), ["gbc-lab.html"]);
  const html = await readFile(htmlUrl, "utf8");
  const romFiles = (existsSync(romRootUrl) ? await readdir(romRootUrl) : [])
    .filter((fileName) => /\.(gb|gbc)$/i.test(fileName))
    .sort((left, right) => left.localeCompare(right));
  const original = new URL("../public/gbc-lab.html", import.meta.url);
  if (!romFiles.length && existsSync(original)) {
    const fingerprints = (source, rom) => Array.from(source.matchAll(rom),
      ([, data]) => createHash("sha256").update(data, "base64").digest("hex")).sort();
    const previous = await readFile(original, "utf8");
    const expected = fingerprints(previous, /romBase64:`([^`]+)`/g);
    assert.equal(expected.length, (previous.match(/romBase64:/g) ?? []).length);
    assert.deepEqual(fingerprints(html, /id="library-rom-\d+">([^<]+)</g), expected);
  } else {
    assert.equal((html.match(/id="library-rom-\d+"/g) ?? []).length, romFiles.length);
  }
  for (const fileName of romFiles) {
    const romBase64 = Buffer.from(
      await readFile(new URL(encodeURIComponent(fileName), romRootUrl)),
    ).toString("base64");
    const artworkName = fileName.replace(/\.(gb|gbc)$/i, ".png");
    assert.ok(html.includes(romBase64), `${fileName} was not embedded`);
    if (!existsSync(new URL(`artwork/${encodeURIComponent(artworkName)}`, romRootUrl))) continue;
    const artworkBase64 = Buffer.from(
      await readFile(new URL(`artwork/${encodeURIComponent(artworkName)}`, romRootUrl)),
    ).toString("base64");
    assert.ok(html.includes(artworkBase64), `${artworkName} was not embedded`);
  }
  assert.match(html, /<title>GAMEBOY LAB — Browser Game Boy Emulator<\/title>/i);
  assert.doesNotMatch(html, /<script[^>]+\bsrc=/i);
  assert.doesNotMatch(html, /<link[^>]+\brel=["']stylesheet["']/i);
});

test("motion always plays, whatever the system prefers", async () => {
  assert.doesNotMatch(await readFile(htmlUrl, "utf8"), /prefers-reduced-motion/i);
});

test("keeps the project local and free of deployment dependencies", async () => {
  const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const installed = { ...packageJson.dependencies, ...packageJson.devDependencies };
  for (const dependency of [
    "@cloudflare/vite-plugin",
    "drizzle-orm",
    "drizzle-kit",
    "next",
    "vinext",
    "wrangler",
  ]) {
    assert.equal(installed[dependency], undefined);
  }
  assert.equal(packageJson.scripts.deploy, undefined);
  assert.equal(packageJson.scripts.start, undefined);
});

test("a shared colour is written once, in colours.css", async () => {
  const folder = new URL("../app/", import.meta.url);
  const palette = await readFile(new URL("colours.css", folder), "utf8");
  const shared = palette.match(/:root \{[^}]*\}/)[0].match(/#[0-9a-f]+/g);
  assert.ok(shared.length > 10);
  for (const name of (await readdir(folder)).filter((file) => file.endsWith(".css") && file !== "colours.css")) {
    const codes = (await readFile(new URL(name, folder), "utf8")).toLowerCase().match(/#[0-9a-f]{3,8}\b/g) ?? [];
    assert.deepEqual(codes.filter((code) => shared.includes(code)), [], name);
  }
});
