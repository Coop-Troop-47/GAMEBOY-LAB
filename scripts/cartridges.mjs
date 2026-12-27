import { Buffer } from "node:buffer";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The original private build stores the library as data in an inline script.
// Read its literal fields only. Never execute the archive or write out ROMs.
function archivedLibrary(originalBuild) {
  const html = readFileSync(originalBuild, "utf8");
  const records = new Map();
  const entry = /fileName:`([^`/\\]+?\.gbc?)`,[^{}]{0,512}?romSize:(\d+),romBase64:`([A-Za-z0-9+/=]+)`/gi;
  for (const [, name, size, data] of html.matchAll(entry)) {
    const bytes = Buffer.from(data, "base64");
    if (bytes.length !== Number(size) || records.has(name)) {
      throw new Error(`Invalid or duplicate cartridge in original build: ${name}`);
    }
    records.set(name, bytes);
  }
  if (records.size !== (html.match(/romBase64:/g) ?? []).length) {
    throw new Error("Unrecognized library format in public/gbc-lab.html. Supply cartridges in SELECT_ROMS.");
  }
  return records;
}

// A loose library replaces the archive as a unit. A partial local selection
// must never silently pick up extra games from the original build.
export function openCartridges(root = fileURLToPath(new URL("../", import.meta.url))) {
  const directory = join(root, "SELECT_ROMS");
  const original = join(root, "public", "gbc-lab.html");
  const local = existsSync(directory)
    ? readdirSync(directory).filter(name => /\.gbc?$/i.test(name))
    : [];
  const archive = !local.length && existsSync(original) ? archivedLibrary(original) : null;
  const names = archive ? Array.from(archive.keys()) : local;
  return {
    names: names.sort((a, b) => a.localeCompare(b)),
    source: archive ? original : null,
    read(name) {
      if (!names.includes(name)) throw new Error(`Unknown cartridge: ${name}`);
      return archive ? archive.get(name) : readFileSync(join(directory, name));
    },
  };
}

// An explicitly supplied path outside the library must always resolve as-is.
let fixtures;
export function readCartridge(path) {
  if (existsSync(path) || dirname(resolve(path)) !== resolve("SELECT_ROMS")) return readFileSync(path);
  fixtures ??= openCartridges(resolve("."));
  return fixtures.read(basename(path));
}
