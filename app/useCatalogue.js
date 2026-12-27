import { useCallback, useEffect, useRef, useState } from "react";
import { resolveRomArtwork } from "./lib/artwork";
import { listBuiltInRoms } from "./lib/builtInRoms";
import { ASSEMBLY_TIME, SPIN_IN_TIME } from "./lib/assembleCartridge";
import { safeFileStem } from "./lib/download";
import { modelLabel } from "./lib/format";
import { cartridgeHasBattery, cartridgeName, readRomTitle, unsupportedChip } from "./lib/gameboy";
import { PAINT_TIME, SEARCH_TIME } from "./lib/labelPress";
import { createLabel } from "./lib/labels/label";
import { waitForMotion } from "./lib/motion";
import { findRomKey } from "./lib/romKey";
import {
  createLibraryRecord, getLibraryRom, hashBytes, identifyRomTitle, putLibraryRom, romSystem,
} from "./lib/romLibrary";

// Only in case the page is in the background, where nothing moves.
const SHELVED_BY_NOW = 4000;

async function decodeArtworkForAnimation(source) {
  if (!source || typeof window === "undefined" || !window.Image) return;
  const image = new window.Image();
  image.decoding = "async";
  image.src = source;
  try {
    if (image.decode) {
      await image.decode();
    } else {
      await new Promise((resolve) => {
        image.onload = resolve;
        image.onerror = resolve;
      });
    }
  } catch {
    // A failed decode still falls back to the SVG/image element's normal load.
  }
}

