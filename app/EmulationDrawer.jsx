import { memo, useLayoutEffect, useRef } from "react";
import { watchReveals } from "./lib/motion";
import { RangeInput, SettingsHeading, PreferenceToggle, PresetChoice } from "./Controls";
import { AUDIO_LATENCY_PRESETS, FRAME_SKIP_PRESETS, CATCH_UP_BUDGETS } from "./lib/presets";
import { DrawerHeading } from "./Desk";
import { DEFAULT_PREFERENCES, SCALE_LIMITS } from "./usePreferences";

export const EmulationDrawer = memo(function EmulationDrawer({
  preferences, setPreference, technicalReadoutSupported, showTechnicalReadout, emulationDrawerOpen,
  flushAudio, scaleAnimationLocked, closeDrawers,
}) {
  const {
    hints, integerScaling, manualScale, backgroundPause, offerResume, audioFilter, audioLatency, catchUpBudget,
    frameSkip,
  } = preferences;
  const emulationDrawerRef = useRef(null);
  useLayoutEffect(() => {
    if (emulationDrawerOpen) {
      return watchReveals(emulationDrawerRef.current, ".advanced-setting");
    }
  }, [emulationDrawerOpen]);

  return (
    <aside
      id="emulation-drawer"
      ref={emulationDrawerRef}
      className={`control-deck emulation-deck ${emulationDrawerOpen ? "open" : ""}`}
      aria-hidden={!emulationDrawerOpen}
      inert={!emulationDrawerOpen}
    >
      <DrawerHeading title="Emulation settings" icon="chip" onClose={closeDrawers} />

      <section className="deck-section">
        <SettingsHeading icon="data" title="Starting games" />
        <div className="advanced-settings">
          <article className="advanced-setting">
            <PreferenceToggle
              onClick={() => setPreference.offerResume((value) => !value)}
              aria-pressed={offerResume}
            >
              Offer to resume games
            </PreferenceToggle>
            <details className="setting-info">
              <summary>Picking up where you left off</summary>
              <p>
                Remembers your place when you take a cartridge out or close the page. Put the
                game back in and the console&apos;s screen asks whether to resume or power on.
                Your save slots are separate and never touched.
              </p>
              <p>
                Turn it off and every game powers on from the start, as on real hardware, and
                your place is not kept. Cartridge saves still work as normal.
              </p>
            </details>
          </article>
        </div>
      </section>

      <section className="deck-section">
        <SettingsHeading icon="display" title="Display" />
        <div className="advanced-settings">
          <article className="advanced-setting">
            <PreferenceToggle disabledLabel="WIDE SCREEN ONLY"
              onClick={() => setPreference.showTechnicalReadout((value) => !value)}
              aria-pressed={showTechnicalReadout}
              disabled={!technicalReadoutSupported}
            >
              {technicalReadoutSupported
                  ? "Show technical readout"
                  : "Technical readout"}
            </PreferenceToggle>
            <details className="setting-info">
              <summary>Readout in plain English</summary>
              <p>
                Adds a live health panel to the main screen. It shows how smoothly the game
                is being emulated and displayed, whether audio is running short, and the
                inserted cartridge&apos;s type, size, save support, hardware target, and clock.
                The extra counters are there when you are tuning a setup, not because you
                need to understand emulator internals to play.
              </p>
              <p>
                The monitor only reads counters that the core already maintains. It does
                not add logging inside CPU or pixel hot paths, and hiding it removes its
                visual updates without changing emulation timing.
              </p>
              <p><b>Recommended:</b> Off while playing; on when tuning performance or audio.</p>
            </details>
          </article>
          <article className="advanced-setting">
            <PreferenceToggle
              onClick={() => setPreference.integerScaling((value) => !value)}
              aria-pressed={integerScaling}
              disabled={scaleAnimationLocked}
            >
              Integer display scaling
            </PreferenceToggle>
            <details className="setting-info">
              <summary>How pixel scaling works</summary>
              <p>
                A Game Boy frame is exactly 160×144 source pixels. Integer scaling maps every
                source pixel to a whole block of physical display pixels—such as 3×3 or 6×6—
                after accounting for the screen&apos;s device-pixel density. No source pixel
                has to share a physical column or row with its neighbour.
              </p>
              <p>
                With the DMG LCD shader, that keeps every dot and the gap around it the same
                width. With the GBC shader, it keeps the LCD cell and RGB stripe pattern
                evenly aligned. Sharp mode also benefits because all pixel blocks remain
                identical instead of alternating between wider and narrower samples.
              </p>
              <p>
                When integer scaling is off, the manual slider can use fractional sizes to
                fill more of the available space. The shader analytically averages its LCD
                pattern to reduce moiré, but the browser must still distribute 160 source
                pixels across a non-whole number of physical pixels, so some boundaries can
                differ by one pixel.
              </p>
              <p><b>Recommended:</b> On for the most even DMG dots and GBC LCD grid.</p>
            </details>
            {!integerScaling && (
              <div className="manual-scale-control">
                <label className="range-control">
                  <span><b>Manual device scale</b><output>{manualScale}%</output></span>
                  <RangeInput
                    min={SCALE_LIMITS[0]}
                    max={SCALE_LIMITS[1]}
                    step="1"
                    value={manualScale}
                    disabled={scaleAnimationLocked}
                    onChange={(event) => setPreference.manualScale(Number(event.target.value))}
                    aria-label="Manual Game Boy scale"
                  />
                </label>
                <div>
                  {hints && <small>Scroll over the console to resize.</small>}
                  <button
                    type="button"
                    className="scale-default"
                    data-default={manualScale === DEFAULT_PREFERENCES.manualScale}
                    disabled={scaleAnimationLocked || manualScale === DEFAULT_PREFERENCES.manualScale}
                    onClick={() => setPreference.manualScale(DEFAULT_PREFERENCES.manualScale)}
                  >
                    Reset to 90%
                  </button>
                </div>
              </div>
            )}
          </article>
        </div>
      </section>

      <section className="deck-section">
        <SettingsHeading icon="audio" title="Audio" />
        <div className="advanced-settings">
          <article className="advanced-setting advanced-choice">
            <PresetChoice
              label="Audio buffering" layout="five-way"
              presets={AUDIO_LATENCY_PRESETS}
              value={audioLatency}
              onChange={(value) => {
                setPreference.audioLatency(value);
                flushAudio();
              }}
            />
            <details className="setting-info">
              <summary>How much sound stays ready</summary>
              <p>
                Sets how much completed stereo audio the browser keeps ready before playback
                starts. More room is safer on a busy computer; less room responds faster.
                At 48 kHz, the targets are roughly
                8 ms for Minimal, 16 ms for Low, 27 ms for Balanced, 53 ms for Stable,
                and 85 ms for Deep.
                The browser and audio device add their own output latency after this queue.
              </p>
              <p>
                Minimal and Low react fastest but have the least protection from a busy main thread.
                Stable and Deep absorb longer scheduling stalls. The queue now has a strict
                ceiling, while a narrow interpolated clock correction continuously follows
                the selected target. This repays small scheduling errors without abruptly
                deleting samples or changing the emulated APU&apos;s clock.
              </p>
              <p>
                An underrun means the audio thread ran out of samples and had to restart after
                refilling; an overrun means stale buffered time was trimmed to stop latency
                growing. Try Stable if sound drops. Use Low only when the diagnostic counters
                remain at zero. Minimal is intended for fast desktops with a reliable AudioWorklet;
                the fallback audio path may use one 512-sample browser block instead.
              </p>
              <p><b>Recommended:</b> Balanced for desktop use; Stable for busy or power-limited systems.</p>
            </details>
          </article>
          <article className="advanced-setting">
            <PreferenceToggle offLabel="RAW"
              onClick={() => setPreference.audioFilter((value) => !value)}
              aria-pressed={audioFilter}
            >
              Analog audio coupling
            </PreferenceToggle>
            <details className="setting-info">
              <summary>Why the audio filter exists</summary>
              <p>
                Applies a DC-blocking high-pass stage like the handheld&apos;s output
                coupling capacitors. The filter removes constant speaker offset and slow
                baseline drift from the four-channel mix, which reduces power-on and register
                transition clicks without muting legitimate square, wave, or noise content.
                The production DMG and GBC paths use a deliberately gentle analog curve,
                converted for the browser&apos;s actual sample rate. It removes DC offset and
                clicks without cutting off the quiet tail of a note or boot jingle. The
                revision-specific envelope experiments remain internal to diagnostic
                profiles, so normal playback keeps the established production timing.
              </p>
              <p>
                It runs after NR50/NR51 volume and stereo routing, so duty timing, envelope,
                sweep, length counters, wave RAM, noise LFSR, pitch, and channel placement are
                unchanged. Raw exposes the unfiltered digital mix for waveform diagnostics.
              </p>
              <p><b>Recommended:</b> On for normal listening; Raw for APU debugging.</p>
            </details>
          </article>
        </div>
      </section>

      <section className="deck-section">
        <SettingsHeading icon="timing" title="Timing" />
        <div className="advanced-settings">
          <article className="advanced-setting advanced-choice">
            <PresetChoice
              label="Host catch-up budget" layout="three-way"
              presets={CATCH_UP_BUDGETS}
              value={catchUpBudget}
              onChange={setPreference.catchUpBudget}
            />
            <details className="setting-info">
              <summary>How the emulator catches up</summary>
              <p>
                Controls how much real CPU time one browser refresh may spend catching up
                after the computer stalls: Cool allows 4 ms, Balanced 8 ms, and
                Aggressive 14 ms. Recovery remains cycle-accurate—the core executes every
                missed CPU, timer, PPU, APU, DMA, and mapper step in order.
              </p>
              <p>
                This does not overclock the Game Boy or raise its 59.7275 Hz hardware rate.
                It only decides how quickly wall-clock debt is repaid. Cool reduces heat and
                long tasks; Aggressive reduces prolonged slow motion after a large host pause.
              </p>
              <p><b>Recommended:</b> Balanced. Use Cool for battery life and Aggressive for fast hosts.</p>
            </details>
          </article>
          <article className="advanced-setting advanced-choice">
            <PresetChoice
              label="Frame skipping" layout="four-way"
              presets={FRAME_SKIP_PRESETS}
              value={frameSkip}
              onChange={setPreference.frameSkip}
            />
            <details className="setting-info">
              <summary>What frame skipping actually skips</summary>
              <p>
                Off presents every completed Game Boy frame at its native 59.7275 Hz cadence.
                Skip 1 presents every second frame (about 29.86 Hz); Skip 2 presents every
                third (about 19.91 Hz). Auto presents every frame when there is headroom and
                temporarily skips display uploads while the host is catching up.
              </p>
              <p>
                CPU, PPU, timers, DMA, mappers, input polling, save RAM, and audio still run
                at full hardware speed. Only the final canvas/WebGL presentation is skipped,
                so gameplay timing, audio pitch, input polling, saves, and the emulated LCD
                state remain correct. This is a GPU/presentation relief control, not an
                emulation shortcut.
              </p>
              <p>
                Auto guarantees a fresh display at least every 50 ms while under pressure.
                Fixed skipping is useful for very high-resolution shaders or battery life,
                but motion becomes visibly less smooth.
              </p>
              <p><b>Recommended:</b> Off normally; Auto if the shader or display scale causes stutter.</p>
            </details>
          </article>
          <article className="advanced-setting">
            <PreferenceToggle
              onClick={() => setPreference.backgroundPause((value) => !value)}
              aria-pressed={backgroundPause}
            >
              Pause in background
            </PreferenceToggle>
            <details className="setting-info">
              <summary>What happens in another tab</summary>
              <p>
                Stops the emulated machine when the page becomes hidden. Browsers heavily
                throttle animation callbacks in background tabs; without this guard, the
                scheduler can accumulate wall-clock debt and then spend several refreshes
                catching up while audio queues refill.
              </p>
              <p>
                Returning restores the same emulated cycle and clears stale host timing. Turn
                it off only for games that must deliberately advance while the page is hidden;
                background execution still depends on the browser&apos;s own throttling policy.
              </p>
              <p><b>Recommended:</b> On for stable timing and lower background power use.</p>
            </details>
          </article>
        </div>
      </section>
    </aside>

  );
});
