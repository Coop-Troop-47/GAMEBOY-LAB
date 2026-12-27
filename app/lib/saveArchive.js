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

function validateEntry(entry, ramSizes) {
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
    if (ramSizes && typeof ram === "string") size = batteryRamSize(ram, rtc);
    if (typeof ram !== "string" || (ramSizes && !isCartridgeRamSize(size))) {
      throw new Error("The backup contains invalid cartridge RAM or clock data.");
    }
  } else {
    const parsed = JSON.parse(entry.value);
    if (ramSizes && parsed?.state) size = stateRamSize(parsed);
    if (
      !parsed
      || parsed.romKey !== entry.romKey
      || !parsed.state
      || !Number.isFinite(parsed.savedAt)
      || (ramSizes && size == null)
    ) {
      throw new Error("The backup contains an incompatible save state.");
    }
  }
  if (ramSizes) {
    // Even before a ROM is installed, all slots and its battery save have
    // to agree on the size of that cartridge's RAM.
    if (ramSizes.has(entry.romKey) && ramSizes.get(entry.romKey) !== size) {
      throw new Error("The backup contains invalid cartridge RAM for this game.");
    }
    ramSizes.set(entry.romKey, size);
  }
  return {
    type: entry.type,
    romKey: entry.romKey,
    ...(entry.type === "state" ? { slot: entry.slot } : {}),
    ...(typeof entry.title === "string" && entry.title ? { title: entry.title } : {}),
    value: entry.value,
    valueLength: entry.value.length,
    storageKey,
  };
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
    .map((entry) => {
      const portableEntry = { ...entry };
      delete portableEntry.storageKey;
      return portableEntry;
    });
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

function validateRestore(entries, installedSizes) {
  if (!entries.length) throw new Error("The backup contains no saves.");
  if (entries.length > 10000) {
    throw new Error("That backup contains too many save records.");
  }
  const ramSizes = new Map(installedSizes);
  const seen = new Set();
  return entries.map((entry) => {
    const validated = validateEntry(entry, ramSizes);
    if (seen.has(validated.storageKey)) {
      throw new Error("That backup contains duplicate save records.");
    }
    seen.add(validated.storageKey);
    return validated;
  });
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
  const entries = validateRestore(input.entries, ramSizes).map((validated) => {
    const portableEntry = { ...validated };
    delete portableEntry.storageKey;
    return portableEntry;
  });
  const archive = {
    format: SAVE_ARCHIVE_FORMAT,
    version: SAVE_ARCHIVE_VERSION,
    app: typeof input.app === "string" ? input.app : "GAMEBOY LAB",
    createdAt: typeof input.createdAt === "string" ? input.createdAt : "",
    entries,
  };
  return {
    archive,
    summary: summarizeSaveArchive(archive),
  };
}

export async function replaceSaveArchive(store, archive, ramSizes) {
  const incoming = validateRestore(archive.entries, ramSizes);
  await store.replaceAll(incoming.map((entry) => [entry.storageKey, entry.value]));
  return summarizeSaveArchive({ entries: incoming });
}
