import { formatBytes, modelLabel } from "./lib/format";
import { AUDIO_LATENCY_PRESETS, audioPresetAtRate, FRAME_SKIP_PRESETS } from "./lib/presets";

function ReadoutMetric({ label, value, detail }) {
  const labelText = String(label);
  const valueText = String(value);
  return (
    <div
      style={{
        "--metric-label-fit": `${135 / Math.max(1, labelText.length)}cqi`,
        "--metric-value-fit": `${150 / Math.max(1, valueText.length)}cqi`,
      }}
    >
      <dt>{labelText}</dt>
      <dd title={detail}>{valueText}</dd>
    </div>
  );
}

export function TechnicalReadout({
  audioLatency,
  audioState,
  diagnostics,
  frameSkip,
  info,
  model,
  paused,
  running,
  visible,
}) {
  const mapper = info.mapper.split(" + ")[0];
  const storage = [info.romSize, info.ramSize]
    .map((bytes) => bytes && bytes < 1024 ? `${bytes}B` : formatBytes(bytes).replace(" ", "").replace(".0MB", "MB"))
    .join("/");
  const sampleRate = diagnostics.audioSampleRate || 48000;
  const audioPreset = audioPresetAtRate(AUDIO_LATENCY_PRESETS[audioLatency], sampleRate);
  const bufferedMilliseconds = Math.round(
    diagnostics.audioBuffered / sampleRate * 1000,
  );
  const targetMilliseconds = Math.round(audioPreset.target / sampleRate * 1000);
  const speed = Number.isFinite(Number(diagnostics.fps))
    ? `${Math.round(Number(diagnostics.fps) / 59.7275 * 100)}%`
    : "—";
  const hasCartridge = info.romSize > 0;
  const target = hasCartridge
    ? info.cgb
      ? "GBC"
      : "DMG"
    : "—";

  return (
    <aside
      className={`technical-readout ${visible ? "visible" : ""}`}
      aria-label="Live technical readout"
      aria-hidden={!visible}
      data-audio-state={audioState}
      data-audio-mode={diagnostics.audioMode}
    >
      <header>
        <strong>DIAGNOSTICS</strong>
        <span className={`readout-status ${running && !paused ? "live" : ""}`}>
          <i aria-hidden="true" />
          {running ? paused ? "PAUSED" : "RUNNING" : "IDLE"}
        </span>
      </header>

      <section className="readout-performance">
        <h3>
          PERFORMANCE
          <span>SKIP {FRAME_SKIP_PRESETS[frameSkip].label.replace("Skip ", "").toUpperCase()}</span>
        </h3>
        <dl>
          <ReadoutMetric label="EMU FPS" value={diagnostics.fps} />
          <ReadoutMetric label="PRESENT" value={diagnostics.presentedFps} />
          <ReadoutMetric label="SKIPPED/S" value={diagnostics.skippedFps} />
          <ReadoutMetric label="SPEED" value={speed} />
        </dl>
      </section>

      <section className="readout-audio">
        <h3>
          AUDIO
          <span>{diagnostics.audioMode.toUpperCase()} · {audioState} · {Math.round(sampleRate / 100) / 10} kHz</span>
        </h3>
        <dl>
          <ReadoutMetric label="BUFFER" value={`${bufferedMilliseconds} MS`} />
          <ReadoutMetric label="TARGET" value={`${targetMilliseconds} MS`} />
          <ReadoutMetric label="UNDERRUN" value={diagnostics.audioUnderruns} />
          <ReadoutMetric label="TRIM" value={diagnostics.audioOverruns} />
          <ReadoutMetric
            label="CLOCK"
            value={`${(diagnostics.audioPlaybackRate * 100).toFixed(2)}%`}
          />
        </dl>
      </section>

      <section className="readout-cartridge">
        <h3>
          CARTRIDGE{info.battery && " + BATT"}
          <span title={info.title}>{info.title}</span>
        </h3>
        <dl>
          <ReadoutMetric label="HW / GAME" value={`${modelLabel(model)}/${target}`} />
          <ReadoutMetric label="MAPPER" value={hasCartridge ? mapper : "—"} detail={info.mapper} />
          <ReadoutMetric label="ROM / RAM" value={storage} />
          <ReadoutMetric
            label="RTC / HDR"
            value={`${info.rtc ? "ON" : "—"}/${hasCartridge ? info.checksumValid ? "PASS" : "FAIL" : "—"}`}
            detail={info.rtc ? "MBC3 CLOCK / Header checksum" : "Clock / Header checksum"}
          />
        </dl>
      </section>

      <section className="readout-core">
        <h3>
          CORE
          <span>{diagnostics.audioPeak.toFixed(3)} PEAK</span>
        </h3>
        <dl>
          <ReadoutMetric label="FRAME" value={diagnostics.frame} />
          <ReadoutMetric label="PC" value={diagnostics.pc} />
          <ReadoutMetric label="LY" value={diagnostics.ly} />
          <ReadoutMetric label="PPU" value={`M${diagnostics.ppu}`} />
          <ReadoutMetric label="RUNS" value={diagnostics.runs} />
        </dl>
      </section>
    </aside>
  );
}
