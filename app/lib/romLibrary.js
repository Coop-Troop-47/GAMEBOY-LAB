import { cartPlastic } from "./cartPlastic.js";
import { cartridgeHasBattery, cartridgeRamSize, readRomTitle, unsupportedChip } from "./gameboy.js";
import { editsBetween, fileStem, readTitle, titleMatch } from "./gameTitles.js";

const DATABASE_NAME = "gbc-lab-library";
const DATABASE_VERSION = 1;
const ROM_STORE = "roms";
// Cataloguing waits on these calls, so a wedged IndexedDB must fail rather than hang.
const LIBRARY_TIMEOUT_MS = 10000;

function openLibraryDatabase(timeout = LIBRARY_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error("This browser does not provide IndexedDB."));
      return;
    }
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      callback(value);
    };
    const timer = timeout && globalThis.setTimeout(
      () => finish(reject, new Error("ROM library storage did not answer.")),
      timeout,
    );
    const request = globalThis.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onerror = () => finish(reject, request.error || new Error("Unable to open the ROM library."));
    request.onblocked = () => finish(reject, new Error("ROM library storage is blocked by another tab."));
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(ROM_STORE)) {
        const store = database.createObjectStore(ROM_STORE, { keyPath: "id" });
        store.createIndex("lastPlayedAt", "lastPlayedAt");
        store.createIndex("addedAt", "addedAt");
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      if (settled) {
        database.close();
        return;
      }
      finish(resolve, database);
    };
  });
}

async function runStore(mode, operation, onResult) {
  const timeout = LIBRARY_TIMEOUT_MS;
  const database = await openLibraryDatabase(timeout);
  try {
    return await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (callback, value) => {
        if (settled) return;
        settled = true;
        globalThis.clearTimeout(timer);
        callback(value);
      };
      const transaction = database.transaction(ROM_STORE, mode);
      const store = transaction.objectStore(ROM_STORE);
      const timer = timeout && globalThis.setTimeout(() => {
        try {
          transaction.abort();
        } catch {
          // The transaction may already have finished.
        }
        finish(reject, new Error("ROM library storage did not answer."));
      }, timeout);
      let request;
      let result;
      try {
        request = operation(store);
      } catch (error) {
        finish(reject, error);
        return;
      }
      request.onerror = () => finish(reject, request.error || new Error("ROM library operation failed."));
      request.onsuccess = () => {
        // Reading request.result after cursor.continue() throws. Consume it
        // once here, before the callback can advance the cursor.
        result = request.result;
        if (onResult) onResult(result, store);
      };
      transaction.oncomplete = () => finish(resolve, result);
      transaction.onerror = () => finish(reject, transaction.error || new Error("ROM library transaction failed."));
      transaction.onabort = () => finish(reject, transaction.error || new Error("ROM library transaction aborted."));
    });
  } finally {
    database.close();
  }
}

function normalizeStoredRom(record) {
  if (!record) return null;
  const rom = record.rom instanceof ArrayBuffer
    ? record.rom
    : record.rom?.buffer?.slice(
      record.rom.byteOffset,
      record.rom.byteOffset + record.rom.byteLength,
    );
  return { ...record, rom };
}

// Only the selected game needs its bytes in memory. Keep header information
// for save validation, chip warnings and sorting, even for older records.
export function librarySummary(record) {
  const { rom, ...metadata } = normalizeStoredRom(record);
  if (!rom) return null;
  const bytes = new Uint8Array(rom);
  return {
    ...metadata,
    plastic: cartPlastic(bytes),
    battery: metadata.battery ?? cartridgeHasBattery(bytes[0x147]),
    ramSize: bytes.length >= 0x150 ? cartridgeRamSize(bytes[0x147], bytes[0x149]) : metadata.ramSize,
    romSize: metadata.romSize || bytes.length,
    unsupported: unsupportedChip(bytes),
  };
}

export async function listLibraryRoms() {
  const records = [];
  // A cursor releases each buffer before reading the next. The v1 store
  // stays readable by older standalone builds without a migration.
  await runStore("readonly", (store) => store.openCursor(), (cursor) => {
    if (!cursor) return;
    const summary = librarySummary(cursor.value);
    if (summary) records.push(summary);
    cursor.continue();
  });
  return records;
}

// Refresh an old generated label in one transaction, preserving the ROM
// and any other fields changed since this tab opened.
export async function updateLibraryLabel(id, artwork) {
  await runStore("readwrite", (store) => store.get(id), (record, store) => {
    if (record?.artworkSource === "generated") store.put({ ...record, artwork });
  });
}

export async function getLibraryRom(id) {
  return normalizeStoredRom(await runStore("readonly", (store) => store.get(id)));
}

export async function putLibraryRom(record) {
  const stored = {
    ...record,
    rom: record.rom instanceof ArrayBuffer
      ? record.rom.slice(0)
      : record.rom.buffer.slice(
        record.rom.byteOffset,
        record.rom.byteOffset + record.rom.byteLength,
      ),
  };
  await runStore("readwrite", (store) => store.put(stored));
  return normalizeStoredRom(stored);
}

export const romSystem = (bytes) => bytes[0x143] & 0x80 ? "gbc" : "gb";

export function createLibraryRecord({ header, rom, ...details }) {
  const system = romSystem(rom);
  return {
    system,
    cartridgeKind: system,
    plastic: cartPlastic(rom),
    cgbOnly: Boolean(header.cgbOnly),
    mapper: header.mapper,
    battery: Boolean(header.battery),
    romSize: header.romSize || rom.byteLength,
    rom,
    builtIn: false,
    ...details,
  };
}

