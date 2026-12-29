import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DeskIcon, DrawerHeading, SelectionRail } from "./Desk";
import { CartridgeGraphic } from "./Cartridge";
import { HoldToLoadButton } from "./CartridgeControls";
import { formatBytes, formatLibraryDate } from "./lib/format";
import { readLibrarySaveMeta } from "./lib/saveSlots";
import { sortLibraryRecords } from "./lib/romLibrary";
import { watchReveals } from "./lib/motion";
import { removeCartridge } from "./lib/removeCartridge";
import { useShelf } from "./useShelf";

const rowOf = (results, id) =>
  [...results.querySelectorAll(".library-card")].find((row) => row.dataset.libraryId === id);

function FloppyIcon({ hasData }) {
  return (
    <svg
      className={`library-floppy ${hasData ? "has-data" : ""}`}
      viewBox="0 0 18 18"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 2H13L16 5V16H2Z" />
      <path d="M5 2V7H12V2M5 11H13V16H5Z" />
      <path d="M10 3V6" />
    </svg>
  );
}

function OverflowTitle({
  as: Component = "span",
  children,
  className = "",
}) {
  const titleRef = useRef(null);
  const textRef = useRef(null);
  const [travel, setTravel] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      const title = titleRef.current;
      const text = textRef.current;
      if (!title || !text) return;
      const style = window.getComputedStyle(title);
      const contentWidth = title.clientWidth
        - Number.parseFloat(style.paddingLeft || "0")
        - Number.parseFloat(style.paddingRight || "0");
      const overflow = Math.ceil(text.scrollWidth - contentWidth);
      setTravel(overflow > 0 ? Math.ceil(text.scrollWidth + 24) : 0);
    };
    measure();
    const observer = typeof window.ResizeObserver === "undefined"
      ? null
      : new window.ResizeObserver(measure);
    observer?.observe(titleRef.current);
    if (!observer) window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [children]);

  return (
    <Component
      ref={titleRef}
      className={`${className} overflow-title ${travel > 0 ? "is-overflowing" : ""}`}
      title={String(children)}
      style={{
        "--title-travel": `${-travel}px`,
        "--title-scroll-duration": `${Math.min(9, Math.max(4, 3 + travel / 28))}s`,
      }}
    >
      <span className="overflow-title-track">
        <span ref={textRef}>{children}</span>
        {travel > 0 && <span aria-hidden="true">{children}</span>}
      </span>
    </Component>
  );
}

