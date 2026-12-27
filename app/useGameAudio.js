import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AUDIO_LATENCY_PRESETS, audioPresetAtRate } from "./lib/presets";
import {
  PENDING_AUDIO_MAX_FRAMES,
  audioHighPassCoefficient,
  enqueueAudioIntoBackend,
  loadAudioWorklet,
} from "./lib/audioOutput";

function emptyQueue() {
  return {
    readIndex: 0,
    writeIndex: 0,
    available: 0,
    started: false,
    buffered: 0,
    underruns: 0,
    overruns: 0,
    peak: 0,
    maxPeak: 0,
    playbackPhase: 0,
    playbackRate: 1,
    ramp: 0,
    previousInputLeft: 0,
    previousInputRight: 0,
    previousOutputLeft: 0,
    previousOutputRight: 0,
    pendingAudioChunks: [],
    pendingAudioFrames: 0,
  };
}

function createAudioState(context = null, node = null, mode = null) {
  return { context, node, mode, ring: null, ...emptyQueue() };
}

export function useGameAudio({
  emulatorRef,
  cartridgeSwitchingRef,
  model,
  muted,
  volume,
  audioFilter,
  audioLatency,
  paused,
  idle,
}) {
  const [audioState, setAudioState] = useState("LOCKED");
  const audioRef = useRef(null);
  if (!audioRef.current) audioRef.current = createAudioState();
  const activeContext = useRef(null);
  const audioStartPromiseRef = useRef(null);
  const preparedAudioRef = useRef(null);
  const settings = useRef(null);
  const recordLevelRef = useRef(null);

  const flushAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio.mode === "worklet") audio.node?.port.postMessage({ type: "reset" });
    Object.assign(audio, emptyQueue());
  }, []);

  // Both backends use one set of rate-adjusted buffer sizes. Read the latest
  // settings again after asynchronous worklet setup, including a mid-start pause.
  const configure = useCallback((audio) => {
    const { latency, gain, filter, model } = settings.current;
    const rate = audio.context.sampleRate;
    const { target, maximum } = audioPresetAtRate(AUDIO_LATENCY_PRESETS[latency], rate);
    audio.target = target;
    if (audio.filter !== filter || audio.model !== model) {
      audio.model = model;
      audio.filter = filter;
      audio.filterCoefficient = audioHighPassCoefficient(rate);
      audio.previousInputLeft = audio.previousInputRight = 0;
      audio.previousOutputLeft = audio.previousOutputRight = 0;
    }
    if (audio.mode === "worklet") {
      audio.node.port.postMessage({
        type: "settings",
        target,
        maximum,
        gain,
        filter,
        filterCoefficient: audio.filterCoefficient,
      });
    } else if (audio.ring?.length !== maximum * 2) {
      audio.ring = new Float32Array(maximum * 2);
      audio.readIndex = audio.writeIndex = audio.available = audio.buffered = 0;
      audio.started = false;
      audio.playbackPhase = audio.ramp = 0;
      audio.playbackRate = 1;
    }
  }, []);

  // A clip keeps the game's full level however low the volume is set.
  const syncRecordLevel = useCallback(() => {
    if (recordLevelRef.current) recordLevelRef.current.gain.value = 1 / (settings.current.gain || 1);
  }, []);

  const syncPlayback = useCallback(async (context) => {
    try {
      if (settings.current.paused) await context.suspend();
      else await context.resume();
      if (activeContext.current === context) setAudioState(settings.current.paused ? "PAUSED" : "ON");
    } catch {
      if (activeContext.current === context) setAudioState("LOCKED");
    }
  }, []);

  useLayoutEffect(() => {
    settings.current = {
      latency: audioLatency,
      gain: muted ? 0 : volume / 100,
      filter: audioFilter,
      model,
      paused,
    };
    if (audioRef.current.context) configure(audioRef.current);
    syncRecordLevel();
  }, [audioLatency, muted, volume, audioFilter, model, paused, configure, syncRecordLevel]);

  useEffect(() => {
    if (audioRef.current.context) syncPlayback(audioRef.current.context);
  }, [paused, syncPlayback]);

  // Some audio drivers take a full tenth of a second to open on first use.
  // Prepare one suspended context on the idle desk. Nothing is connected
  // until playback is requested, and restricted browsers can start on demand.
  useEffect(() => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || !idle) return;
    const prepare = () => {
      if (
        document.hidden ||
        preparedAudioRef.current ||
        audioRef.current.context ||
        audioStartPromiseRef.current ||
        cartridgeSwitchingRef.current
      )
        return;
      try {
        const context = new AudioContext({ latencyHint: "interactive", sampleRate: 48000 });
        preparedAudioRef.current = context;
        if (context.state === "running") context.suspend().catch(() => {});
      } catch {
        // The normal start path will try again after a user gesture.
      }
    };
    if (window.requestIdleCallback) {
      const idle = window.requestIdleCallback(prepare);
      return () => window.cancelIdleCallback(idle);
    }
    const timer = window.setTimeout(prepare, 300);
    return () => window.clearTimeout(timer);
  }, [idle, cartridgeSwitchingRef]);

  useEffect(
    () => () => {
      const context = activeContext.current;
      activeContext.current = null;
      if (context) {
        context.onstatechange = null;
        audioRef.current.node?.disconnect();
        context.close().catch(() => {});
      }
      preparedAudioRef.current?.close().catch(() => {});
      preparedAudioRef.current = null;
    },
    [],
  );

  const startAudio = useCallback(() => {
    if (typeof window === "undefined") return Promise.resolve();
    if (audioRef.current.context) {
      if (settings.current.paused || audioRef.current.context.state === "running")
        return Promise.resolve();
      return syncPlayback(audioRef.current.context);
    }
    if (audioStartPromiseRef.current) return audioStartPromiseRef.current;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) {
      setAudioState("UNAVAILABLE");
      return Promise.resolve();
    }
    setAudioState("STARTING");
    const initialize = async () => {
      const context =
        preparedAudioRef.current ?? new AudioContext({ latencyHint: "interactive", sampleRate: 48000 });
      preparedAudioRef.current = null;
      activeContext.current = context;
      emulatorRef.current.setAudioSampleRate(context.sampleRate);
      let node;
      let mode = "fallback";
      if (context.audioWorklet && window.AudioWorkletNode) {
        try {
          await loadAudioWorklet(context.audioWorklet);
          node = new window.AudioWorkletNode(context, "gbc-lab-audio", {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          mode = "worklet";
        } catch {
          node = null;
        }
      }
      if (context.state === "closed" || activeContext.current !== context) return;
      const audioState = createAudioState(context, node, mode);
      if (mode === "worklet") {
        node.port.onmessage = ({ data }) => {
          if (audioRef.current.node !== node) return;
          audioRef.current.buffered = data.buffered;
          audioRef.current.underruns = data.underruns;
          audioRef.current.overruns = data.overruns;
          audioRef.current.peak = data.peak;
          audioRef.current.playbackRate = data.playbackRate;
          audioRef.current.maxPeak = Math.max(audioRef.current.maxPeak, data.peak);
        };
      } else {
        // Without worklets the sound is made on the main thread, in blocks smaller
        // than any preset's target so that the first one never runs dry.
        node = context.createScriptProcessor(512, 0, 2);
        audioState.node = node;
        node.onaudioprocess = (event) => {
          const left = event.outputBuffer.getChannelData(0);
          const right = event.outputBuffer.getChannelData(1);
          const audio = audioRef.current;
          const gain = settings.current.gain;
          let peak = 0;
          const bufferedFrames = audio.available >> 1;
          if (!audio.started && bufferedFrames >= Math.max(audio.target, left.length + 2)) {
            audio.started = true;
            audio.playbackPhase = 0;
            audio.ramp = 0;
          }
          const queueError = (bufferedFrames - audio.target) / Math.max(1, audio.target);
          const desiredRate = Math.max(0.9975, Math.min(1.0025, 1 + queueError * 0.002));
          audio.playbackRate += (desiredRate - audio.playbackRate) * 0.08;
          for (let index = 0; index < left.length; index += 1) {
            let leftSample = 0;
            let rightSample = 0;
            if (audio.started && audio.available >= 4) {
              const nextIndex = (audio.readIndex + 2) % audio.ring.length;
              const currentRightIndex = (audio.readIndex + 1) % audio.ring.length;
              const nextRightIndex = (nextIndex + 1) % audio.ring.length;
              leftSample =
                audio.ring[audio.readIndex] +
                (audio.ring[nextIndex] - audio.ring[audio.readIndex]) * audio.playbackPhase;
              rightSample =
                audio.ring[currentRightIndex] +
                (audio.ring[nextRightIndex] - audio.ring[currentRightIndex]) * audio.playbackPhase;
              audio.playbackPhase += audio.playbackRate;
              while (audio.playbackPhase >= 1 && audio.available >= 4) {
                audio.readIndex = (audio.readIndex + 2) % audio.ring.length;
                audio.available -= 2;
                audio.playbackPhase -= 1;
              }
            } else if (audio.started) {
              audio.started = false;
              audio.playbackPhase = 0;
              audio.ramp = 0;
              audio.underruns += 1;
            }
            if (settings.current.filter) {
              const filteredLeft =
                leftSample -
                audio.previousInputLeft +
                audio.filterCoefficient * audio.previousOutputLeft;
              const filteredRight =
                rightSample -
                audio.previousInputRight +
                audio.filterCoefficient * audio.previousOutputRight;
              audio.previousInputLeft = leftSample;
              audio.previousInputRight = rightSample;
              audio.previousOutputLeft = filteredLeft;
              audio.previousOutputRight = filteredRight;
              leftSample = filteredLeft;
              rightSample = filteredRight;
            }
            if (audio.started) audio.ramp = Math.min(1, audio.ramp + 1 / 128);
            left[index] = leftSample * gain * audio.ramp;
            right[index] = rightSample * gain * audio.ramp;
            peak = Math.max(peak, Math.abs(left[index]), Math.abs(right[index]));
          }
          audio.buffered = audio.available >> 1;
          audio.peak = peak;
          audio.maxPeak = Math.max(audio.maxPeak, peak);
        };
      }
      configure(audioState);
      node.connect(context.destination);
      // Read this only after the asynchronous context/worklet setup. If a
      // cartridge switch or pause flushed audio while setup was in flight,
      // taking the reference earlier could replay samples from the old core.
      // The current queue still preserves samples generated before startup.
      const pendingAudioChunks = audioRef.current.pendingAudioChunks || [];
      audioRef.current = audioState;
      // A cartridge can be inserted while worklet setup is in flight, creating a
      // new emulator before audioRef.current.context exists. Sync its rate now.
      emulatorRef.current.setAudioSampleRate(context.sampleRate);
      for (const samples of pendingAudioChunks) {
        enqueueAudioIntoBackend(audioState, samples);
      }
      context.onstatechange = () => {
        setAudioState(context.state === "running" ? "ON" : context.state.toUpperCase());
      };
      await syncPlayback(context);
    };
    audioStartPromiseRef.current = initialize()
      .catch(() => setAudioState("LOCKED"))
      .finally(() => {
        audioStartPromiseRef.current = null;
      });
    return audioStartPromiseRef.current;
  }, [configure, emulatorRef, syncPlayback]);

  const enqueueAudio = useCallback((samples) => {
    if (!samples.length) return;
    const audio = audioRef.current;
    let peak = 0;
    for (let index = 0; index < samples.length; index += 1) {
      peak = Math.max(peak, Math.abs(samples[index]));
    }
    audio.peak = peak;
    audio.maxPeak = Math.max(audio.maxPeak, peak);
    if (!audio.mode && !audio.ring) {
      const pending = audio.pendingAudioChunks || (audio.pendingAudioChunks = []);
      pending.push(samples);
      audio.pendingAudioFrames = (audio.pendingAudioFrames || 0) + (samples.length >> 1);
      while (audio.pendingAudioFrames > PENDING_AUDIO_MAX_FRAMES && pending.length > 0) {
        const discarded = pending.shift();
        audio.pendingAudioFrames -= discarded.length >> 1;
      }
      return;
    }
    enqueueAudioIntoBackend(audio, samples);
  }, []);

  // Copies the game's sound to a track for a clip, apart from the speakers.
  const recordAudio = useCallback(async () => {
    await startAudio();
    const { context, node } = audioRef.current;
    if (!context || !node) return null;
    const level = context.createGain();
    const output = context.createMediaStreamDestination();
    recordLevelRef.current = level;
    syncRecordLevel();
    node.connect(level);
    level.connect(output);
    const [track] = output.stream.getAudioTracks();
    return {
      track,
      release() {
        node.disconnect(level);
        level.disconnect();
        track.stop();
        if (recordLevelRef.current === level) recordLevelRef.current = null;
      },
    };
  }, [startAudio, syncRecordLevel]);

  return { audioRef, audioState, startAudio, flushAudio, enqueueAudio, recordAudio };
}
