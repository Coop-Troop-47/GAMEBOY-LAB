import { useRef } from "react";
import { HoldToLoadButton } from "./CartridgeControls";
import { DeskIcon } from "./Desk";
import { formatSavedAt, modelLabel } from "./lib/format";
import { MAX_SLOTS } from "./lib/saveStore";

// The strip under the save ring. It works on whichever cartridge faces the player.
export function SaveDrawer({
  open, onClose, session, cartridge, storage, saves, ring, onAct, keepsPlace, ejectCartridge,
}) {
  const { info, running } = session;
  const { cartridgeBusy } = cartridge;
  const { saveStatus } = storage;
  const {
    saveFeedback, confirmingSlot, saveStateSlot, clearStateSlot, downloadCartridgeSave, importCartridgeSave,
  } = saves;
  const { front, place, count, freeSlot, step, stamp } = ring;
  const saveFileRef = useRef(null);
  const slot = front?.slot ?? null;
  const save = front?.save ?? null;
  const full = freeSlot === null;

  return (
    <aside id="save-drawer" className={`control-deck save-deck ${open ? "open" : ""}`} aria-label="Save options"
      aria-hidden={!open} inert={!open}>
      <div className="ring-title">
        <button type="button" className="ring-turn" aria-label="Previous save" disabled={count < 2} onClick={() => step(-1)}>‹</button>
        <div>
          <h2>{save ? `Slot ${slot + 1}` : "New save"} <span>{place + 1}/{count}</span></h2>
          <p role="status" data-feedback={Boolean(saveFeedback?.slot)}>
            {saveFeedback?.slot || (save
              ? `${modelLabel(save.model)} · ${formatSavedAt(save.savedAt)}`
              : full ? `All ${MAX_SLOTS} slots are used. Clear one first.` : "This exact moment")}
          </p>
        </div>
        <button type="button" className="ring-turn" aria-label="Next save" disabled={count < 2} onClick={() => step(1)}>›</button>
      </div>

      <div className="save-state-slot-actions" key={front?.id}>
        {save ? (
          <>
            <button type="button" onClick={onAct}>Load</button>
            <HoldToLoadButton requiresHold holdVerb="OVERWRITE" confirmName={`save state slot ${slot + 1}`} disabled={!running}
              onConfirm={async () => {
                if (await saveStateSlot(slot)) stamp();
              }}>
              Overwrite
            </HoldToLoadButton>
            <button type="button" className={confirmingSlot === slot ? "confirming" : ""} onClick={() => clearStateSlot(slot)}>
              {confirmingSlot === slot ? "Confirm" : "Clear"}
            </button>
          </>
        ) : (
          <button type="button" className="save-state-save-button" disabled={!running || full} onClick={onAct}
            aria-label={full ? undefined : `Save current game to slot ${freeSlot + 1}`}>
            <DeskIcon name="save" /> Save state
          </button>
        )}
      </div>

      <div className="game-save">
        <p role="status" data-feedback={Boolean(saveFeedback?.battery)}>
          {saveFeedback?.battery || (info.battery ? <>Game’s own save <b>{saveStatus}</b></> : "This game has no save of its own")}
        </p>
        {info.battery && (
          <div className="save-actions">
            <button type="button" aria-label="DOWNLOAD .SAV" onClick={downloadCartridgeSave}><DeskIcon name="download" /> .sav</button>
            <button type="button" aria-label="IMPORT .SAV" onClick={() => saveFileRef.current?.click()}><DeskIcon name="upload" /> .sav</button>
          </div>
        )}
        <input ref={saveFileRef} className="visually-hidden" type="file" accept=".sav,application/octet-stream" tabIndex={-1}
          aria-label="Import cartridge save file"
          onChange={(event) => {
            importCartridgeSave(event.target.files?.[0]);
            event.target.value = "";
          }} />
      </div>

      <HoldToLoadButton className="eject-button" requiresHold holdVerb="EJECT" keepsPlace={keepsPlace}
        disabled={!open || cartridgeBusy} confirmName="cartridge" onConfirm={ejectCartridge}>
        <DeskIcon name="eject" /> Eject
      </HoldToLoadButton>
      <button type="button" className="ring-close" onClick={onClose} aria-label="Close save options"><DeskIcon name="close" /></button>
    </aside>
  );
}
