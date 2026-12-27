import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { CGB_COMPATIBILITY_PALETTES, GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./lib/gameboy";
import { modelLabel } from "./lib/format";
import { saveStore } from "./lib/saveStore";
import { createEmulator } from "./lib/session";
import { CartridgeDock } from "./CartridgeControls";
import { CataloguingOverlay } from "./CataloguingOverlay";
import { SafetyPrompt, UpdatePrompt } from "./Controls";
import { TrayHandle } from "./Desk";
import { EmulationDrawer } from "./EmulationDrawer";
import { Handheld } from "./Handheld";
import { Hint } from "./Hint";
import { RomLibraryDrawer } from "./LibraryDrawer";
import { OptionsDrawer } from "./OptionsDrawer";
import { SaveDrawer } from "./SaveDrawer";
import { SaveRing } from "./SaveRing";
import { TechnicalReadout } from "./TechnicalReadout";
import { Topbar } from "./Topbar";
import { TouchDeck } from "./TouchDeck";
import { useCartridge } from "./useCartridge";
import { useCartridgeLoader } from "./useCartridgeLoader";
import { useCatalogue } from "./useCatalogue";
import { useConsoleChange } from "./useConsoleChange";
import { useConsoleLayout } from "./useConsoleLayout";
import { useDeskSounds } from "./useDeskSounds";
import { useDeskTheme } from "./useDeskTheme";
import { useDrawers } from "./useDrawers";
import { useEscape } from "./useEscape";
import { useFrameLoop } from "./useFrameLoop";
import { useGameAudio } from "./useGameAudio";
import { useGameInput } from "./useGameInput";
import { useLcd } from "./useLcd";
import { useLibrary } from "./useLibrary";
import { useMediaQuery } from "./useMediaQuery";
import { blockNavigation, useMotionLock } from "./useMotionLock";
import { useTray } from "./useTray";
import { usePause } from "./usePause";
import { usePreferences } from "./usePreferences";
import { useResumeMenu } from "./useResumeMenu";
import { useSaveCenter } from "./useSaveCenter";
import { useSaveRing } from "./useSaveRing";
import { useSaveStorage } from "./useSaveStorage";
import { useSession } from "./useSession";
import { useShellColour } from "./useShellColour";
import { useUpdateCheck } from "./useUpdateCheck";

const TOUCH_MEDIA = "(pointer: coarse)";
const PHONE_MEDIA = "(pointer: coarse) and (max-width: 740px), (pointer: coarse) and (max-height: 530px)";
const SIDEWAYS_MEDIA = "(pointer: coarse) and (max-height: 530px) and (min-aspect-ratio: 3/2)";
const TECHNICAL_READOUT_MEDIA = "(min-width: 1180px)";
// Small windows in either orientation, where an open drawer hides the console.
const DRAWER_COVERS_MEDIA = "(max-width: 620px), (max-width: 1149px) and (max-height: 500px)";

// Puts the desk together. Each job lives in its own hook; this decides what
// blocks what, and hands the pieces to one another.
export default function Emulator() {
  const [preferences, setPreference] = usePreferences();
  const {
    theme, hints, surface, viewMode, libraryView, librarySort, compatibilityPalette,
    muted, volume, keyBindings, pauseOnMenu, integerScaling, manualScale, autoSwitchToGbc,
    backgroundPause, offerResume, audioFilter, audioLatency,
    showTechnicalReadout: technicalReadoutRequested,
  } = preferences;
  useDeskSounds({ enabled: preferences.deskSounds, volume: preferences.deskVolume });

  const session = useSession(compatibilityPalette);
  const {
    emulatorRef, romRef, runningRef, pausedRef, modelRef, boot, clock,
    model, info, status, setStatus, running, paused, pauseReason, diagnostics, setDiagnostics, resumeOffer,
  } = session;
  const cartridge = useCartridge({ hints, romRef });
  const {
    cartridgeSwitchingRef, cartridgeStartingRef, pauseOnStartupRef, hintsRef,
    cartridgePresent, cartridgeInserting, insertionHoldsGame, cartridgeSwitching, cartridgeStarting, cartridgeBusy,
    cartridgePreflight, cartridgeScreenCovered, revealCartridgeScreen, cartridgeName, cartridgeKind,
    cartridgeArtwork, cartridgeAnimationKey, replayCartridgeInsertion, showSaveTooltip, saveTooltipFading,
  } = cartridge;

  const fileRef = useRef(null);
  const deviceRigRef = useRef(null);
  const menuInputRef = useRef(null);

  const touch = useMediaQuery(TOUCH_MEDIA);
  const phone = useMediaQuery(PHONE_MEDIA);
  const controlsBeside = useMediaQuery("(orientation: landscape)");
  const sideways = useMediaQuery(SIDEWAYS_MEDIA);
  // Which case the console is drawn in. Only phones move the parts for thumbs.
  const form = sideways ? "wide" : phone ? "upright" : "real";
  const technicalReadoutSupported = useMediaQuery(TECHNICAL_READOUT_MEDIA);
  const drawerHidesConsole = useMediaQuery(DRAWER_COVERS_MEDIA);
  const showTechnicalReadout = technicalReadoutSupported && technicalReadoutRequested;
  const keepsPlace = offerResume && saveStore.usesDatabase;
  const shellColour = model === "dmg" ? preferences.dmgShell : preferences.cgbShell;

  const [message, setMessage] = useState("");
  const clearMessage = useCallback(() => setMessage(""), []);

  const [pickedCart, setPickedCart] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [drawer, setDrawer] = useState(null);
  const drawerOpen = drawer === "options";
  const emulationDrawerOpen = drawer === "emulation";
  const libraryDrawerOpen = drawer === "library";
  const saveDrawerOpen = drawer === "saves";
  const anyDrawerOpen = drawer !== null;
  const menuHoldsGame = pauseOnMenu || saveDrawerOpen;
  const { tray, trayOut, trayRef, pullTray } = useTray(libraryDrawerOpen, Boolean(pickedCart));
  const library = useLibrary();
  const {
    libraryRoms, libraryCount, libraryReady, libraryStatus, libraryQuery, setLibraryQuery, libraryFilter, setLibraryFilter,
    removingLibraryId, setRemovingLibraryId, deletingLibraryId, activeLibraryId, removeFromLibrary,
  } = library;

  const [viewModeTransition, setViewModeTransition] = useState("");
  const [motionRunning, lockUntil] = useMotionLock();
  const [ringReturning, setRingReturning] = useState(false);
  const motionLocked = motionRunning || ringReturning;
  // Only block settings while another action owns the physical console.
  // Drawer slides, highlights and reveal effects can all be interrupted.
  const [queuedModel, setQueuedModel] = useState(null);
  const [queuedShell, setQueuedShell] = useState(null);
  const [wornShell, shellTurning] = useShellColour({
    rigRef: deviceRigRef, model, colour: shellColour, wide: sideways, viewMode, lockUntil,
  });
  const presentationAnimationLocked = Boolean(
    viewModeTransition
    || cartridgeSwitching
    || cartridgePreflight
    || cartridgeInserting
    || showSaveTooltip
    || saveTooltipFading
  );
  const display = useLcd({
    preferences, emulatorRef, runningRef, modelRef, cartridgeSwitchingRef, model, running, paused,
    pauseReason, dragging, cartridgePresent, cartridgeSwitching, cartridgeBusy,
    cartridgeScreenCovered, excited: Boolean(pickedCart), resumeOffer,
  });
  const {
    canvasRef, transitionCanvasRef, sourceCanvasRef, screenFrameRef, lcdRendererRef, presentFrame,
    resetPersistence,
  } = display;
  const settingsLockedBase = Boolean(viewModeTransition || cartridgeSwitching || motionLocked || queuedModel || queuedShell);
  const {
    consoleWrapRef, captureConsoleSwap, shell, consoleScale, screenGeometry, consoleOffsetY, cartridgeHovered,
    setCartridgeHovered, switchViewMode, viewModeQueued, resizeWithWheel, scaleToast, resolvedFrameWidth,
    resolvedContentWidth, resolvedBezelWidth,
  } = useConsoleLayout({
    model, form, viewMode, viewModeTransition, setViewModeTransition, setViewMode: setPreference.viewMode, integerScaling,
    manualScale, setManualScale: setPreference.manualScale, anyDrawerOpen, cartridgePresent, cartridgeInserting,
    showSaveTooltip, cartridgePreflight, presentationAnimationLocked,
    scaleAnimationLocked: presentationAnimationLocked || settingsLockedBase || cartridgeStarting,
    screenFrameRef, deviceRigRef, lcdRendererRef, replayCartridgeInsertion, lockUntil, tray,
  });
  const settingsLocked = settingsLockedBase || viewModeQueued;
  const navigationLocked = settingsLocked || cartridgeStarting;
  // The game stands still while the arms move the LCD, until the cartridge is
  // back in, and until the console is back after the save ring. This is not a
  // pause, so nothing on the desk or the LCD says so.
  const gameHeld = Boolean(viewModeTransition || ringReturning || shellTurning || queuedShell || (cartridgeInserting && insertionHoldsGame && !cartridgeBusy));
  const audio = useGameAudio({
    emulatorRef, cartridgeSwitchingRef, model, muted, volume, audioFilter, audioLatency, paused: paused || gameHeld,
    idle: libraryReady && !anyDrawerOpen && !navigationLocked && !running,
  });
  const { audioRef, audioState, startAudio, flushAudio } = audio;
  const newEmulator = useCallback(
    (nextModel) => createEmulator(nextModel, compatibilityPalette, audioRef.current.context?.sampleRate),
    [audioRef, compatibilityPalette],
  );
  const {
    bindingTarget, setBindingTarget, pressedButtons, pressButton, connectedPad, pollGamepads,
  } = useGameInput({
    emulatorRef, startAudio, keyBindings, setKeyBindings: setPreference.keyBindings, menuInputRef,
    // Full screen has no buttons to hear, unless they are on a touch screen.
    buttonSounds: preferences.buttonSounds && (viewMode === "console" || touch),
  });
  const scaleAnimationLocked = presentationAnimationLocked || navigationLocked;

  const pause = usePause({ session, flushAudio, anyDrawerOpen, pauseOnMenu: menuHoldsGame, backgroundPause });
  const storage = useSaveStorage({ session, offerResume });
  const { saveWarning, setSaveWarning, saveDataRevision, readStoredBattery } = storage;
  const saves = useSaveCenter({
    session, cartridgeSwitchingRef, storage, pause, audio, display, libraryRoms, newEmulator,
    anyDrawerOpen, pauseOnMenu: menuHoldsGame, saveDrawerOpen, setMessage,
  });
  const {
    setSaveFeedback, setConfirmingSlot, backupStatus, pendingRestore,
    downloadAllSaves, prepareSaveRestore, cancelSaveRestore, restoreAllSaves,
  } = saves;
  const {
    changeDrawer, openLibraryDrawer, openSaveDrawer, closeDrawers, togglePauseOnMenu, finishCartridgeStartup,
  } = useDrawers({
    session, cartridge, pause, anyDrawerOpen, setDrawer, deviceRigRef, pauseOnMenu,
    setPauseOnMenu: setPreference.pauseOnMenu, setCartridgeHovered, setBindingTarget, setPickedCart,
    setConfirmingSlot, setRemovingLibraryId,
  });
  const {
    cataloguing, catalogueFile, unsupportedCart, setUnsupportedCart, dismissUnsupportedCart,
  } = useCatalogue({
    session, cartridge, pause, library, newEmulator, closeDrawers, openLibraryDrawer, setMessage,
  });
  const { loadLibraryRom, dropCartridge, ejectCartridge } = useCartridgeLoader({
    session, cartridge, storage, pause, library, audio, display, captureConsoleSwap, deviceRigRef,
    autoSwitchToGbc, newEmulator, offerResume, navigationLocked, saveDrawerOpen, closeDrawers,
    setCartridgeHovered, setConfirmingSlot, setSaveFeedback, setUnsupportedCart, setMessage,
  });
  const forgetPrompts = useCallback(() => {
    setConfirmingSlot(null);
    setSaveFeedback(null);
  }, [setConfirmingSlot, setSaveFeedback]);
  const ring = useSaveRing({ open: saveDrawerOpen, saveSlots: storage.saveSlots, onTurn: forgetPrompts });
  useLayoutEffect(() => setRingReturning(ring.returning), [ring.returning]);
  // A hint about the game would outlive it, and can cover the button that confirms.
  const removeCartridge = useCallback((id) => {
    clearMessage();
    removeFromLibrary(id);
  }, [clearMessage, removeFromLibrary]);
  // Choosing the front cartridge saves this moment into it, or plays the one it holds.
  const actOnFrontCart = async () => {
    const slot = ring.front?.slot ?? null;
    if (!running || !ring.front) return;
    if (slot !== null) {
      if (await saves.loadStateSlot(slot)) {
        ring.loadedRef.current = true;
        closeDrawers();
      }
    } else if (ring.freeSlot !== null && await saves.saveStateSlot(ring.freeSlot)) ring.stamp();
  };
  const {
    pendingModel, switchModel, cancelModelSwitch, confirmModelSwitch, chooseShell,
  } = useConsoleChange({
    session, cartridge, storage, pause, display, captureConsoleSwap, newEmulator, pauseOnMenu,
    viewMode, shellColour, setPreference, anyDrawerOpen, drawerHidesConsole, closeDrawers, presentationAnimationLocked,
    queuedModel, setQueuedModel, queuedShell, setQueuedShell, setMessage,
  });
  const { highlightStart, chooseStart } = useResumeMenu({
    session, cartridge, pause, audio, readStoredBattery, resetPersistence, captureConsoleSwap, newEmulator,
    anyDrawerOpen, pauseOnMenu: menuHoldsGame, menuInputRef, setMessage,
  });

  const chooseCompatibilityPalette = useCallback((id) => {
    setPreference.compatibilityPalette(id);
    const emulator = emulatorRef.current;
    emulator.setCompatibilityPalette(id);
    if (romRef.current) {
      lcdRendererRef.current?.resetPersistence();
      presentFrame();
    }
    if (!hintsRef.current) return;
    const selected = CGB_COMPATIBILITY_PALETTES.find((palette) => palette.id === id);
    setMessage(
      id === "auto"
        ? "Automatic palette"
        : `${selected?.label ?? "Selected"} palette`,
    );
  }, [presentFrame, setPreference]);

  const addRom = useCallback(() => {
    startAudio();
    fileRef.current?.click();
  }, [startAudio]);

  const resolvedTheme = useDeskTheme(theme);
  useFrameLoop({
    active: running && !paused && !gameHeld && !cartridgeSwitching, held: gameHeld,
    emulatorRef, runningRef, pausedRef, cartridgeSwitchingRef, cartridgeStartingRef, pauseOnStartupRef,
    clock, boot, audio, display, title: info.title, preferences, showTechnicalReadout,
    finishCartridgeStartup, revealCartridgeScreen, setDiagnostics, setStatus, pollGamepads,
  });
  useEscape({
    settingsLocked, anyDrawerOpen, closeDrawers, bindingTarget, pendingModel, cancelModelSwitch,
    pendingRestore, cancelSaveRestore, unsupportedCart, dismissUnsupportedCart,
  });
  const [availableUpdate, setAvailableUpdate] = useUpdateCheck();

  return (
    <main
      className={`app-shell theme-${resolvedTheme} ${viewMode === "screen" ? "screen-only" : ""} ${phone ? "phone" : ""} ${sideways ? "sideways" : ""} ${touch && preferences.touchControls ? `controls-${controlsBeside ? "beside" : "below"}` : ""} ${paused ? "is-paused" : ""} ${cartridgeSwitching ? "is-cartridge-switching" : ""} ${cartridgeStarting ? "is-cartridge-starting" : ""} ${anyDrawerOpen ? "drawer-open" : ""} ${showTechnicalReadout ? "technical-open" : ""}`}
      data-surface={surface}
      data-hints={hints}
      aria-busy={cartridgeBusy}
      onDragEnter={(event) => {
        event.preventDefault();
        if (!navigationLocked && event.dataTransfer.types.includes("Files")) setDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (navigationLocked) return;
        if (event.dataTransfer.files.length) catalogueFile(event.dataTransfer.files[0]);
      }}
    >
      <Topbar
        session={session}
        cartridge={cartridge}
        audio={audio}
        display={display}
        muted={muted}
        setMuted={setPreference.muted}
        viewMode={viewMode}
        switchViewMode={switchViewMode}
        drawer={drawer}
        changeDrawer={changeDrawer}
        settingsLocked={settingsLocked}
        navigationLocked={navigationLocked}
        presentationAnimationLocked={presentationAnimationLocked}
        setMessage={setMessage}
      />
      <span className="visually-hidden">
        {cartridgeSwitching ? "Changing cartridge" : cartridgeStarting ? "Starting game" : resumeOffer ? status : paused ? "Paused" : status}
      </span>

      <Hint className="desk-message" text={cataloguing ? "" : message} onRead={clearMessage} />
      {saveWarning && (
        <div className="desk-message save-warning" role="alert">
          <span>{saveWarning}</span>
          <button type="button" aria-label="Dismiss save warning" onClick={() => setSaveWarning("")}>×</button>
        </div>
      )}
      <TechnicalReadout
        audioLatency={audioLatency}
        audioState={audioState}
        diagnostics={diagnostics}
        frameSkip={preferences.frameSkip}
        info={info}
        model={model}
        paused={paused}
        running={running}
        visible={showTechnicalReadout}
      />

      <input
        ref={fileRef}
        className="visually-hidden"
        type="file"
        accept=".gb,.gbc,application/octet-stream"
        disabled={cartridgeBusy}
        onChange={(event) => {
          catalogueFile(event.target.files?.[0]);
          event.target.value = "";
        }}
        aria-label="Choose a Game Boy ROM"
      />
      <section
        className="workspace"
        role="group"
        aria-label="Emulator workspace"
        aria-disabled={motionLocked || undefined}
        onClickCapture={motionLocked ? blockNavigation : undefined}
        onPointerDownCapture={motionLocked ? blockNavigation : undefined}
        onKeyDownCapture={motionLocked ? blockNavigation : undefined}
        ref={trayRef}
        data-tray-open={libraryDrawerOpen}
        style={{ "--console-width": `${viewMode === "screen" ? resolvedFrameWidth : shell.width * consoleScale}px` }}
      >
        <TrayHandle tray={tray} onPull={pullTray} count={libraryCount} open={libraryDrawerOpen} disabled={navigationLocked}
          onOpen={openLibraryDrawer} onClose={closeDrawers} />
        <SaveRing open={saveDrawerOpen} ejecting={cartridgeSwitching} ring={ring} rigRef={deviceRigRef}
          moment={saves.saveMoment} artwork={cartridgeArtwork} cartridgeKind={cartridgeKind}
          onAct={actOnFrontCart} onDismiss={closeDrawers} onReopen={openSaveDrawer} />
        <div
          ref={consoleWrapRef}
          className={`console-wrap model-${model} ${integerScaling ? "integer-scale" : "flexible-scale"} ${viewModeTransition ? `view-${viewModeTransition}` : ""} ${dragging ? "is-dragging" : ""} ${cartridgePresent ? "has-cartridge" : ""} ${cartridgeSwitching ? "cartridge-changing" : ""} ${cartridgeScreenCovered ? "cartridge-screen-covered" : ""} ${cartridgeHovered ? "cartridge-hovered" : ""} ${cartridgePreflight ? "cartridge-preflight" : ""} ${cartridgeInserting ? "cartridge-inserting" : ""} ${showSaveTooltip || cartridgePreflight ? "tooltip-visible" : ""}`}
          onWheel={resizeWithWheel}
          style={{
            "--console-scale": consoleScale,
            "--screen-only-scale": integerScaling ? 1 : manualScale / 100,
            "--console-offset-y": `${consoleOffsetY}px`,
            "--console-offset-local": `${consoleOffsetY / Math.max(consoleScale, 0.001)}px`,
            "--shell-base-height": `${shell.height}px`,
            "--shell-base-width": `${shell.width}px`,
            "--lens-left": `${shell.lens[0]}px`,
            "--lens-top": `${shell.lens[1]}px`,
            "--lens-width": `${shell.lens[2]}px`,
            "--lens-height": `${shell.lens[3]}px`,
            "--lcd-bezel-width": `${resolvedBezelWidth}px`,
            "--screen-frame-width": `${resolvedFrameWidth}px`,
            "--screen-frame-height": `${(
              resolvedContentWidth * GAMEBOY_HEIGHT / GAMEBOY_WIDTH
              + resolvedBezelWidth * 2
            )}px`,
          }}
        >
          <div className="device-rig" tabIndex={-1} ref={deviceRigRef} data-target={pickedCart ? "insert" : undefined}>
            <div className="flight-layer" aria-hidden="true" />
            {pickedCart && <div className="drop-ring" aria-hidden="true"><span>Drop to insert</span></div>}
            {cartridgePresent && (
              <CartridgeDock
                animationKey={cartridgeAnimationKey}
                cartridgeArtwork={cartridgeArtwork}
                cartridgeKind={cartridgeKind}
                cartridgeName={cartridgeName}
                disabled={navigationLocked}
                inserting={cartridgeSwitching || cartridgeInserting || cartridgePreflight}
                onHoverChange={setCartridgeHovered}
                onOpenSaves={openSaveDrawer}
                showTooltip={showSaveTooltip}
              />
            )}
            <Handheld
              hints={hints}
              viewMode={viewMode}
              form={form === "wide" && viewMode === "screen" ? "upright" : form}
              canvasRef={canvasRef}
              transitionCanvasRef={transitionCanvasRef}
              sourceCanvasRef={sourceCanvasRef}
              screenFrameRef={screenFrameRef}
              model={model}
              shellColour={wornShell}
              shellLayout={shell}
              running={running}
              paused={paused}
              pauseReason={pauseReason}
              resumeOffer={resumeOffer}
              highlightStart={highlightStart}
              chooseStart={chooseStart}
              screenGeometry={screenGeometry}
              pressedButtons={pressedButtons}
              cartridgePresent={cartridgePresent}
              cartridgeSwitching={cartridgeSwitching}
              cartridgeScreenCovered={cartridgeScreenCovered}
              cartridgeBusy={cartridgeBusy}
              openLibraryDrawer={openLibraryDrawer}
              pressButton={pressButton}
            />
          </div>
        </div>

        {touch && (viewMode === "screen" || (viewModeTransition === "zoom-out" && preferences.touchControls)) && (
          <TouchDeck
            model={model}
            shellColour={wornShell}
            beside={controlsBeside}
            state={viewMode !== "screen" ? "leaving" : saveDrawerOpen || !preferences.touchControls ? "away" : viewModeTransition ? "arriving" : "ready"}
            pressedButtons={pressedButtons}
            pressButton={pressButton}
          />
        )}

        <RomLibraryDrawer
          onDrop={dropCartridge}
          onPickUp={setPickedCart}
          rigRef={deviceRigRef}
          activeLibraryId={activeLibraryId}
          cartridgePresent={cartridgePresent}
          keepsPlace={keepsPlace}
          interactionLocked={cartridgeBusy}
          deletingLibraryId={deletingLibraryId}
          libraryFilter={libraryFilter}
          libraryQuery={libraryQuery}
          libraryReady={libraryReady}
          libraryRoms={libraryRoms}
          librarySort={librarySort}
          libraryStatus={libraryStatus}
          libraryView={libraryView}
          loadLibraryRom={loadLibraryRom}
          onAddRom={addRom}
          onClose={closeDrawers}
          onFilter={setLibraryFilter}
          onQuery={setLibraryQuery}
          onRemove={removeCartridge}
          onSort={setPreference.librarySort}
          onView={setPreference.libraryView}
          open={libraryDrawerOpen}
          out={trayOut}
          removingLibraryId={removingLibraryId}
          saveDataRevision={saveDataRevision}
          tray={tray}
        />

        <OptionsDrawer
          preferences={preferences}
          setPreference={setPreference}
          model={model}
          drawerOpen={drawerOpen}
          closeDrawers={closeDrawers}
          presentationAnimationLocked={presentationAnimationLocked}
          bindingTarget={bindingTarget}
          setBindingTarget={setBindingTarget}
          connectedPad={connectedPad}
          togglePauseOnMenu={togglePauseOnMenu}
          switchModel={switchModel}
          chooseShell={chooseShell}
          switchViewMode={switchViewMode}
          touch={touch}
          chooseCompatibilityPalette={chooseCompatibilityPalette}
          resetPersistence={resetPersistence}
          audioState={audioState}
          startAudio={startAudio}
          backupStatus={backupStatus}
          downloadAllSaves={downloadAllSaves}
          prepareSaveRestore={prepareSaveRestore}
        />

        <EmulationDrawer
          preferences={preferences}
          setPreference={setPreference}
          technicalReadoutSupported={technicalReadoutSupported}
          showTechnicalReadout={showTechnicalReadout}
          emulationDrawerOpen={emulationDrawerOpen}
          flushAudio={flushAudio}
          scaleAnimationLocked={scaleAnimationLocked}
          closeDrawers={closeDrawers}
        />

        <SaveDrawer
          open={saveDrawerOpen}
          onClose={closeDrawers}
          session={session}
          cartridge={cartridge}
          storage={storage}
          saves={saves}
          ring={ring}
          onAct={actOnFrontCart}
          keepsPlace={keepsPlace}
          ejectCartridge={ejectCartridge}
        />

        {anyDrawerOpen && !saveDrawerOpen && (
          <button
            className="drawer-backdrop"
            aria-label={libraryDrawerOpen
              ? "Close game library"
              : emulationDrawerOpen
                ? "Close emulation settings"
                : "Close options"}
            onClick={closeDrawers}
          />
        )}
      </section>
      <CataloguingOverlay cataloguing={cataloguing} />
      {unsupportedCart && (
        <SafetyPrompt
          eyebrow="UNSUPPORTED CARTRIDGE"
          title={`${unsupportedCart.title} can’t run here yet`}
          detail={`This game needs the ${unsupportedCart.chip} cartridge chip, which GAMEBOY LAB does not support. ${unsupportedCart.detail}`.trim()}
          cancelLabel="GOT IT"
          onCancel={dismissUnsupportedCart}
        />
      )}
      {pendingModel && (
        <SafetyPrompt
          eyebrow="RUNNING GAME"
          title={`Switch to ${modelLabel(pendingModel)}?`}
          detail={`Changing console restarts ${info.title} from its cartridge save. GAMEBOY LAB will save battery-backed progress first; the current live machine state is not preserved unless you create a save state.`}
          confirmLabel={`SWITCH TO ${modelLabel(pendingModel)}`}
          onCancel={cancelModelSwitch}
          onConfirm={confirmModelSwitch}
        />
      )}
      {pendingRestore && (
        <SafetyPrompt
          eyebrow="REPLACE LOCAL SAVE DATA"
          title="Restore complete backup?"
          detail={`${pendingRestore.fileName} contains ${pendingRestore.summary.batterySaves} cartridge saves and ${pendingRestore.summary.saveStates} save states across ${pendingRestore.summary.games} games. Continuing replaces every save currently cached by GAMEBOY LAB.`}
          confirmLabel="REPLACE & RESTORE"
          onCancel={cancelSaveRestore}
          onConfirm={restoreAllSaves}
        />
      )}
      <Hint className="scale-toast" text={hints ? scaleToast : ""} />
      {availableUpdate && (
        <UpdatePrompt
          update={availableUpdate}
          onDismiss={() => setAvailableUpdate(null)}
        />
      )}
    </main>
  );
}