export async function removeLibraryRom(id) {
  await runStore("readwrite", (store) => store.delete(id));
}

function recordTitle(record) {
  return String(record?.title || record?.fileName || "");
}

function recordSize(record) {
  return Number(record?.romSize || record?.rom?.byteLength || 0);
}

function recordRecency(record) {
  return Number(record?.lastPlayedAt || record?.addedAt || 0);
}

export function sortLibraryRecords(records, mode = "recent", activeId = "") {
  const compareTitle = (left, right) => recordTitle(left).localeCompare(
    recordTitle(right),
    undefined,
    { numeric: true, sensitivity: "base" },
  );
  const compareMode = {
    alphabetic: compareTitle,
    size: (left, right) => (
      recordSize(right) - recordSize(left)
      || compareTitle(left, right)
    ),
    recent: (left, right) => (
      recordRecency(right) - recordRecency(left)
      || compareTitle(left, right)
    ),
  }[mode] || compareTitle;

  return [...records].sort((left, right) => {
    const leftActive = Boolean(activeId) && left.id === activeId;
    const rightActive = Boolean(activeId) && right.id === activeId;
    if (leftActive !== rightActive) return leftActive ? -1 : 1;
    return compareMode(left, right) || String(left.id).localeCompare(String(right.id));
  });
}

// Existing save and library IDs include this hash. Build-time and imported
// cartridges must keep exactly the same byte stride and formatting.
export function hashBytes(bytes, stride = 257) {
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i += stride) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function sameRom(left, right) {
  const [a, b] = [new Uint8Array(left), new Uint8Array(right)];
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

// The ID a cartridge's saves and library entry are stored under. It samples the
// ROM, so two games can share one. The second of them gets a longer ID that
// covers every byte. Every other game keeps the short one, which is the ID in
// existing saves and backup files.
// findRom(id) resolves to stored ROM bytes and hasSaves(id) says if any exist.
export async function identifyRom(bytes, { findRom, hasSaves }) {
  const sampled = `${bytes.length}:${hashBytes(bytes)}`;
  const full = `${sampled}-${hashBytes(bytes, 1)}`;
  const stored = await findRom(sampled);
  if (stored) return sameRom(stored, bytes) ? sampled : full;
  return hasSaves(full) || await findRom(full) ? full : sampled;
}

function normalizeTitleLookup(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function cleanDumpTitle(value) {
  return fileStem(value || "Untitled")
    .replace(/\[[^\]]*]/g, " ")
    .replace(
      /\([^)]*(?:usa|europe|world|japan|australia|france|germany|italy|spain|korea|china|taiwan|\ben\b|\bfr\b|\bde\b|\bes\b|\bit\b|rev(?:ision)?|beta|proto(?:type)?|demo|virtual console|sgb enhanced|gb compatible|game boy compatible|switch online)[^)]*\)/gi,
      " ",
    )
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readableTitle(value) {
  const title = String(value || "").trim();
  if (!title) return "Untitled";
  if (title === title.toUpperCase() || title === title.toLowerCase()) {
    return title
      .toLowerCase()
      .replace(/(^|[\s:–—-])([a-z])/g, (_, lead, letter) => `${lead}${letter.toUpperCase()}`)
      .replace(/\bIi\b/g, "II")
      .replace(/\bIii\b/g, "III")
      .replace(/\bIv\b/g, "IV")
      .replace(/\bDx\b/g, "DX")
      .replace(/\bGbc\b/g, "GBC");
  }
  return title;
}

// The share of letters that differ, from 0 to 1.
function keyDistance(a, b) {
  return a && b ? editsBetween(a, b) / Math.max(a.length, b.length) : 1;
}

export function identifyRomTitle({ bytes, fileName, knownTitles = [] }) {
  const headerTitle = readRomTitle(bytes);
  const fileTitle = cleanDumpTitle(fileName);
  const fileKey = normalizeTitleLookup(fileTitle);
  const headerKey = normalizeTitleLookup(headerTitle);
  const fileWords = fileTitle.split(/\s+/).filter(Boolean);
  const genericFileName = (
    /^(?:game|rom|untitled|gameboy|gb|gbc)(?:\s+(?:copy|\d+))*$/i.test(fileTitle)
    || /^[a-f0-9]{12,}$/i.test(fileTitle)
  );
  const descriptiveFileName = (
    !genericFileName
    && fileKey.length >= 3
    && (fileWords.length >= 2 || fileKey.length >= 7)
  );
  const candidates = [fileTitle, headerTitle]
    .map((value) => value.trim())
    .filter((value) => value && normalizeTitleLookup(value) !== "untitled");
  const catalogueCandidates = descriptiveFileName ? [fileTitle] : candidates;
  // Use the name the library already has for this game, but not a similar one's.
  const known = catalogueCandidates
    .map((candidate) => readTitle(candidate))
    .map((wanted) => knownTitles.find((title) => titleMatch(wanted, readTitle(title)) === 1))
    .find(Boolean);
  if (known) return known;

  if (
    descriptiveFileName
    && (
      !headerKey
      || fileWords.length >= 2
      || fileKey.includes(headerKey)
      || headerKey.includes(fileKey)
      || keyDistance(fileKey, headerKey) <= 0.45
    )
  ) {
    return readableTitle(fileTitle);
  }
  return readableTitle(headerTitle);
}
