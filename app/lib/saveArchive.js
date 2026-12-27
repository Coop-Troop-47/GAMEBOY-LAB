import { GameBoy, isCartridgeRamSize, validCartridgeClock } from "./gameboy.js";
import { MAX_SLOTS, batteryKey, parseSaveKey, stateKey } from "./saveStore.js";
import { base64ToBytes, decodeStateValue } from "./stateCodec.js";

const SAVE_ARCHIVE_FORMAT = "gameboy-lab-save-archive";
const SAVE_ARCHIVE_VERSION = 1;

function assertRomKey(value) {
  if (
    typeof value !== "string"
    || value.length < 1
    || value.length > 512
    || /[\u0000-\u001f]/.test(value)
  ) {
    throw new Error("The backup contains an invalid cartridge identifier.");
  }
  return value;
}

function storageKeyForEntry(entry) {
  const romKey = assertRomKey(entry.romKey);
  if (entry.type === "battery") return batteryKey(romKey);
  if (
    entry.type === "state"
    && Number.isInteger(entry.slot)
    && entry.slot >= 0
    && entry.slot < MAX_SLOTS
  ) {
    return stateKey(romKey, entry.slot);
  }
  throw new Error("The backup contains an unknown save record.");
}

function batteryRamSize(ram, rtc) {
  if (rtc != null && !validCartridgeClock(rtc)) return null;
  try {
    const size = base64ToBytes(ram).length;
    return size > 0 || rtc != null ? size : null;
  } catch {
    return null;
  }
}

function stateRamSize(record) {
  try {
    const snapshot = decodeStateValue(record.state);
    if (!["dmg", "cgb"].includes(snapshot.model) || typeof snapshot.title !== "string"
      || !(snapshot.memory?.eram instanceof Uint8Array)
      || !isCartridgeRamSize(snapshot.memory.eram.length)) return null;
    // Use the core's own version and memory checks on a disposable machine.
    // Only the title and external RAM size would normally come from the ROM.
    const machine = new GameBoy(snapshot.model);
    machine.title = snapshot.title;
    machine.eram = snapshot.memory.eram;
    return machine.importState(snapshot) ? snapshot.memory.eram.length : null;
  } catch {
    return null;
  }
}

// With `measure`, also decodes the save and reports its cartridge RAM size.
function validateEntry(entry, measure = false) {
  if (!entry || typeof entry !== "object" || typeof entry.value !== "string") {
    throw new Error("The backup contains a damaged save record.");
  }
  // A truncated record might still decode to a smaller cartridge's valid RAM
  // size. Older backups have no length, so keep checking the payload below.
  if (entry.valueLength !== undefined && entry.valueLength !== entry.value.length) {
    throw new Error("The backup contains a save record with the wrong length.");
  }
  const storageKey = storageKeyForEntry(entry);
  let size;
  if (entry.type === "battery") {
    if (!entry.value) throw new Error("The backup contains an empty cartridge save.");
    // Older saves contain just the Base64 RAM, without a JSON wrapper.
    const { ram, rtc } = entry.value.startsWith("{") ? JSON.parse(entry.value) : { ram: entry.value };
    if (measure && typeof ram === "string") size = batteryRamSize(ram, rtc);
    if (typeof ram !== "string" || (measure && !isCartridgeRamSize(size))) {
      throw new Error("The backup contains invalid cartridge RAM or clock data.");
    }
  } else {
    const parsed = JSON.parse(entry.value);
    if (measure && parsed?.state) size = stateRamSize(parsed);
    if (
      !parsed
      || parsed.romKey !== entry.romKey
      || !parsed.state
      || !Number.isFinite(parsed.savedAt)
      || (measure && size == null)
    ) {
      throw new Error("The backup contains an incompatible save state.");
    }
  }
  return {
    type: entry.type,
    romKey: entry.romKey,
    ...(entry.type === "state" ? { slot: entry.slot } : {}),
    ...(typeof entry.title === "string" && entry.title ? { title: entry.title } : {}),
    value: entry.value,
    valueLength: entry.value.length,
    storageKey,
    size,
  };
}

function portable(entry) {
  const portableEntry = { ...entry };
  delete portableEntry.storageKey;
  delete portableEntry.size;
  return portableEntry;
}

export function collectSaveEntries(records, titleByRomKey = new Map()) {
  const entries = [];
  for (const [key, value] of records) {
    const parts = parseSaveKey(key);
    if (!parts) continue;
    entries.push(validateEntry({ ...parts, title: titleByRomKey.get(parts.romKey), value }));
  }
  return entries
    .sort((left, right) => left.storageKey.localeCompare(right.storageKey))
    .map(portable);
}

