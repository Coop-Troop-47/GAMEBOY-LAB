// Cartridge saves and save states live in IndexedDB. Older builds kept them in
// localStorage, which browsers cap at about 5 MB. Those records are copied
// across once. The old save states stay where they were as a backup.
const BATTERY_PREFIX = "gbc-lab-save:";
const STATE_PREFIX = "gbc-lab-state:";
// Not a save the player made, so backups and the panels leave it out.
const RESUME_PREFIX = "gbc-lab-resume:";
const DEFAULT_SLOTS = 3;
export const MAX_SLOTS = 10;

const DATABASE_NAME = "gbc-lab-saves";
const DATABASE_VERSION = 1;
// "data" holds the full JSON text of each save and "meta" what the panels show,
// so opening the app never reads megabytes of snapshots. "legacy" remembers the
// localStorage copy last seen for each key.
const STORES = ["data", "meta", "legacy"];
// Every transaction has a deadline. A full restore can write hundreds of MB.
const WRITE_LIMIT = 4000;
const RESTORE_LIMIT = 30000;
// Opening the library and inserting a cartridge both await save storage.
const READ_LIMIT = 10000;

export const batteryKey = (romKey) => `${BATTERY_PREFIX}${romKey}`;
export const stateKey = (romKey, slot) => `${STATE_PREFIX}${romKey}:${slot}`;

export function parseSaveKey(key) {
  if (key?.startsWith(BATTERY_PREFIX)) {
    return { type: "battery", romKey: key.slice(BATTERY_PREFIX.length) };
  }
  if (!key?.startsWith(STATE_PREFIX)) return null;
  const suffix = key.slice(STATE_PREFIX.length);
  const separator = suffix.lastIndexOf(":");
  const slot = Number(suffix.slice(separator + 1));
  if (separator < 1 || !Number.isInteger(slot) || slot < 0 || slot >= MAX_SLOTS) return null;
  return { type: "state", romKey: suffix.slice(0, separator), slot };
}

// Returns null for a damaged state, so it cannot hide its neighbours.
function describeSave(key, value) {
  const parts = parseSaveKey(key);
  if (!parts || typeof value !== "string" || !value) return null;
  if (parts.type === "battery") return parts;
  try {
    const saved = JSON.parse(value);
    if (!saved?.state || saved.romKey !== parts.romKey) return null;
    const { savedAt, model, title, preview } = saved;
    return { ...parts, savedAt, model, title, preview: typeof preview === "string" ? preview : "" };
  } catch {
    return null;
  }
}

function fingerprint(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return `${text.length}:${hash >>> 0}`;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Unable to read stored saves."));
  });
}

export class SaveStore {
  constructor(environment = globalThis) {
    this.environment = environment;
    this.connection = null;
    this.usesDatabase = false;
    this.opening = null;
    this.connecting = null;
    this.meta = new Map();
    // Cartridge saves of the games played in this visit, readable without
    // waiting, plus any save that IndexedDB has not accepted yet.
    this.batteries = new Map();
    this.pending = new Map();
    this.importFailed = false;
  }

  // Access itself can throw when a browser blocks storage.
  get local() {
    try {
      return this.environment.localStorage ?? null;
    } catch {
      return null;
    }
  }