// Adds a ROM file to the library: reads it, finds its label and shelves it.
export function useCatalogue({
  session, cartridge, pause, library, newEmulator, closeDrawers, openLibraryDrawer, setMessage,
}) {
  const { runningRef, pauseReasonRef, modelRef, setStatus } = session;
  const { cartridgeSwitchingRef, cartridgeStartingRef } = cartridge;
  const { pauseGame, resumeGame } = pause;
  const {
    libraryRoms, setLibraryStatus, refreshLibrary, libraryFilter, setLibraryFilter, libraryQuery, setLibraryQuery,
  } = library;
  const catalogueRunRef = useRef(0);
  const [cataloguing, setCataloguing] = useState(null);
  const [unsupportedCart, setUnsupportedCart] = useState(null);

  useEffect(() => () => {
    catalogueRunRef.current += 1;
  }, []);

  // Open the tray with this cartridge's place in it, even if a search or filter
  // would have hidden it.
  const openShelfAt = useCallback(({ fileName, system, title }) => {
    if (libraryFilter !== "all" && libraryFilter !== system) setLibraryFilter("all");
    if (!`${title} ${fileName}`.toLowerCase().includes(libraryQuery.trim().toLowerCase())) setLibraryQuery("");
    if (pauseReasonRef.current === "catalogue") resumeGame("catalogue");
    setStatus(runningRef.current
      ? `${modelLabel(modelRef.current)} · running`
      : "Awaiting cartridge");
    openLibraryDrawer();
  }, [libraryFilter, libraryQuery, openLibraryDrawer, resumeGame]);

  const catalogueFile = useCallback(async (file) => {
    if (
      !file
      || cataloguing
      || cartridgeSwitchingRef.current
      || cartridgeStartingRef.current
    ) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".gb") && !lower.endsWith(".gbc")) {
      setMessage("That is not a .gb or .gbc cartridge image.");
      return;
    }

    const run = catalogueRunRef.current + 1;
    catalogueRunRef.current = run;
    closeDrawers();
    if (runningRef.current) pauseGame("catalogue");

    // Opening the library is work, so wait for the cartridge itself to come down.
    const shelve = (cartridge, phase) => {
      const shelved = new Promise((resolve) => { setCataloguing({ ...cartridge, phase, onShelved: resolve }); });
      openShelfAt(cartridge);
      return Promise.race([shelved, waitForMotion(SHELVED_BY_NOW)]);
    };

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const hash = hashBytes(bytes);
      const key = await findRomKey(bytes);
      const system = romSystem(bytes);
      const chip = unsupportedChip(bytes);
      if (chip) {
        // The running game stays paused until this is dismissed.
        setUnsupportedCart({
          chip,
          title: identifyRomTitle({ bytes, fileName: file.name }),
          detail: "It was not added to your library.",
        });
        return;
      }
      let cachedEntry = libraryRoms.find((record) => record.id === key)
        || (await listBuiltInRoms()).find((record) => record.id === key);
      if (!cachedEntry) {
        try {
          cachedEntry = await getLibraryRom(key);
        } catch {
          // The animation can still finish with a newly created library record.
        }
      }
      if (cachedEntry) {
        const duplicateTitle = cachedEntry.title || readRomTitle(bytes);
        const duplicate = {
          artwork: cachedEntry.artwork || createLabel(duplicateTitle, system, hash),
          artworkSource: cachedEntry.artworkSource || "cached",
          fileName: cachedEntry.fileName || file.name,
          id: key,
          phase: "duplicate",
          system,
          title: duplicateTitle,
        };
        setCataloguing(duplicate);
        setLibraryStatus(`${duplicateTitle.toUpperCase()} · ALREADY IN LIBRARY`);
        setMessage("Already in your library, so nothing was added.");
        setStatus("Duplicate cartridge blocked");
        await waitForMotion(SPIN_IN_TIME + 750);
        if (catalogueRunRef.current !== run) return;
        await shelve(duplicate, "twin");
        if (catalogueRunRef.current !== run) return;
        setCataloguing(null);
        return;
      }
      const title = identifyRomTitle({
        bytes,
        fileName: file.name,
        knownTitles: libraryRoms.map((record) => record.title),
      });
      const baseState = {
        artwork: "",
        artworkSource: "",
        fileName: file.name,
        hasBattery: cartridgeHasBattery(bytes[0x147]),
        id: key,
        mapper: bytes.length > 0x147 ? cartridgeName(bytes[0x147]) : "",
        phase: "outline",
        system,
        title,
      };
      setCataloguing(baseState);
      setStatus("Cataloguing cartridge");
      setMessage("");
      // Look for the cover while the cartridge is being put together.
      const findingArtwork = resolveRomArtwork({ bytes, fileName: file.name, title, system, seed: hash });
      await waitForMotion(ASSEMBLY_TIME);
      if (catalogueRunRef.current !== run) return;

      setCataloguing({ ...baseState, phase: "checking" });
      const [{ artwork, artworkSource }] = await Promise.all([findingArtwork, waitForMotion(SEARCH_TIME)]);
      if (catalogueRunRef.current !== run) return;

      // A file that is not a game stops here, before anything is painted.
      const header = newEmulator(system === "gbc" ? "cgb" : "dmg").loadROM(bytes);

      await decodeArtworkForAnimation(artwork);
      if (catalogueRunRef.current !== run) return;
      const labelled = { ...baseState, artwork, artworkSource };
      if (artworkSource === "generated") {
        setCataloguing({ ...labelled, phase: "fallback" });
        await waitForMotion(1000);
        if (catalogueRunRef.current !== run) return;
      }

      const addedAt = Date.now();
      setCataloguing({ ...labelled, phase: "painting" });
      await waitForMotion(PAINT_TIME);
      if (catalogueRunRef.current !== run) return;

      await putLibraryRom(createLibraryRecord({
        id: key, fileName: file.name, title, header, rom: bytes, artwork, artworkSource, addedAt, lastPlayedAt: 0,
      }));
      await refreshLibrary();
      if (catalogueRunRef.current !== run) return;
      const shelved = shelve(labelled, "shelving");
      setLibraryStatus(`${title.toUpperCase()} · ADDED TO LIBRARY`);
      setMessage(`${title} is in your library. Choose it to play.`);
      await shelved;
      if (catalogueRunRef.current !== run) return;
      setCataloguing(null);
    } catch (error) {
      if (catalogueRunRef.current !== run) return;
      setCataloguing((current) => ({
        ...(current || {
          artwork: "",
          artworkSource: "",
          fileName: file.name,
          system: lower.endsWith(".gbc") ? "gbc" : "gb",
          title: safeFileStem(file.name).replace(/-/g, " "),
        }),
        error: error instanceof Error ? error.message : "Unable to read this cartridge.",
        phase: "error",
      }));
      setMessage(error instanceof Error ? error.message : "Unable to catalogue this cartridge.");
      setStatus("Catalogue error");
      await waitForMotion(2600);
      if (catalogueRunRef.current !== run) return;
      setCataloguing(null);
      if (pauseReasonRef.current === "catalogue") resumeGame("catalogue");
    }
  }, [
    cataloguing,
    closeDrawers,
    libraryRoms,
    newEmulator,
    openShelfAt,
    pauseGame,
    refreshLibrary,
    resumeGame,
  ]);

  const dismissUnsupportedCart = useCallback(() => {
    setUnsupportedCart(null);
    if (pauseReasonRef.current === "catalogue") resumeGame("catalogue");
  }, [resumeGame]);

  return { cataloguing, catalogueFile, unsupportedCart, setUnsupportedCart, dismissUnsupportedCart };
}
