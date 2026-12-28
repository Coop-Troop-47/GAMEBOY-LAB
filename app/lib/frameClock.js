export const FRAME_DURATION = 1000 / 59.7275;
const MAX_ELAPSED_MS = 250;
const MAX_BACKLOG = 12;

// A browser refresh may contain zero, one or several complete Game Boy frames.
// Presentation can skip frames. The emulator and audio always advance together.
export class FrameClock {
  constructor(now = () => globalThis.performance.now()) {
    this.now = now;
    this.reset();
  }

  reset(time = null) {
    this.lastTime = time;
    this.backlog = 0;
    this.resetPresentation();
  }

  resetPresentation() {
    this.phase = 0;
    this.lastPresent = 0;
    this.unpresented = 0;
  }

  markPresented() {
    this.lastPresent = this.lastTime;
    this.unpresented = 0;
  }

  advance(emulator, time, budget) {
    const elapsed = time - (this.lastTime ?? time);
    this.lastTime = time;
    this.backlog += Math.max(0, Math.min(MAX_ELAPSED_MS, elapsed));
    let frames = 0;
    this.started = this.now();
    this.budget = budget;
    while (this.backlog >= FRAME_DURATION && this.now() - this.started < budget) {
      emulator.runFrame();
      this.backlog -= FRAME_DURATION;
      frames++;
    }
    this.backlog = Math.min(this.backlog, MAX_BACKLOG * FRAME_DURATION);
    this.unpresented += frames;
    return frames;
  }

  shouldPresent(frames, skip) {
    if (!frames) return false;
    if (skip === "auto") {
      const underPressure = frames > 1
        || this.backlog >= FRAME_DURATION * 0.75
        || this.now() - this.started >= this.budget * 0.8;
      return !underPressure || this.lastTime - this.lastPresent >= 50;
    }
    const cadence = skip + 1;
    this.phase += frames;
    if (this.phase < cadence) return false;
    this.phase %= cadence;
    return true;
  }
}
