const APU_CLOCK_RATE = 4194304;
const HIGH_PASS_FACTOR = 0.999958;
// Sound output takes a moment to open. Keep what the game plays until then, above
// all the GBC start-up jingle, which begins as soon as the power goes on. The cap
// stops it from filling memory in a browser that never lets the sound start.
export const PENDING_AUDIO_MAX_FRAMES = 48000 * 2;

// Both consoles share the same gentle filter. A faster one for the GBC audibly
// chopped the end of its start-up jingle.
export function audioHighPassCoefficient(sampleRate) {
  return HIGH_PASS_FACTOR ** (APU_CLOCK_RATE / Math.max(1, sampleRate));
}

export function enqueueAudioIntoBackend(audio, samples) {
  if (!samples?.length) return false;
  if (audio.mode === "worklet") {
    audio.node?.port.postMessage({ type: "samples", buffer: samples.buffer }, [samples.buffer]);
    return true;
  }
  if (!audio.ring) return false;
  // Interleaved stereo. Drop complete frames only, including when an
  // initial burst is larger than the whole fallback ring.
  const ring = audio.ring;
  const end = samples.length & ~1;
  const start = Math.max(0, end - ring.length);
  const count = end - start;
  const overflow = Math.max(0, audio.available + count - ring.length);
  if (start || overflow) {
    audio.readIndex = (audio.readIndex + overflow) % ring.length;
    audio.available -= overflow;
    audio.overruns += 1;
  }
  const first = Math.min(count, ring.length - audio.writeIndex);
  ring.set(samples.subarray(start, start + first), audio.writeIndex);
  if (first < count) ring.set(samples.subarray(start + first, end));
  audio.writeIndex = (audio.writeIndex + count) % ring.length;
  audio.available += count;
  audio.buffered = audio.available >> 1;
  return true;
}