function summarizeSaveArchive(archive) {
  const batterySaves = archive.entries.filter((entry) => entry.type === "battery").length;
  const saveStates = archive.entries.filter((entry) => entry.type === "state").length;
  return {
    batterySaves,
    saveStates,
    games: new Set(archive.entries.map((entry) => entry.romKey)).size,
    records: archive.entries.length,
  };
}

const NAMED_SAVES = 3;

export function describeSkipped(skipped) {
  const names = skipped.slice(0, NAMED_SAVES).map(({ type, slot, title }) => (
    `${title || "Unknown game"} (${type === "state" ? `slot ${slot + 1}` : "cartridge save"})`
  ));
  const more = skipped.length - names.length;
  return names.join(", ") + (more ? ` and ${more} more` : "");
}

export function createSaveArchive(records, titleByRomKey = new Map()) {
  const archive = {
    format: SAVE_ARCHIVE_FORMAT,
    version: SAVE_ARCHIVE_VERSION,
    app: "GAMEBOY LAB",
    createdAt: new Date().toISOString(),
    entries: collectSaveEntries(records, titleByRomKey),
  };
  if (!archive.entries.length) throw new Error("There are no saves to back up yet.");
  return { archive, summary: summarizeSaveArchive(archive) };
}

// One unreadable save must not cost the player the rest. It is set aside with
// its reason. A file that is wrong as a whole is still refused.
function sortRestore(entries, installedSizes = new Map()) {
  if (!entries.length) throw new Error("The backup contains no saves.");
  if (entries.length > 10000) {
    throw new Error("That backup contains too many save records.");
  }
  const seen = new Set();
  const readable = [];
  const skipped = [];
  const skip = ({ type, romKey, slot, title }, storageKey, error) => skipped.push({
    type, romKey, slot, title: typeof title === "string" ? title : "", storageKey, error,
  });
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") throw new Error("The backup contains a damaged save record.");
    const storageKey = storageKeyForEntry(entry);
    if (seen.has(storageKey)) throw new Error("That backup contains duplicate save records.");
    seen.add(storageKey);
    try {
      readable.push(validateEntry(entry, true));
    } catch (error) {
      skip(entry, storageKey, error);
    }
  }
  // Without the game, nothing says which save is wrong when its sizes differ,
  // so all of that game's saves are set aside.
  const ramSizes = new Map(installedSizes);
  for (const { romKey, size } of readable) {
    if (installedSizes.has(romKey)) continue;
    ramSizes.set(romKey, !ramSizes.has(romKey) || ramSizes.get(romKey) === size ? size : null);
  }
  const incoming = readable.filter((entry) => {
    if (ramSizes.get(entry.romKey) === entry.size) return true;
    skip(entry, entry.storageKey, new Error("The backup contains invalid cartridge RAM for this game."));
    return false;
  });
  if (!incoming.length) throw skipped[0].error;
  return { incoming, skipped };
}

export function parseSaveArchive(text, ramSizes) {
  if (typeof text !== "string" || text.length > 256 * 1024 * 1024) {
    throw new Error("That backup file is too large or unreadable.");
  }
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    throw new Error("That is not a valid GAMEBOY LAB backup.");
  }
  if (
    input?.format !== SAVE_ARCHIVE_FORMAT
    || input.version !== SAVE_ARCHIVE_VERSION
    || !Array.isArray(input.entries)
  ) {
    throw new Error("That backup format or version is not supported.");
  }
  const { incoming, skipped } = sortRestore(input.entries, ramSizes);
  const archive = {
    format: SAVE_ARCHIVE_FORMAT,
    version: SAVE_ARCHIVE_VERSION,
    app: typeof input.app === "string" ? input.app : "GAMEBOY LAB",
    createdAt: typeof input.createdAt === "string" ? input.createdAt : "",
    entries: incoming.map(portable),
  };
  return {
    archive,
    skipped,
    summary: summarizeSaveArchive(archive),
  };
}

// `skipped` comes from parseSaveArchive. Where the backup had an unreadable
// save, the one already in this browser stays.
export async function replaceSaveArchive(store, archive, ramSizes, skipped = []) {
  const { incoming, skipped: damaged } = sortRestore(archive.entries, ramSizes);
  if (damaged.length) throw damaged[0].error;
  const keep = new Set(skipped.map(({ storageKey }) => storageKey));
  const kept = keep.size ? (await store.records()).filter(([key]) => keep.has(key)) : [];
  await store.replaceAll([...incoming.map((entry) => [entry.storageKey, entry.value]), ...kept]);
  return summarizeSaveArchive({ entries: incoming });
}
