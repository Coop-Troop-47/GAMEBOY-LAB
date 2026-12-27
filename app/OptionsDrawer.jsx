import { memo, useLayoutEffect, useRef, useState } from "react";
import { CGB_COMPATIBILITY_PALETTES } from "./lib/gameboy";
import { watchReveals } from "./lib/motion";
import { ConsoleIcon, RangeInput, SettingsHeading, PreferenceToggle } from "./Controls";
import { DeskIcon, DrawerHeading, DrawerTabs } from "./Desk";
import { SHELLS, findShell } from "./lib/shells";
import { APP_VERSION } from "./version";
import { BINDING_ORDER, DEFAULT_BINDINGS, DMG_CONTRAST_ADJUSTMENT_LIMIT } from "./usePreferences";

function keyLabel(code) {
  const labels = {
    ArrowRight: "→",
    ArrowLeft: "←",
    ArrowUp: "↑",
    ArrowDown: "↓",
    Enter: "ENTER",
    Space: "SPACE",
    ShiftLeft: "L SHIFT",
    ShiftRight: "R SHIFT",
    ControlLeft: "L CTRL",
    ControlRight: "R CTRL",
  };
  return labels[code] ?? code.replace(/^Key/, "").replace(/^Digit/, "");
}

// The file is missing from the public source, which a plain import would not allow.
const names = Object.values(import.meta.glob("./lib/editionNames.js", { eager: true }))[0]?.EDITION_NAMES;
const shellName = ({ id, label }) => names?.[id] ?? label;

