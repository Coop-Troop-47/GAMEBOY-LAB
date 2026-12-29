import { memo } from "react";
import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./lib/gameboy";
import { ShellPaint } from "./ShellPaint";
import { SolidConsole } from "./SolidConsole";
import { ActionButtons, Dpad, MetaButton } from "./GameControls";
import { findShell } from "./lib/shells";
import { modelLabel } from "./lib/format";

export const Handheld = memo(function Handheld({
  hints, form, canvasRef, sourceCanvasRef, screenFrameRef, model, shellColour, shellLayout, running,
  paused, pauseReason, screenGeometry, pressedButtons, cartridgePresent, cartridgeSwitching,
  cartridgeBusy, openLibraryDrawer, pressButton, resumeOffer,
  highlightStart, chooseStart,
}) {
  const shell = findShell(model, shellColour);
  return (
    <div className={`handheld ${model} ${form}`} data-shell={shellColour} data-clear={shell.seeThrough || undefined}>
      <SolidConsole model={model} form={form} shell={shellColour} pressedButtons={pressedButtons} lit={running && !cartridgeSwitching} />
      {shell.paint && <ShellPaint design={shell.paint} width={shellLayout.width} height={shellLayout.height} />}
      <div className="display-bezel">
        <div
          ref={screenFrameRef}
          className="screen-frame"
          style={screenGeometry.frameWidth === null
            ? undefined
            : { width: `${screenGeometry.frameWidth}px` }}
        >
          <div className="screen-inner">
            <canvas
              ref={sourceCanvasRef}
              className="frame-source"
              width={GAMEBOY_WIDTH}
              height={GAMEBOY_HEIGHT}
              aria-hidden="true"
            />
            <canvas
              ref={canvasRef}
              className="lcd-output"
              width={GAMEBOY_WIDTH}
              height={GAMEBOY_HEIGHT}
              aria-label={`${modelLabel(model)} emulation display`}
            />
            <span className="screen-glass" aria-hidden="true" />
            {!cartridgePresent && !cartridgeBusy && (
              <button className="idle-open" type="button" aria-label="Insert cartridge from library" onClick={openLibraryDrawer} />
            )}
            {resumeOffer && !resumeOffer.leaving && (
              <div className="resume-choice" role="group" aria-label="Start this game">
                {[["resume", "Resume where you left off"], ["power", "Power on"]].map(([choice, label]) => (
                  <button key={choice} type="button" aria-label={label} data-chosen={resumeOffer.choice === choice}
                    onPointerEnter={() => highlightStart(choice)} onFocus={() => highlightStart(choice)}
                    onClick={() => chooseStart(choice)} />
                ))}
              </div>
            )}
            {resumeOffer && !resumeOffer.leaving && (
              <span className="visually-hidden" role="status">
                Resume where you left off, or power on from the start?
              </span>
            )}
            {paused && running && !resumeOffer && (
              <span className="visually-hidden" role="status">
                Paused{hints && pauseReason === "menu" ? ". Close menu to resume." : ""}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="hardware-controls" aria-label="Game Boy controls">
        <Dpad pressedButtons={pressedButtons} pressButton={pressButton} />
        <ActionButtons pressedButtons={pressedButtons} pressButton={pressButton} />
        <div className="meta-buttons">
          <MetaButton label="Select" button="select" pressedButtons={pressedButtons} pressButton={pressButton} />
          <MetaButton label="Start" button="start" pressedButtons={pressedButtons} pressButton={pressButton} />
        </div>
      </div>
    </div>
  );
});
