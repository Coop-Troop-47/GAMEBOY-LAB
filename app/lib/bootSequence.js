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