export const OptionsDrawer = memo(function OptionsDrawer({
  preferences, setPreference, model, drawerOpen, closeDrawers, presentationAnimationLocked,
  bindingTarget, setBindingTarget, connectedPad, togglePauseOnMenu, switchModel, chooseShell, switchViewMode,
  chooseCompatibilityPalette, resetPersistence, audioState, startAudio, backupStatus,
  downloadAllSaves, prepareSaveRestore, touch,
}) {
  const {
    theme, hints, surface, viewMode, compatibilityPalette, lcdMode, ghostingEnabled, ghostStrength,
    dmgContrastAdjustment, muted, volume, deskSounds, deskVolume, buttonSounds, keyBindings, pauseOnMenu,
    cgbColorCorrection, autoSwitchToGbc, dmgShell, cgbShell,
  } = preferences;
  const shellColour = model === "dmg" ? dmgShell : cgbShell;
  const backupFileRef = useRef(null);
  const optionsDrawerRef = useRef(null);
  const [optionsPage, setOptionsPage] = useState("Console");
  useLayoutEffect(() => {
    if (drawerOpen) {
      return watchReveals(optionsDrawerRef.current,
        ".deck-section:not([hidden]) > :not(.section-heading, [hidden], input)");
    }
  }, [drawerOpen, optionsPage, model]);

  return (
    <aside
      id="options-drawer"
      ref={optionsDrawerRef}
      className={`control-deck ${drawerOpen ? "open" : ""}`}
      aria-hidden={!drawerOpen}
      inert={!drawerOpen}
    >
      <DrawerHeading title="Options" icon="options" onClose={closeDrawers} />
      <DrawerTabs
        label="Options sections"
        choices={["Console", "Screen & sound", "Controls", "System"]}
        value={optionsPage}
        onChange={(page) => {
          setBindingTarget(null);
          setOptionsPage(page);
        }}
      />
      <section className="deck-section" hidden={optionsPage !== "Console"}>
        <SettingsHeading number="00" icon="chip" title="Hardware">
          Switching models restarts the console
        </SettingsHeading>
        <div className="segmented model-switch" aria-label="Console model">
          <button
            className={model === "dmg" ? "active" : ""}
            onClick={() => switchModel("dmg")}
            aria-pressed={model === "dmg"}
            disabled={presentationAnimationLocked}
          >
            <ConsoleIcon model="dmg" shellColour={dmgShell} />
            <span><b>DMG</b><small>1989</small></span>
          </button>
          <button
            className={model === "cgb" ? "active" : ""}
            onClick={() => switchModel("cgb")}
            aria-pressed={model === "cgb"}
            disabled={presentationAnimationLocked}
          >
            <ConsoleIcon model="cgb" shellColour={cgbShell} />
            <span><b>GBC</b><small>1998</small></span>
          </button>
        </div>
        <div className="shell-picker">
          <span className="option-label">
            Shell colour <b>{shellName(findShell(model, shellColour))}</b>
          </span>
          {[["Shell colour", false], ["Special editions", true]].map(([group, special]) => (
            <div key={group} role="group" aria-label={group}>
              {special && <span className="option-label">{group}</span>}
              {SHELLS[model].filter((shell) => Boolean(shell.special) === special).map((shell) => (
                <button key={shell.id} type="button" aria-label={shellName(shell)} title={shellName(shell)}
                  aria-pressed={shell.id === shellColour} disabled={presentationAnimationLocked}
                  onClick={() => chooseShell(shell.id)}>
                  <ConsoleIcon model={model} shellColour={shell.id} />
                </button>
              ))}
            </div>
          ))}
        </div>
        {model === "cgb" && (
          <label className="palette-picker">
            <span>DMG cartridge palette</span>
            <select
              value={compatibilityPalette}
              onChange={(event) => chooseCompatibilityPalette(event.target.value)}
              aria-label="DMG compatibility palette"
            >
              {CGB_COMPATIBILITY_PALETTES.map((palette) => (
                <option key={palette.id} value={palette.id}>
                  {palette.label} · {palette.buttons}
                </option>
              ))}
            </select>
            <small>Original GBC startup colors · monochrome cartridges only</small>
            {compatibilityPalette !== "auto" && (
              <span className="palette-swatches" aria-hidden="true">
                {CGB_COMPATIBILITY_PALETTES
                  .find((palette) => palette.id === compatibilityPalette)
                  ?.colors.map((color, index) => (
                    <i key={index} style={{ background: `rgb(${color.join(",")})` }} />
                  ))}
              </span>
            )}
          </label>
        )}
        <PreferenceToggle className="auto-gbc-toggle"
          onClick={() => setPreference.autoSwitchToGbc((value) => !value)}
          aria-pressed={autoSwitchToGbc}
        >
          Switch to GBC for Color-only games
        </PreferenceToggle>
      </section>

      <section className="deck-section" hidden={optionsPage !== "Console"}>
        <SettingsHeading number="01" icon="display" title="Presentation">
          Console shell, screen focus, and theme
        </SettingsHeading>
        <div className="option-stack">
          <div>
            <span className="option-label">View</span>
            <div className="segmented two-way" aria-label="Presentation mode">
              <button
                className={viewMode === "console" ? "active" : ""}
                onClick={() => switchViewMode("console")}
                aria-pressed={viewMode === "console"}
                disabled={presentationAnimationLocked}
              >
                Console
              </button>
              <button
                className={viewMode === "screen" ? "active" : ""}
                onClick={() => switchViewMode("screen")}
                aria-pressed={viewMode === "screen"}
                disabled={presentationAnimationLocked}
              >
                Screen only
              </button>
            </div>
          </div>
          <div>
            <span className="option-label">Theme</span>
            <div className="segmented three-way" aria-label="Color theme">
              <button className={theme === "system" ? "active" : ""} onClick={() => setPreference.theme("system")} aria-pressed={theme === "system"}>System</button>
              <button className={theme === "light" ? "active" : ""} onClick={() => setPreference.theme("light")} aria-pressed={theme === "light"}>Light</button>
              <button className={theme === "dark" ? "active" : ""} onClick={() => setPreference.theme("dark")} aria-pressed={theme === "dark"}>Dark</button>
            </div>
          </div>
          {touch && (
            <PreferenceToggle className="touch-controls-toggle"
              onClick={() => setPreference.touchControls((value) => !value)}
              aria-label="On-screen controls in screen-only mode"
              aria-pressed={preferences.touchControls}
            >
              On-screen controls
            </PreferenceToggle>
          )}
          <div className="surface-picker">
            <span className="option-label">Background</span>
            <div className="segmented three-way" aria-label="Background">
              {["grid", "plain", "wood"].map(name => (
                <button key={name} className={surface === name ? "active" : ""}
                  onClick={() => setPreference.surface(name)} aria-pressed={surface === name}>
                  {name === "wood" ? "Tabletop" : name === "grid" ? "Grid" : "Plain"}
                </button>
              ))}
            </div>
          </div>
          <PreferenceToggle className="hints-toggle"
            onClick={() => setPreference.hints(value => !value)}
            aria-label="Show hints"
            aria-pressed={hints}
          >
            Show hints
          </PreferenceToggle>
        </div>
      </section>

      <section className="deck-section" hidden={optionsPage !== "Screen & sound"}>
        <SettingsHeading number="02" icon="lcd" title="LCD response">
          Pixel grid and independent persistence
        </SettingsHeading>
        <div className="segmented lcd-options" aria-label="LCD processing mode">
          {[
            ["sharp", "Sharp"],
            ["response", "LCD"],
          ].map(([value, label]) => (
            <button
              key={value}
              className={lcdMode === value ? "active" : ""}
              onClick={() => {
                setPreference.lcdMode(value);
                resetPersistence();
              }}
              aria-pressed={lcdMode === value}
            >
              {label}
            </button>
          ))}
        </div>
        <PreferenceToggle className="ghosting-toggle"
          onClick={() => {
            setPreference.ghostingEnabled((value) => !value);
            resetPersistence();
          }}
          aria-pressed={ghostingEnabled}
        >
          Ghosting
        </PreferenceToggle>
        <label className="range-control ghost-strength-control">
          <span><b>Ghosting strength</b><output>{ghostStrength}%</output></span>
          <RangeInput
            min="8"
            max="72"
            value={ghostStrength}
            disabled={!ghostingEnabled}
            onChange={(event) => setPreference.ghostStrength(Number(event.target.value))}
            aria-label="Ghosting strength"
          />
        </label>
        {model === "dmg" && (
          <label className="range-control dmg-contrast-control">
            <span>
              <b>Game Boy contrast</b>
              <output>
                {dmgContrastAdjustment >= 0 ? "+" : ""}
                {dmgContrastAdjustment}
              </output>
            </span>
            <RangeInput
              min={-DMG_CONTRAST_ADJUSTMENT_LIMIT}
              max={DMG_CONTRAST_ADJUSTMENT_LIMIT}
              step="1"
              value={dmgContrastAdjustment}
              onChange={(event) => setPreference.dmgContrastAdjustment(Number(event.target.value))}
              aria-label="Game Boy contrast adjustment"
            />
          </label>
        )}
        <PreferenceToggle offLabel="RAW"
          onClick={() => {
            setPreference.cgbColorCorrection((value) => !value);
          }}
          aria-pressed={cgbColorCorrection}
        >
          GBC LCD color correction
        </PreferenceToggle>
        <details className="setting-info">
          <summary>Why the GBC colours look different</summary>
          <p>
            Keeps the colours closer to an original reflective GBC screen. Turn it off when
            you want the game&apos;s decoded colours exactly as the cartridge provides them.
            The correction models the dimmer, cross-coupled response of the original panel;
            Raw keeps decoded cartridge colours untouched for clean captures.
          </p>
        </details>
      </section>

      <section className="deck-section" hidden={optionsPage !== "Screen & sound"}>
        <SettingsHeading number="03" icon="audio" title="Audio">
          Browser output · {muted ? "Muted" : audioState}
        </SettingsHeading>
        <PreferenceToggle className="sound-toggle"
          onClick={() => {
            startAudio();
            setPreference.muted((value) => !value);
          }}
          aria-pressed={!muted}
        >
          Game sound
        </PreferenceToggle>
        <label className="range-control">
          <span><b>Volume</b><output>{volume}%</output></span>
          <RangeInput
            min="0"
            max="100"
            value={volume}
            onChange={(event) => setPreference.volume(Number(event.target.value))}
            aria-label="Audio volume"
          />
        </label>
        <PreferenceToggle
          onClick={() => setPreference.deskSounds((value) => !value)}
          aria-pressed={deskSounds}
        >
          Desk sounds
        </PreferenceToggle>
        <label className="range-control">
          <span><b>Desk volume</b><output>{deskVolume}%</output></span>
          <RangeInput
            min="0"
            max="100"
            value={deskVolume}
            disabled={!deskSounds}
            onChange={(event) => setPreference.deskVolume(Number(event.target.value))}
            aria-label="Desk sound volume"
          />
        </label>
        <PreferenceToggle
          onClick={() => setPreference.buttonSounds((value) => !value)}
          aria-pressed={buttonSounds}
          disabled={!deskSounds}
        >
          Button sounds
        </PreferenceToggle>
        <details className="setting-info">
          <summary>What desk sounds are</summary>
          <p>
            Chiptune sounds for cartridges, drawers, menus and the robotic arms. They are
            separate from the game&apos;s sound, so muting one leaves the other on. The D-pad
            and buttons have their own switch, and stay quiet in screen-only mode on a desktop.
          </p>
        </details>
      </section>

      <section className="deck-section controls-section" hidden={optionsPage !== "Controls"}>
        <SettingsHeading number="04" icon="controls" title="Controls">
          Click a key, then press its replacement
        </SettingsHeading>
        <p className="key-hint controls-key-hint">
          <span>KEYS</span>
          {BINDING_ORDER.map((button) => (
            <span key={button}>
              <kbd>{keyLabel(keyBindings[button])}</kbd>
              <b className={["up", "down", "left", "right"].includes(button)
                ? "direction-name"
                : undefined}
              >
                {button.toUpperCase()}
              </b>
            </span>
          ))}
        </p>
        <div className="keybind-grid" aria-label="Keyboard bindings">
          {BINDING_ORDER.map((button) => (
            <div key={button}>
              <span>{button.toUpperCase()}</span>
              <button
                className={bindingTarget === button ? "listening" : ""}
                onClick={() => setBindingTarget((current) => current === button ? null : button)}
                aria-label={`Bind ${button}`}
              >
                {bindingTarget === button ? "PRESS KEY…" : keyLabel(keyBindings[button])}
              </button>
            </div>
          ))}
        </div>
        <button
          className="reset-bindings"
          onClick={() => {
            setPreference.keyBindings(DEFAULT_BINDINGS);
            setBindingTarget(null);
          }}
        >
          RESET KEYBINDS
        </button>
        <div className={`gamepad-status ${connectedPad ? "connected" : ""}`} role="status">
          <span>GAMEPAD</span>
          <b>{connectedPad || "Press any button on your pad to connect it"}</b>
        </div>
        <p className="key-hint gamepad-hint">
          <span>MOVE</span> D-pad or left stick<br />
          <span>A</span> Right or top button<br />
          <span>B</span> Bottom or left button<br />
          <span>START, SELECT</span> The two small centre buttons
        </p>
      </section>

      <section className="deck-section" hidden={optionsPage !== "System"}>
        <SettingsHeading number="05" icon="behavior" title="App behavior">
          GAMEBOY LAB · v{APP_VERSION}
        </SettingsHeading>
        <PreferenceToggle
          onClick={togglePauseOnMenu}
          aria-pressed={pauseOnMenu}
        >
          Opening a drawer pauses gameplay
        </PreferenceToggle>
        <details className="setting-info">
          <summary>What happens when a drawer opens</summary>
          <p>
            When this is on, the whole emulated machine pauses before a drawer moves and
            resumes from the same machine cycle when it closes. Turn it off only if you
            deliberately want a game to keep running while you change settings.
          </p>
        </details>
      </section>

      <section className="deck-section app-data-section" hidden={optionsPage !== "System"}>
        <SettingsHeading number="06" icon="data" title="App data">
          Back up or restore your library’s saves
        </SettingsHeading>
        <p className="backup-copy">
          One file holds your game saves, clock data and save states. Games, artwork and preferences stay on this device.
        </p>
        <div className="backup-restore-actions app-data-actions">
          <button type="button" onClick={downloadAllSaves} aria-label="DOWNLOAD ALL SAVES">
            <DeskIcon name="download" /> Download saves
          </button>
          <button type="button" onClick={() => backupFileRef.current?.click()} aria-label="RESTORE BACKUP">
            <DeskIcon name="restore" /> Restore backup
          </button>
        </div>
        {backupStatus !== "READY" && <p className="app-data-status" role="status">{backupStatus}</p>}
        <input
          ref={backupFileRef}
          className="visually-hidden"
          type="file"
          accept=".json,application/json"
          aria-label="Restore all GAMEBOY LAB saves from backup"
          onChange={(event) => {
            prepareSaveRestore(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <details className="setting-info">
          <summary>What a restore replaces</summary>
          <p>
            Restoring replaces all saves in this browser. We check the file and show how many
            games and records it contains before you confirm. Download your current saves first
            if you want to keep a copy.
          </p>
        </details>
      </section>

    </aside>

  );
});