export const RomLibraryDrawer = memo(function RomLibraryDrawer({
  onDrop,
  onPickUp,
  rigRef,
  activeLibraryId,
  cartridgePresent,
  deletingLibraryId,
  interactionLocked,
  keepsPlace,
  libraryFilter,
  libraryQuery,
  libraryReady,
  libraryRoms,
  librarySort,
  libraryStatus,
  libraryView,
  loadLibraryRom,
  onAddRom,
  onClose,
  onFilter,
  onQuery,
  onRemove,
  onSort,
  onView,
  open,
  out,
  removingLibraryId,
  saveDataRevision,
  tray,
}) {
  const resultsRef = useRef(null);
  const canPickUp = !cartridgePresent && !interactionLocked;
  const shelfRef = useShelf({
    canPickUp, onDrop, onPickUp, out, rigRef, tray,
    findRom: (id) => libraryRoms.find((rom) => rom.id === id),
  });
  const searchRef = useRef(null);
  const query = libraryQuery.trim().toLowerCase();
  const shelf = useMemo(() => {
    const records = sortLibraryRecords(libraryRoms, librarySort, activeLibraryId);
    const angles = [-2.4, 1.7, -0.8, 2.2, -1.5];
    return records.map((rom, index) => ({
      rom,
      searchText: `${rom.title} ${rom.fileName}`.toLowerCase(),
      tilt: `${angles[index % angles.length]}deg`,
    }));
  }, [libraryRoms, librarySort, activeLibraryId]);
  const matches = shelf.filter(({ rom, searchText }) =>
    (libraryFilter === "all" || rom.system === libraryFilter) && searchText.includes(query)
  );
  // Only the list shows save indicators.
  const saveIndicators = useMemo(() => {
    if (libraryView !== "detail") return null;
    return new Map(libraryRoms.map((rom) => [rom.id, readLibrarySaveMeta(rom)]));
  }, [libraryRoms, libraryView, saveDataRevision]);

  useLayoutEffect(() => {
    resultsRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [libraryFilter, librarySort, libraryView, query]);

  // A picked cartridge's spot stays empty, and the shelf stays where it is, until
  // the tray is out of sight or has been called back.
  useEffect(() => {
    const fillSpots = () => {
      for (const card of resultsRef.current?.querySelectorAll("[data-held]") ?? []) delete card.dataset.held;
    };
    if (open) fillSpots();
    return tray.onAway(() => {
      fillSpots();
      resultsRef.current?.scrollTo({ top: 0 });
    });
  }, [open, tray]);

  // Cartridges on the table arrive by themselves, in shelf.js.
  useLayoutEffect(() => {
    if (!out || libraryView === "tabletop") return;
    return watchReveals(resultsRef.current, "[data-library-id]", { dynamic: true, wait: tray.wait() });
  }, [libraryFilter, librarySort, libraryView, out, tray]);

  // A row about to go is brought fully into view first, so the hand can reach it.
  useLayoutEffect(() => {
    if (!removingLibraryId) return;
    rowOf(resultsRef.current, removingLibraryId)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [removingLibraryId]);
  useLayoutEffect(() => {
    if (!deletingLibraryId) return;
    const row = rowOf(resultsRef.current, deletingLibraryId);
    return row && removeCartridge(row);
  }, [deletingLibraryId]);

  const sortControl = (
    <label className="library-sort-control">
      <DeskIcon name="sort" />
      <select
        value={librarySort}
        onChange={(event) => onSort(event.target.value)}
        aria-label="Sort game library"
      >
        <option value="alphabetic">A to Z</option>
        <option value="recent">Recent</option>
        <option value="size">Size</option>
      </select>
    </label>
  );

  return (
    <aside
      id="library-drawer"
      className={`control-deck library-deck ${open ? "open" : ""} ${out ? "out" : ""}`}
      aria-hidden={!open}
      aria-busy={interactionLocked}
      inert={!open}
    >
      <DrawerHeading title="Game library" icon="cart" onClose={onClose}
        count={matches.length === libraryRoms.length ? libraryRoms.length : `${matches.length} / ${libraryRoms.length}`} />
      <div className="tabletop-toolbar">
        <div className="library-search-row">
          <label className="tabletop-search">
            <DeskIcon name="search" />
            <input ref={searchRef} type="search" value={libraryQuery} onChange={(event) => onQuery(event.target.value)}
              placeholder="Search games" aria-label="Search game library" />
          </label>
          <button className="tabletop-add-button" type="button" onClick={onAddRom} aria-label="+ ADD ROM">
            <DeskIcon name="add" /> Add ROM
          </button>
        </div>
        <div className="library-browse-row">
          <div className="tabletop-filter-tabs" role="group" aria-label="Filter game library">
            <SelectionRail value={libraryFilter} />
            {[["all", "All"], ["gb", "GB"], ["gbc", "GBC"]].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={libraryFilter === value}
                onClick={() => onFilter(value)}>{label}</button>
            ))}
          </div>
          {sortControl}
          <div className="library-views" role="group" aria-label="Library layout">
            <SelectionRail value={libraryView} />
            <button type="button" aria-label="Grid view" aria-pressed={libraryView === "tabletop"}
              onClick={() => onView("tabletop")}><DeskIcon name="table" /></button>
            <button type="button" aria-label="List view" aria-pressed={libraryView === "detail"}
              onClick={() => onView("detail")}><DeskIcon name="list" /></button>
          </div>
        </div>
        {!cartridgePresent && matches.length > 0 && <small className="insert-tip">
          {libraryView === "tabletop" ? "Choose a game or drag it to the console" : "Choose Play to insert a cartridge"}
        </small>}
      </div>

      <div
        ref={resultsRef}
        className={`library-results library-${libraryView}`}
        aria-live="polite"
      >
        {!libraryReady && (
          <div className="library-empty library-loading">
            <span className="library-loader" aria-hidden="true" />
            <h3>READING CARTRIDGES</h3>
            <p>Opening the local archive…</p>
          </div>
        )}
        {libraryReady && !libraryRoms.length && (
          <div className="library-empty">
            <div className="empty-cart-stack" aria-hidden="true"><i /><i /><i /></div>
            <h3>THE SHELF IS EMPTY</h3>
            <p>Add a .gb or .gbc file. It will be catalogued here for one-click play.</p>
            <button type="button" onClick={onAddRom}>ADD FIRST ROM</button>
          </div>
        )}
        {libraryReady && libraryRoms.length > 0 && matches.length === 0 && (
          <div className="library-empty library-no-results">
            <svg className="empty-search-icon" viewBox="0 0 72 66" fill="none" aria-hidden="true">
              <g transform="rotate(-9 30 32)" stroke="var(--pen)" strokeWidth="2.5" strokeLinejoin="round">
                <path fill="var(--cyan)" d="M10 8h40v42l-5 6H15l-5-6Z" />
                <path fill="var(--paper)" d="M16 19h28v25H16Z" />
                <path d="M18 9v6m6-6v6m6-6v6m6-6v6m6-6v6m-15 35h6" />
              </g>
              <path d="m54 46 12 12" stroke="var(--ink)" strokeWidth="9" />
              <circle cx="45" cy="37" r="15" fill="var(--acid)" stroke="var(--pen)" strokeWidth="3" />
              <path d="m40 32 10 10m0-10-10 10" stroke="var(--pen)" strokeWidth="3" />
            </svg>
            <h3>No matching games</h3>
            <p>{libraryFilter === "all" ? "Try a different title or part of a filename."
              : `No matches in ${libraryFilter.toUpperCase()}. Try searching all games.`}</p>
            <button type="button" onClick={() => {
              if (libraryFilter !== "all") onFilter("all");
              else onQuery("");
              searchRef.current?.focus({ preventScroll: true });
            }}>
              <DeskIcon name="restore" />
              {libraryFilter !== "all" ? "Search all games" : "Clear search"}
            </button>
          </div>
        )}
        {libraryReady && matches.length > 0 && libraryView === "tabletop" && (
          <div className="tabletop-surface" aria-label="Cartridges on table" ref={shelfRef} data-loose={canPickUp || undefined}>
            {matches.map(({ rom, tilt }) => (
              <HoldToLoadButton
                className={`tabletop-cartridge ${activeLibraryId === rom.id ? "is-active" : ""}`}
                data-library-id={rom.id}
                key={`${libraryView}:${libraryFilter}:${rom.id}`}
                aria-label={`Play ${rom.title}`}
                confirmName={rom.title}
                onConfirm={() => loadLibraryRom(rom)}
                requiresHold={cartridgePresent}
                keepsPlace={keepsPlace}
                disabled={interactionLocked}
                style={{ "--cart-tilt": tilt }}
              >
                <span className="cart-body">
                  <CartridgeGraphic
                    artwork={rom.artwork}
                    cartridgeKind={rom.system === "gbc" ? "gbc" : "gb"}
                    plastic={rom.plastic}
                    className="tabletop-cartridge-graphic"
                  />
                  <span className="tabletop-cartridge-caption">
                    <OverflowTitle as="b">{rom.title}</OverflowTitle>
                    <small className={`library-system-tag system-${rom.system === "gbc" ? "gbc" : "dmg"}`}>
                      {rom.system === "gbc" ? "GBC" : "DMG"}
                    </small>
                  </span>
                </span>
              </HoldToLoadButton>
            ))}
          </div>
        )}
        {libraryReady && libraryView === "detail" && matches.map(({ rom }) => {
          const saveMeta = saveIndicators.get(rom.id);
          const usedStateCount = saveMeta.stateSlots.filter(Boolean).length;
          return (
            <article
              className={`library-card ${activeLibraryId === rom.id ? "is-active" : ""} ${deletingLibraryId === rom.id ? "is-deleting" : ""}`}
              data-library-id={rom.id}
              key={`${libraryView}:${libraryFilter}:${rom.id}`}
            >
              <CartridgeGraphic
                artwork={rom.artwork}
                cartridgeKind={rom.system === "gbc" ? "gbc" : "gb"}
                plastic={rom.plastic}
                className="library-cartridge-graphic"
              />
              <div className="library-card-copy">
                <div className="library-title-row">
                  <OverflowTitle as="h3">{rom.title}</OverflowTitle>
                  <span className={`library-system-tag system-${rom.system === "gbc" ? "gbc" : "dmg"}`}>
                    {rom.system === "gbc" ? "GBC" : "DMG"}
                  </span>
                </div>
                <p title={rom.fileName}>{rom.fileName}</p>
                <dl>
                  <div>
                    <dt>ROM</dt>
                    <dd>{formatBytes(rom.romSize || rom.rom?.byteLength)}</dd>
                  </div>
                  <div>
                    <dt>LAST PLAYED</dt>
                    <dd>{formatLibraryDate(rom.lastPlayedAt)}</dd>
                  </div>
                  {saveMeta.battery && (
                    <div className="library-battery-stat">
                      <dt>SAVE BATTERY</dt>
                      <dd className={saveMeta.batteryStored ? "has-data" : ""}>
                        <FloppyIcon hasData={saveMeta.batteryStored} />
                        <span>{saveMeta.batteryStored ? "SAVED" : "EMPTY"}</span>
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>SAVE STATES</dt>
                    <dd
                      className="library-state-slots"
                      role="img"
                      aria-label={`${usedStateCount} of ${saveMeta.stateSlots.length} save-state slots used`}
                    >
                      {saveMeta.stateSlots.map((used, slot) => (
                        <i
                          className={used ? "used" : ""}
                          key={slot}
                          title={`Slot ${slot + 1}: ${used ? "used" : "empty"}`}
                        />
                      ))}
                    </dd>
                  </div>
                </dl>
                <div className="library-card-actions">
                  <HoldToLoadButton
                    confirmName={rom.title}
                    onConfirm={() => loadLibraryRom(rom)}
                    requiresHold={cartridgePresent}
                    keepsPlace={keepsPlace}
                    disabled={interactionLocked}
                  >
                    {activeLibraryId === rom.id ? "REPLAY" : "PLAY"}
                  </HoldToLoadButton>
                  <HoldToLoadButton
                    key={removingLibraryId === rom.id ? "confirm" : "remove"}
                    holdVerb="REMOVE"
                    confirmName={rom.title}
                    requiresHold={!rom.builtIn && removingLibraryId !== rom.id && deletingLibraryId !== rom.id}
                    className={removingLibraryId === rom.id ? "confirming" : ""}
                    onConfirm={() => onRemove(rom.id)}
                    disabled={rom.builtIn || Boolean(deletingLibraryId) || interactionLocked}
                    title={rom.builtIn ? "Included with this private GAMEBOY LAB build" : undefined}
                  >
                    {rom.builtIn ? "BUILT IN" : deletingLibraryId === rom.id ? "REMOVING…"
                      : removingLibraryId === rom.id ? "CONFIRM REMOVE" : "REMOVE"}
                  </HoldToLoadButton>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {libraryView === "detail" && (
        <footer className="library-footer">
          <span>{libraryStatus}</span>
          <small>COVERS · LIBRETRO / WIKIPEDIA / HOMEBREW HUB</small>
        </footer>
      )}
    </aside>
  );
});
