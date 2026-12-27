import { CaptureControl } from "./CaptureControl";
import { BrandMark } from "./Controls";
import { DeskIcon, Wordmark } from "./Desk";
import { modelLabel } from "./lib/format";

export function Topbar({
  session, cartridge, audio, display, muted, setMuted, viewMode, switchViewMode, drawer, changeDrawer,
  settingsLocked, navigationLocked, presentationAnimationLocked, setMessage,
}) {
  const { model, running, paused, resumeOffer, romNameRef } = session;
  const { cartridgeSwitching, cartridgeStarting, cartridgeBusy, cartridgeScreenCovered } = cartridge;
  const { startAudio } = audio;
  return (
    <header className="topbar">
      <div className="brand-lockup">
        <BrandMark />
        <Wordmark />
      </div>
      <div className="desk-tools">
        <div className="desk-status" role="status" data-live={running && !paused}>
          <i />{cartridgeSwitching ? (cartridgeStarting ? "Inserting" : "Ejecting") : cartridgeStarting ? "Starting" : resumeOffer ? "Resume?" : paused ? "Paused" : running ? modelLabel(model) + " · Running" : "Awaiting cartridge"}
        </div>
        <button className="desk-button sound-button" aria-label={muted ? "Unmute" : "Mute"} title={muted ? "Unmute" : "Mute"}
          onClick={() => { startAudio(); setMuted(value => !value); }}>
          <DeskIcon name={muted ? "silent" : "sound"} />
        </button>
        <CaptureControl audio={audio} display={display} model={model} dmgContrast={display.sharpDmgContrast}
          running={running} paused={paused} busy={cartridgeBusy || cartridgeScreenCovered || Boolean(resumeOffer)}
          gameNameRef={romNameRef} onMessage={setMessage} />
        <button className="desk-button" aria-label={viewMode === "screen" ? "Show console" : "Screen only"}
          title={viewMode === "screen" ? "Show console" : "Screen only"} disabled={navigationLocked || presentationAnimationLocked}
          onClick={() => switchViewMode(viewMode === "screen" ? "console" : "screen")}>
          <DeskIcon name={viewMode === "screen" ? "shrink" : "expand"} />
        </button>
        <button className="desk-button" disabled={settingsLocked} onClick={() => changeDrawer("options")} aria-label="Options" aria-expanded={drawer === "options"} aria-controls="options-drawer">
          <DeskIcon name="options" /><span>Options</span>
        </button>
        <button className="desk-button" disabled={settingsLocked} onClick={() => changeDrawer("emulation")} aria-label="Emulation" aria-expanded={drawer === "emulation"} aria-controls="emulation-drawer">
          <DeskIcon name="chip" /><span>Emulation</span>
        </button>
      </div>
    </header>
  );
}
