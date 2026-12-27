import { modelLabel } from "./format.js";

// Loading a game can straddle several browser paints. Keep both the boot
// source and the first visible picture together until the LCD is ready.
export class BootSequence {
  constructor() {
    this.reset();
  }

  reset(native = false) {
    this.native = native;
    this.active = false;
    this.start = 0;
    this.waitForPicture(false);
  }

  startCartridge(native) {
    this.native = native;
    this.active = !native;
    this.start = native ? 0 : Date.now();
  }

  waitForPicture(pending) {
    this.pending = pending;
    this.waited = 0;
  }
}

// All power-on paths share the same hardware gate. With a boot ROM the
// firmware performs its own check. A resume offer keeps the saved frame.
export function powerOnCartridge(session, emulator, setMessage, { resume = false } = {}) {
  const { boot, runningRef, setRunning, setStatus } = session;
  const { header, bootEnabled, model } = emulator;
  const ready = bootEnabled || (header.logoValid && header.checksumValid);
  runningRef.current = ready;
  setRunning(ready);
  if (!ready) {
    boot.reset();
    setStatus("Header check failed");
    setMessage("Hardware lockout: cartridge logo or header checksum is invalid.");
    return false;
  }
  if (resume) {
    boot.reset();
    setStatus("Resume or power on");
  } else {
    boot.waitForPicture(true);
    boot.startCartridge(bootEnabled);
    setStatus(`${modelLabel(model)} ${bootEnabled ? "BIOS running" : "fallback startup"}`);
  }
  return true;
}