  readLocal(key) {
    try {
      return this.local?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  writeLocal(key, value) {
    if (!this.local) throw new Error("Browser storage is unavailable.");
    this.local.setItem(key, value);
  }

  localKeys() {
    const keys = [];
    try {
      for (let i = 0; i < this.local.length; i += 1) {
        if (parseSaveKey(this.local.key(i))) keys.push(this.local.key(i));
      }
    } catch {
      // Storage may be unavailable in private browsing.
    }
    return keys;
  }

  open() {
    this.opening ??= this.start();
    return this.opening;
  }

  async start() {
    try {
      await this.connect();
      await this.refreshMeta();
    } catch {
      // Without IndexedDB, saves keep working from localStorage as before.
      this.dropConnection();
      this.usesDatabase = false;
      this.meta.clear();
      this.localKeys().forEach((key) => this.describeLocal(key));
      return;
    }
    await this.importLocal();
  }

  describeLocal(key) {
    const meta = describeSave(key, this.readLocal(key));
    if (meta) this.meta.set(key, meta);
    else this.meta.delete(key);
  }

  connect() {
    if (this.connecting) return this.connecting;
    this.connecting = new Promise((resolve, reject) => {
      const { indexedDB } = this.environment;
      if (!indexedDB) throw new Error("This browser does not provide IndexedDB.");
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      let expired = false;
      const fail = (error) => {
        expired = true;
        globalThis.clearTimeout(timer);
        reject(error);
      };
      const timer = globalThis.setTimeout(() => fail(new Error("Save storage did not answer.")), READ_LIMIT);
      request.onerror = () => fail(request.error || new Error("Unable to open the save storage."));
      request.onblocked = () => fail(new Error("Save storage is blocked by another tab."));
      request.onupgradeneeded = () => STORES.forEach((name) => request.result.createObjectStore(name));
      request.onsuccess = () => {
        const database = request.result;
        // An open request can't be cancelled. A late result must not silently
        // switch a session back from localStorage, or replace a newer connection.
        if (expired) return database.close();
        globalThis.clearTimeout(timer);
        // The browser can close the connection, for example after clearing site data.
        const disconnected = () => {
          if (this.connection === database) this.connection = null;
        };
        database.onclose = disconnected;
        database.onversionchange = () => {
          database.close();
          disconnected();
        };
        this.usesDatabase = true;
        this.connection = database;
        resolve(database);
      };
    }).finally(() => { this.connecting = null; });
    return this.connecting;
  }

  dropConnection() {
    const { connection } = this;
    this.connection = null;
    try {
      connection?.close();
    } catch {
      // It was closed already.
    }
  }

  // Runs one all-or-nothing change and resolves only after it is committed.
  // With a live connection the transaction starts immediately, which matters
  // when the page is closing. A silent connection cannot hold a menu open forever.
  transact(mode, operation, { limit = mode === "readonly" ? READ_LIMIT : WRITE_LIMIT, retried = false } = {}) {
    const reconnect = () => this.connect().then(() => this.transact(mode, operation, { limit, retried: true }));
    const connection = this.connection;
    if (!connection) return retried ? Promise.reject(new Error("Save storage disconnected.")) : reconnect();
    let transaction;
    try {
      transaction = connection.transaction(STORES, mode, { durability: "strict" });
    } catch (error) {
      // A browser can drop the connection without saying so, for example while
      // the computer sleeps. Every later save and game would fail with it.
      this.dropConnection();
      return retried ? Promise.reject(error) : reconnect();
    }
    return new Promise((resolve, reject) => {
      const timer = globalThis.setTimeout(() => {
        reject(new Error("The browser did not answer."));
        try {
          transaction.abort();
        } catch {
          // A transaction already committing cannot be cancelled.
        }
        if (this.connection === connection) this.dropConnection();
      }, limit);
      const [data, meta, legacy] = STORES.map((name) => transaction.objectStore(name));
      let result;
      transaction.oncomplete = () => {
        globalThis.clearTimeout(timer);
        resolve(result);
      };
      transaction.onabort = () => {
        globalThis.clearTimeout(timer);
        reject(transaction.error || new Error("The save was not stored."));
      };
      try {
        result = operation({ data, meta, legacy });
      } catch (error) {
        transaction.abort();
        reject(error);
        return;
      }
      // Every change queues all its writes at once. Saying so lets them land even
      // if the page closes before the browser has answered.
      if (mode === "readwrite") transaction.commit?.();
      // An abort above reports the cause; do not also raise the read itself.
      if (result instanceof Promise) result.catch(() => {});
    });
  }

  async refreshMeta() {
    const [keys, values] = await this.transact("readonly", ({ meta }) => (
      Promise.all([requestResult(meta.getAllKeys()), requestResult(meta.getAll())])
    ));
    this.meta = new Map(keys.map((key, i) => [key, values[i]]));
  }

  // Copies localStorage records that are new or changed since the last visit.
  // A changed one means an older GAMEBOY LAB file was played in between, or
  // the page closed before IndexedDB finished writing.
  async importLocal() {
    const keys = this.localKeys();
    if (!keys.length) return;
    const keepUnmigrated = () => {
      this.importFailed = true;
      for (const key of keys) {
        if (this.meta.has(key)) continue;
        const meta = describeSave(key, this.readLocal(key));
        if (meta) this.meta.set(key, { ...meta, local: true });
      }
    };
    let seen;
    try {
      seen = await this.transact("readonly", ({ legacy }) => (
        Promise.all([requestResult(legacy.getAllKeys()), requestResult(legacy.getAll())])
      ));
    } catch {
      // Without the migration history, an old mirror could overwrite newer saves.
      return keepUnmigrated();
    }
    const known = new Map(seen[0].map((key, i) => [key, seen[1][i]]));
    for (const key of keys) {
      const value = this.readLocal(key);
      const print = fingerprint(value ?? "");
      if (known.get(key) === print) continue;
      const meta = describeSave(key, value);
      if (!meta) continue;
      const current = this.meta.get(key);
      const outdated = meta.type === "state" && current?.savedAt >= meta.savedAt;
      try {
        await this.transact("readwrite", (stores) => {
          if (!outdated) {
            stores.data.put(value, key);
            stores.meta.put(meta, key);
          }
          stores.legacy.put(print, key);
        });
        if (!outdated) this.meta.set(key, meta);
      } catch {
        // Keep using the old copy. The next visit tries again.
        this.importFailed = true;
        if (!outdated) this.meta.set(key, { ...meta, local: true });
        if (!this.connection) return keepUnmigrated();
      }
    }
  }

  async read(key) {
    if (this.pending.has(key)) return this.pending.get(key);
    if (!this.usesDatabase || this.meta.get(key)?.local) return this.readLocal(key);
    return await this.transact("readonly", ({ data }) => requestResult(data.get(key))) ?? null;
  }

  // Another tab may have saved since this one opened, so read the inserted
  // game's records again before it starts.
  async load(romKey) {
    await this.open();
    const battery = batteryKey(romKey);
    const keys = [battery, ...Array.from({ length: MAX_SLOTS }, (_, slot) => stateKey(romKey, slot))];
    if (this.usesDatabase) {
      const fresh = await this.transact("readonly", ({ meta }) => (
        Promise.all(keys.map((key) => requestResult(meta.get(key))))
      ));
      keys.forEach((key, i) => {
        if (this.pending.has(key) || this.meta.get(key)?.local) return;
        if (fresh[i]) this.meta.set(key, fresh[i]);
        else this.meta.delete(key);
      });
    } else {
      keys.forEach((key) => this.describeLocal(key));
    }
    const value = await this.read(battery);
    if (value === null) this.batteries.delete(romKey);
    else this.batteries.set(romKey, value);
    return value;
  }

  battery(romKey) {
    return this.pending.get(batteryKey(romKey)) ?? this.batteries.get(romKey) ?? null;
  }

  hasBattery(romKey) {
    return this.meta.has(batteryKey(romKey));
  }

  hasSaves(romKey) {
    return this.hasBattery(romKey) || this.slots(romKey).some(Boolean);
  }

  // Always at least three. Ends at the last slot in use.
  slots(romKey) {
    const slots = Array.from({ length: romKey ? MAX_SLOTS : 0 }, (_, slot) => (
      this.meta.get(stateKey(romKey, slot)) ?? null
    ));
    const count = Math.max(DEFAULT_SLOTS, slots.findLastIndex(Boolean) + 1);
    return Array.from({ length: count }, (_, slot) => slots[slot] ?? null);
  }

  // The localStorage copy is written straight away, so a closing page cannot
  // lose it. Rejects only when neither copy could be stored.
  async writeBattery(romKey, value) {
    const key = batteryKey(romKey);
    this.pending.set(key, value);
    this.batteries.set(romKey, value);
    let mirrorError = null;
    try {
      this.writeLocal(key, value);
    } catch (error) {
      mirrorError = error;
    }
    const meta = { type: "battery", romKey };
    try {
      if (this.usesDatabase) {
        const mirror = this.readLocal(key);
        await this.transact("readwrite", (stores) => {
          stores.data.put(value, key);
          stores.meta.put(meta, key);
          if (mirror !== null) stores.legacy.put(fingerprint(mirror), key);
        });
      } else if (mirrorError) {
        throw mirrorError;
      }
      // A newer save may have been queued while this one was written.
      if (this.pending.get(key) === value) this.pending.delete(key);
    } catch (error) {
      if (mirrorError) throw error;
    }
    this.meta.set(key, meta);
  }

  // Tries again with every cartridge save that is still only in memory.
  async retry() {
    for (const [key, value] of [...this.pending]) {
      // A newer save or a restore can finish while another key is retrying.
      if (this.pending.get(key) !== value) continue;
      await this.writeBattery(parseSaveKey(key).romKey, value);
    }
  }

  async writeState(romKey, slot, value) {
    const key = stateKey(romKey, slot);
    const meta = describeSave(key, value);
    if (!meta) throw new Error("This save state could not be prepared.");
    if (this.usesDatabase) {
      await this.transact("readwrite", (stores) => {
        stores.data.put(value, key);
        stores.meta.put(meta, key);
      });
    } else {
      this.writeLocal(key, value);
    }
    this.meta.set(key, meta);
  }

  readState(romKey, slot) {
    return this.read(stateKey(romKey, slot));
  }

  async removeState(romKey, slot) {
    const key = stateKey(romKey, slot);
    if (this.usesDatabase) {
      await this.transact("readwrite", (stores) => {
        stores.data.delete(key);
        stores.meta.delete(key);
        // Remember the old copy, so a cleared slot stays clear.
        const old = this.readLocal(key);
        if (old !== null) stores.legacy.put(fingerprint(old), key);
      });
    } else {
      this.local?.removeItem(key);
    }
    this.meta.delete(key);
  }

  // Needs IndexedDB. localStorage is too small to share with saves. With a live
  // connection the request starts straight away, even as the page closes.
  async writeResume(romKey, value) {
    if (!this.usesDatabase) throw new Error("This browser has no room for resume points.");
    await this.transact("readwrite", ({ data }) => { data.put(value, RESUME_PREFIX + romKey); });
  }

  async readResume(romKey) {
    if (!this.usesDatabase) return null;
    try {
      return await this.transact("readonly", ({ data }) => requestResult(data.get(RESUME_PREFIX + romKey))) ?? null;
    } catch {
      return null;
    }
  }

  // Every stored save as [key, JSON text], for the backup file.
  async records() {
    await this.open();
    const records = new Map();
    if (this.usesDatabase) {
      const [keys, values] = await this.transact("readonly", ({ data }) => (
        Promise.all([requestResult(data.getAllKeys()), requestResult(data.getAll())])
      ));
      keys.forEach((key, i) => records.set(key, values[i]));
      this.meta.forEach((meta, key) => {
        if (meta.local) records.set(key, this.readLocal(key));
      });
    } else {
      this.meta.forEach((_, key) => records.set(key, this.readLocal(key)));
    }
    this.pending.forEach((value, key) => records.set(key, value));
    return [...records].filter(([, value]) => typeof value === "string");
  }

  // Replaces everything in one transaction. A failure leaves the old saves.
  async replaceAll(records) {
    if (!records.length) throw new Error("The backup contains no saves.");
    await this.open();
    const described = records.map(([key, value]) => {
      const meta = describeSave(key, value);
      if (!meta) throw new Error("The backup contains a damaged save record.");
      return [key, value, meta];
    });
    if (this.usesDatabase) {
      const old = this.localKeys().map((key) => [key, fingerprint(this.readLocal(key) ?? "")]);
      await this.transact("readwrite", ({ data, meta, legacy }) => {
        data.clear();
        meta.clear();
        described.forEach(([key, value, info]) => {
          data.put(value, key);
          meta.put(info, key);
        });
        // The old copies must not come back over the restored saves.
        old.forEach(([key, print]) => legacy.put(print, key));
      }, { limit: RESTORE_LIMIT });
    } else {
      this.replaceLocal(records);
    }
    this.meta = new Map(described.map(([key, , info]) => [key, info]));
    this.pending.clear();
    this.batteries.clear();
    described.forEach(([, value, info]) => {
      if (info.type === "battery") this.batteries.set(info.romKey, value);
    });
  }

  replaceLocal(records) {
    const previous = this.localKeys().map((key) => [key, this.readLocal(key)]);
    const clear = () => this.localKeys().forEach((key) => this.local.removeItem(key));
    clear();
    try {
      records.forEach(([key, value]) => this.writeLocal(key, value));
    } catch (error) {
      clear();
      try {
        previous.forEach(([key, value]) => this.writeLocal(key, value));
      } catch {
        throw new Error("Restore failed and browser storage could not be rolled back.");
      }
      throw error;
    }
  }
}

export const saveStore = new SaveStore();
