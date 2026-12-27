import { cartridgeHasBattery, cartridgeRamSize } from "./gameboy.js";
import { saveStore } from "./saveStore.js";

function recordRomBytes(record) {
  if (record?.rom instanceof ArrayBuffer) return new Uint8Array(record.rom);
  if (ArrayBuffer.isView(record?.rom)) {
    return new Uint8Array(record.rom.buffer, record.rom.byteOffset, record.rom.byteLength);
  }
  return null;
}

export function libraryRecordHasBattery(record) {
  if (typeof record?.battery === "boolean") return record.battery;
  const bytes = recordRomBytes(record);
  return Boolean(bytes && cartridgeHasBattery(bytes[0x147]));
}

export function libraryRamSizes(records) {
  const sizes = new Map();
  for (const record of records) {
    const bytes = recordRomBytes(record);
    if (bytes?.length >= 0x150) sizes.set(record.id, cartridgeRamSize(bytes[0x147], bytes[0x149]));
    else if (record.ramSize != null) sizes.set(record.id, record.ramSize);
  }
  return sizes;
}

export function readLibrarySaveMeta(record, store = saveStore) {
  const battery = libraryRecordHasBattery(record);
  return {
    battery,
    batteryStored: battery && store.hasBattery(record.id),
    stateSlots: store.slots(record.id).map(Boolean),
  };
}