export const AUDIO_WORKLET_SOURCE = `
class GbLabAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.target = 1280;
    this.maximum = 3328;
    this.gain = .7;
    this.filter = true;
    this.filterCoefficient = .99634;
    this.callbacks = 0;
    this.pulledLeft = 0;
    this.pulledRight = 0;
    this.reset();
    this.port.onmessage = ({ data }) => {
      if (data.type === "samples") {
        const samples = new Float32Array(data.buffer);
        if (samples.length >= 2) {
          this.chunks.push(samples);
          this.buffered += samples.length >> 1;
          if (this.buffered > this.maximum) {
            this.trimFrames(this.buffered - this.maximum);
            this.overruns += 1;
          }
        }
      } else if (data.type === "settings") {
        this.target = data.target;
        this.maximum = Math.max(data.maximum, data.target + 512);
        this.gain = data.gain;
        this.filter = data.filter;
        this.filterCoefficient = data.filterCoefficient;
        if (this.buffered > this.maximum) {
          this.trimFrames(this.buffered - this.maximum);
        }
      } else if (data.type === "reset") {
        this.reset();
      }
    };
  }
  reset() {
    this.chunks = [];
    this.chunkIndex = 0;
    this.offset = 0;
    this.buffered = 0;
    this.started = false;
    this.ramp = 0;
    this.tail = 0;
    this.playbackRate = 1;
    this.playbackPhase = 0;
    this.currentLeft = 0;
    this.currentRight = 0;
    this.nextLeft = 0;
    this.nextRight = 0;
    this.tailLeft = 0;
    this.tailRight = 0;
    this.previousInputLeft = 0;
    this.previousInputRight = 0;
    this.previousOutputLeft = 0;
    this.previousOutputRight = 0;
    this.underruns = 0;
    this.overruns = 0;
    this.peak = 0;
  }
  compactChunks() {
    if (this.chunkIndex > 24 && this.chunkIndex * 2 >= this.chunks.length) {
      this.chunks.splice(0, this.chunkIndex);
      this.chunkIndex = 0;
    }
  }
  trimFrames(frames) {
    let remaining = Math.max(0, Math.min(frames, this.buffered));
    while (remaining > 0 && this.chunkIndex < this.chunks.length) {
      const chunk = this.chunks[this.chunkIndex];
      const available = (chunk.length - this.offset) >> 1;
      const consumed = Math.min(remaining, available);
      this.offset += consumed * 2;
      this.buffered -= consumed;
      remaining -= consumed;
      if (this.offset >= chunk.length) {
        this.chunkIndex += 1;
        this.offset = 0;
      }
    }
    this.compactChunks();
  }
  pullFrame() {
    if (this.buffered <= 0 || this.chunkIndex >= this.chunks.length) return false;
    const chunk = this.chunks[this.chunkIndex];
    this.pulledLeft = chunk[this.offset] || 0;
    this.pulledRight = chunk[this.offset + 1] || 0;
    this.offset += 2;
    this.buffered -= 1;
    if (this.offset >= chunk.length) {
      this.chunkIndex += 1;
      this.offset = 0;
      this.compactChunks();
    }
    return true;
  }
  primePlayback() {
    if (!this.pullFrame()) return false;
    this.currentLeft = this.pulledLeft;
    this.currentRight = this.pulledRight;
    if (this.pullFrame()) {
      this.nextLeft = this.pulledLeft;
      this.nextRight = this.pulledRight;
    } else {
      this.nextLeft = this.currentLeft;
      this.nextRight = this.currentRight;
    }
    this.playbackPhase = 0;
    this.started = true;
    this.ramp = 0;
    this.tail = 0;
    return true;
  }
  process(inputs, outputs) {
    const output = outputs[0];
    const left = output[0];
    const right = output[1] || output[0];
    if (!this.started && this.buffered >= this.target) {
      this.primePlayback();
    }
    const queueDepth = this.buffered + (this.started ? 2 : 0);
    const queueError = (queueDepth - this.target) / Math.max(1, this.target);
    // The browser's clock and the Game Boy's drift apart slightly, so play a
    // touch faster or slower to keep the queue at its target. Real stalls are
    // left to the queue's ceiling.
    const desiredRate = Math.max(.9975, Math.min(1.0025, 1 + queueError * .002));
    this.playbackRate += (desiredRate - this.playbackRate) * .08;
    let peak = 0;
    for (let index = 0; index < left.length; index += 1) {
      let leftSample = 0;
      let rightSample = 0;
      let tailing = false;
      if (this.started) {
        leftSample = this.currentLeft
          + (this.nextLeft - this.currentLeft) * this.playbackPhase;
        rightSample = this.currentRight
          + (this.nextRight - this.currentRight) * this.playbackPhase;
        this.playbackPhase += this.playbackRate;
        while (this.playbackPhase >= 1 && this.started) {
          this.currentLeft = this.nextLeft;
          this.currentRight = this.nextRight;
          this.playbackPhase -= 1;
          if (this.pullFrame()) {
            this.nextLeft = this.pulledLeft;
            this.nextRight = this.pulledRight;
          } else {
            this.started = false;
            this.playbackPhase = 0;
            this.tail = 64;
            this.tailLeft = leftSample;
            this.tailRight = rightSample;
            this.underruns += 1;
          }
        }
      } else if (this.tail > 0) {
        const tailGain = this.tail / 64;
        leftSample = this.tailLeft * tailGain;
        rightSample = this.tailRight * tailGain;
        this.tail -= 1;
        tailing = true;
        if (this.tail === 0) this.ramp = 0;
      }
      if (this.filter) {
        const filteredLeft = leftSample - this.previousInputLeft
          + this.filterCoefficient * this.previousOutputLeft;
        const filteredRight = rightSample - this.previousInputRight
          + this.filterCoefficient * this.previousOutputRight;
        this.previousInputLeft = leftSample;
        this.previousInputRight = rightSample;
        this.previousOutputLeft = filteredLeft;
        this.previousOutputRight = filteredRight;
        leftSample = filteredLeft;
        rightSample = filteredRight;
      }
      if (this.started) this.ramp = Math.min(1, this.ramp + 1 / 128);
      const envelope = tailing ? 1 : this.ramp;
      left[index] = leftSample * this.gain * envelope;
      right[index] = rightSample * this.gain * envelope;
      peak = Math.max(peak, Math.abs(left[index]), Math.abs(right[index]));
    }
    this.peak = Math.max(this.peak, peak);
    this.callbacks += 1;
    if ((this.callbacks & 15) === 0) {
      this.port.postMessage({
        buffered: this.buffered,
        underruns: this.underruns,
        overruns: this.overruns,
        peak: this.peak,
        playbackRate: this.playbackRate,
      });
      this.peak = 0;
    }
    return true;
  }
}
registerProcessor("gbc-lab-audio", GbLabAudioProcessor);
`;

// Chromium and WebKit refuse blob worklets on file:// pages, where the origin is
// opaque, but accepts the same module as a data URL.
export async function loadAudioWorklet(worklet) {
  const url = URL.createObjectURL(new window.Blob([AUDIO_WORKLET_SOURCE], { type: "text/javascript" }));
  try {
    await worklet.addModule(url);
  } catch {
    await worklet.addModule(`data:text/javascript;charset=utf-8,${encodeURIComponent(AUDIO_WORKLET_SOURCE)}`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
