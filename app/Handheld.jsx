import { memo } from "react";
import { GAMEBOY_HEIGHT, GAMEBOY_WIDTH } from "./lib/gameboy";
import { ShellPaint } from "./ShellPaint";
import { ActionButtons, Dpad, MetaButton } from "./GameControls";
import { insidesMarkup } from "./lib/consoleBoards";
import { caseMarkup, caseStyle, lensMarkup, lensStyle, rimMarkup } from "./lib/caseShape";
import { onRealLayout, SHELL_PRINTS } from "./lib/shellPrints";
import { findShell } from "./lib/shells";
import { modelLabel } from "./lib/format";

// The real GBC has eight columns of holes. Its corners are left out in the stylesheet.
const SPEAKER_HOLES = { dmg: { upright: 6 }, cgb: { upright: 56, real: 64 } };

// Clear plastic shows the same boards that come out when the console is taken apart.
const ShellInsides = memo(function ShellInsides({ model, form, layout }) {
  const { width, height, lcd, rim, lens } = layout;
  const screen = { width: lcd + rim * 2, height: lcd * GAMEBOY_HEIGHT / GAMEBOY_WIDTH + rim * 2 };
  screen.x = (width - screen.width) / 2;
  screen.y = lens[1] + (lens[3] - screen.height) / 2;
  return (
    <div className="shell-insides" aria-hidden="true">
      <svg className="part-board" viewBox={`0 0 ${width} ${height}`}
        dangerouslySetInnerHTML={{ __html: insidesMarkup(model, form, screen) }} />
    </div>
  );
});

// Ink on the case, or under the glass of the lens. Each is part of what it is
// printed on, so it turns, comes apart and goes back with it.
const LENS_VIEW = "0 0 318 282";
const LENS_ALIGN = { left: "xMinYMax", right: "xMaxYMax", top: "xMidYMin" };
const ShellPrint = memo(function ShellPrint({ art, view, align, style }) {
  return (
    <svg className="shell-print" style={style} viewBox={view} preserveAspectRatio={align} aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: art }} />
  );
});

// Phones keep simpler cases, which the stylesheet rounds off.
const Moulding = memo(function Moulding({ className, markup, style }) {
  return <div className={className} style={style} aria-hidden="true" dangerouslySetInnerHTML={{ __html: markup }} />;
});

export const Handheld = memo(function Handheld({
  hints, viewMode, form, canvasRef, transitionCanvasRef, sourceCanvasRef, screenFrameRef, model, shellColour, shellLayout, running,
  paused, pauseReason, screenGeometry, pressedButtons, cartridgePresent, cartridgeSwitching,
  cartridgeScreenCovered, cartridgeBusy, openLibraryDrawer, pressButton, resumeOffer,
  highlightStart, chooseStart,
}) {
  const wide = form === "wide";
  const shell = findShell(model, shellColour);
  const print = viewMode === "console" ? SHELL_PRINTS[shellColour] : null;
  // A lens on its side has no room above the screen, so that print joins the case.
  const casePrint = print?.case ?? (wide ? print?.lens?.top : undefined);
  const moulded = form === "real" && viewMode === "console";
  return (
    <div className={`handheld ${model} ${form}`} data-shell={shellColour} style={moulded ? caseStyle(model) : undefined}>
      {moulded && <Moulding className="case" markup={caseMarkup(model)} />}
      {viewMode === "console" && shell.paint && (
        <ShellPaint design={shell.paint} width={shellLayout.width} height={shellLayout.height} />
      )}
      {viewMode === "console" && shell.seeThrough && (
        <ShellInsides model={model} form={form} layout={shellLayout} />
      )}
      {moulded && <Moulding className="case-edges" markup={`<svg class="case-rim">${rimMarkup(model)}</svg>`} />}
      {casePrint && (
        <ShellPrint art={form === "real" ? onRealLayout(model, casePrint) : casePrint} view={wide ? print.badge : `0 0 ${shellLayout.width} ${shellLayout.height}`}
          align={wide && model === "dmg" ? "xMinYMin" : undefined} />
      )}
      <div className="handheld-top" aria-hidden="true">
        <span>{model === "dmg" ? "◀ OFF • ON ▶" : "▲ COMM."}</span>
      </div>
      <div className="display-bezel">
        {moulded && model === "cgb" && <Moulding className="lens-case" style={lensStyle} markup={lensMarkup} />}
        {Object.entries(print?.lens ?? {}).map(([side, art]) => (side !== "top" || !wide) && (
          <ShellPrint key={side} art={art} view={LENS_VIEW} align={LENS_ALIGN[side]} style={moulded ? lensStyle : undefined} />
        ))}
        {model === "dmg" && viewMode === "console" && (
          <div className="dmg-bezel-label" aria-hidden="true">
            <span className="dmg-lines"><i /><i /></span>
            <b>DOT MATRIX WITH STEREO SOUND</b>
            <span className="dmg-lines short"><i /><i /></span>
          </div>
        )}
        <div className="power-label">
          <i className={running && !cartridgeSwitching ? "on" : ""} />
          {model === "cgb" ? "POWER" : "BATTERY"}
        </div>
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
            <canvas
              ref={transitionCanvasRef}
              className="frame-transition"
              width={GAMEBOY_WIDTH}
              height={GAMEBOY_HEIGHT}
              aria-hidden="true"
            />
            <span className="screen-glass" aria-hidden="true" />
            <span
              className={`cartridge-power-cover ${cartridgeSwitching || cartridgeScreenCovered ? "visible" : ""}`}
              aria-hidden="true"
            />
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
        {model === "cgb" && viewMode === "console" && (
          <div className="screen-caption">
            <strong>GAME BOY</strong>
            <em className="color-word" aria-label="COLOR">
              <i>C</i><i>O</i><i>L</i><i>O</i><i>R</i>
            </em>
          </div>
        )}
      </div>
      {model === "dmg" && viewMode === "console" && (
        <div className="dmg-brand" aria-hidden="true">
          <em>Nintendo</em>
          <strong>GAME BOY</strong>
          <sup>TM</sup>
        </div>
      )}

      <div className="hardware-controls" aria-label="Game Boy controls">
        <Dpad model={model} pressedButtons={pressedButtons} pressButton={pressButton} />
        <ActionButtons model={model} pressedButtons={pressedButtons} pressButton={pressButton} />
        <div className="meta-buttons">
          <MetaButton label="Select" button="select" pressedButtons={pressedButtons} pressButton={pressButton} />
          <MetaButton label="Start" button="start" pressedButtons={pressedButtons} pressButton={pressButton} />
        </div>
        <div className="speaker" aria-hidden="true">
          {Array.from({ length: SPEAKER_HOLES[model][form] ?? SPEAKER_HOLES[model].upright }, (_, index) => (
            <i key={index} />
          ))}
        </div>
        {model === "dmg" && (
          <div className="base-stamp" aria-hidden="true">
            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M1 9V6a5 5 0 0 1 10 0v3M3 6v5m6-5v5" />
            </svg>
            PHONES
          </div>
        )}
        {model === "cgb" && <div className="cgb-nintendo" aria-hidden="true">Nintendo®</div>}
      </div>
    </div>
  );
});
