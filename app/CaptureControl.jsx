import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  CLIP_LIMIT_MS, CLIP_SCALE, CleanScreen, PICTURE_SCALE, captureName, clipFormat, formatClipTime,
} from "./lib/capture";
import { downloadBytes } from "./lib/download";
import { DeskIcon } from "./Desk";
import "./capture.css";

const HOLD_MS = 450;
const PRINT_MS = 4200;

// One shutter button. A press saves a picture. Holding it starts a clip, and
// the next press ends it.
export function CaptureControl({
  audio, display, model, dmgContrast, running, paused, busy, gameNameRef, onMessage,
}) {
  const { lcdRendererRef } = display;
  const { recordAudio } = audio;
  const buttonRef = useRef(null);
  const holdRef = useRef({ timer: 0, down: false, used: false });
  const clipRef = useRef(null);
  const look = useRef(null);
  const [holding, setHolding] = useState(false);
  const [clipTime, setClipTime] = useState(null);
  const [print, setPrint] = useState(null);
  const ready = running && !busy;

  // Hold the clip still whenever the game is, so a pause leaves no gap in it.
  const syncClip = useCallback(() => {
    const clip = clipRef.current;
    if (!clip) return;
    const live = !look.current.paused && !document.hidden;
    if (live && clip.recorder.state === "paused") {
      clip.resumedAt = window.performance.now();
      clip.recorder.resume();
    } else if (!live && clip.recorder.state === "recording") {
      clip.elapsed += window.performance.now() - clip.resumedAt;
      clip.recorder.pause();
    }
  }, []);

  useLayoutEffect(() => {
    look.current = { model, dmgContrast, paused, ready };
    syncClip();
  }, [model, dmgContrast, paused, ready, syncClip]);

  const showPrint = useCallback((picture, label, hint) => {
    const button = buttonRef.current;
    const bar = button?.closest(".topbar");
    if (!bar) return;
    const spot = button.getBoundingClientRect();
    const right = Math.max(8, bar.getBoundingClientRect().right - spot.right);
    setPrint((last) => ({ id: (last?.id ?? 0) + 1, picture, label, hint, right }));
  }, []);

  useEffect(() => {
    if (!print) return undefined;
    const timer = window.setTimeout(() => setPrint(null), PRINT_MS);
    return () => window.clearTimeout(timer);
  }, [print]);

  const takePicture = useCallback(async () => {
    const frame = lcdRendererRef.current?.lastFrame;
    if (!frame) return;
    try {
      const screen = new CleanScreen(PICTURE_SCALE);
      screen.draw(frame, look.current.model, look.current.dmgContrast);
      downloadBytes(await screen.toPicture(), captureName(gameNameRef.current, "png"), "image/png");
      showPrint(screen.native.toDataURL(), "Picture saved", clipFormat() ? "Hold for a clip" : "");
    } catch {
      onMessage("The picture could not be saved.");
    }
  }, [gameNameRef, lcdRendererRef, onMessage, showPrint]);

  const stopClip = useCallback(() => {
    const clip = clipRef.current;
    if (!clip) return;
    clipRef.current = null;
    setClipTime(null);
    if (clip.recorder.state === "recording") clip.elapsed += window.performance.now() - clip.resumedAt;
    window.clearInterval(clip.timer);
    if (lcdRendererRef.current) lcdRendererRef.current.onFrame = null;
    if (clip.recorder.state !== "inactive") clip.recorder.stop();
  }, [lcdRendererRef]);

  const startClip = useCallback(async () => {
    const format = clipFormat();
    const renderer = lcdRendererRef.current;
    if (!format || !renderer?.lastFrame || !window.HTMLCanvasElement.prototype.captureStream) {
      onMessage("This browser can’t record clips.");
      return;
    }
    const game = gameNameRef.current;
    let sound = null;
    let stream = null;
    const release = () => {
      sound?.release();
      stream?.getTracks().forEach((track) => track.stop());
    };
    try {
      sound = await recordAudio();
      // The cartridge can leave while the sound is starting.
      if (!look.current.ready || clipRef.current) {
        release();
        return;
      }
      const screen = new CleanScreen(CLIP_SCALE);
      const draw = (frame) => screen.draw(frame, look.current.model, look.current.dmgContrast);
      stream = screen.canvas.captureStream();
      if (sound) stream.addTrack(sound.track);
      const recorder = new window.MediaRecorder(stream, {
        mimeType: format.type, videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 160_000,
      });
      const clip = { recorder, elapsed: 0, resumedAt: window.performance.now(), timer: 0 };
      const parts = [];
      recorder.ondataavailable = ({ data }) => {
        if (data.size) parts.push(data);
      };
      recorder.onerror = stopClip;
      recorder.onstop = () => {
        release();
        // The browser can end a recording by itself.
        if (clipRef.current === clip) stopClip();
        if (!parts.length) {
          onMessage("The clip could not be saved.");
          return;
        }
        const type = format.type.split(";")[0];
        downloadBytes(new window.Blob(parts, { type }), captureName(game, format.extension), type);
        showPrint(screen.native.toDataURL(), "Clip saved", formatClipTime(clip.elapsed));
      };
      recorder.start();
      clipRef.current = clip;
      renderer.onFrame = draw;
      draw(renderer.lastFrame);
      setClipTime(0);
      clip.timer = window.setInterval(() => {
        const live = recorder.state === "recording" ? window.performance.now() - clip.resumedAt : 0;
        const time = clip.elapsed + live;
        setClipTime(Math.floor(time / 1000) * 1000);
        if (time >= CLIP_LIMIT_MS) stopClip();
      }, 100);
      syncClip();
    } catch {
      release();
      onMessage("The clip could not be started.");
    }
  }, [gameNameRef, lcdRendererRef, onMessage, recordAudio, showPrint, stopClip, syncClip]);

  // Ejecting, swapping games or changing console ends the clip and keeps it.
  useEffect(() => {
    if (!ready) stopClip();
  }, [ready, stopClip]);
  useEffect(() => stopClip, [model, stopClip]);

  useEffect(() => {
    document.addEventListener("visibilitychange", syncClip);
    return () => document.removeEventListener("visibilitychange", syncClip);
  }, [syncClip]);

  const cancelHold = useCallback(() => {
    window.clearTimeout(holdRef.current.timer);
    holdRef.current.down = false;
    setHolding(false);
  }, []);
  useEffect(() => cancelHold, [cancelHold]);

  const press = () => {
    if (!ready || holdRef.current.down) return;
    const hold = holdRef.current;
    hold.down = true;
    hold.used = false;
    if (clipRef.current) return;
    setHolding(true);
    hold.timer = window.setTimeout(() => {
      hold.used = true;
      setHolding(false);
      startClip();
    }, HOLD_MS);
  };
  const letGo = () => {
    const { down, used } = holdRef.current;
    cancelHold();
    if (!down || used || !ready) return;
    if (clipRef.current) stopClip();
    else takePicture();
  };

  const recording = clipTime !== null;
  const label = recording ? "Stop and save clip" : "Save picture. Hold to record a clip";
  return (
    <>
      <button
        ref={buttonRef}
        className="desk-button capture-button"
        type="button"
        aria-label={label}
        title={recording ? label : "Save picture · hold for a clip"}
        disabled={!ready}
        data-holding={holding}
        data-recording={recording}
        data-paused={paused}
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          press();
        }}
        onPointerUp={(event) => {
          if (!event.isPrimary) return;
          letGo();
          // Give Enter back to the game's Start button.
          event.currentTarget.blur();
        }}
        onPointerCancel={cancelHold}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (!["Enter", " "].includes(event.key)) return;
          event.preventDefault();
          if (!event.repeat) press();
        }}
        onKeyUp={(event) => {
          if (!["Enter", " "].includes(event.key)) return;
          event.preventDefault();
          letGo();
        }}
        onBlur={cancelHold}
        onClick={(event) => {
          // Screen readers click without a pointer or a key.
          if (event.detail || !ready) return;
          if (clipRef.current) stopClip();
          else takePicture();
        }}
      >
        {recording ? <time>{formatClipTime(clipTime)}</time> : <DeskIcon name="camera" />}
      </button>
      {print && (
        <div className="print-slot" key={print.id} style={{ "--print-right": `${print.right}px` }}>
          <figure className="game-print" role="status">
            <img src={print.picture} alt="" />
            <figcaption><b>{print.label}</b><small>{print.hint}</small></figcaption>
          </figure>
        </div>
      )}
    </>
  );
}
