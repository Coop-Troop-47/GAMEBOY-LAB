import { decodeStateValue, encodeStateValue } from "./stateCodec.js";

// Where a game was when its cartridge came out or the page closed. Kept apart
// from the save slots, one per cartridge, and replaced each time.
export function packResumePoint(emulator, romKey, savedAt = Date.now()) {
  const snapshot = emulator.exportState();
  if (!snapshot) return null;
  return JSON.stringify({
    version: 1,
    romKey,
    savedAt,
    model: snapshot.model,
    state: encodeStateValue(snapshot),
  });
}

function sameBytes(left, right) {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

// Returns null when there is nothing safe to go back to. startMachine(model)
// supplies a console with this cartridge and its battery save inserted.
export function openResumePoint(text, romKey, battery, startMachine) {
  if (!text) return null;
  try {
    const { romKey: savedKey, savedAt, state } = JSON.parse(text);
    if (savedKey !== romKey) return null;
    const snapshot = decodeStateValue(state);
    if (!["dmg", "cgb"].includes(snapshot.model)) return null;
    // Both are stored together. If they differ, the cartridge save has moved
    // on since, and going back would undo it.
    if (battery && !sameBytes(battery.ram ?? battery, snapshot.memory.eram)) return null;
    const emulator = startMachine(snapshot.model);
    // The cartridge's clock runs on by itself, so keep the one it came with.
    const clock = battery?.rtc && emulator.hasRTC ? emulator.rtc : null;
    if (!emulator.importState(snapshot)) return null;
    if (clock) emulator.rtc = clock;
    emulator.markBatterySaved();
    // Whatever was held down at the time has been let go since.
    emulator.joypad = 0xff;
    return { emulator, model: snapshot.model, savedAt };
  } catch {
    return null;
  }
}

export function timeAway(savedAt, now = Date.now()) {
  const minutes = Math.floor((now - savedAt) / 60000);
  if (!Number.isFinite(minutes)) return "";
  if (minutes < 1) return "JUST NOW";
  if (minutes < 60) return `${minutes} MIN AGO`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} HR AGO`;
  const days = Math.floor(hours / 24);
  return days < 100 ? `${days} DAY${days === 1 ? "" : "S"} AGO` : "LONG AGO";
}
