import { cartPlastic } from "./lib/cartPlastic";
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

// Adds a ROM file to the library: reads it, finds its label and shelves it.
export function useCatalogue({
  session, cartridge, pause, library, newEmulator, closeDrawers, openLibraryDrawer, setMessage,
}) {
  const { runningRef, pauseReasonRef, modelRef, setStatus } = session;
  const { cartridgeSwitchingRef, cartridgeStartingRef } = cartridge;
  const { pauseGame, resumeGame } = pause;
  const {
    libraryRoms, setLibraryStatus, updateShelf, libraryFilter, setLibraryFilter, libraryQuery, setLibraryQuery,
  } = library;
  // A second file can arrive before the first read has even shown the overlay.
  // Only the accepted file may pause the game or change the scene.
  const activeFileRef = useRef(null);
  const [cataloguing, setCataloguing] = useState(null);
  const [unsupportedCart, setUnsupportedCart] = useState(null);

  useEffect(() => () => {
    activeFileRef.current = null;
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
      || activeFileRef.current
      || unsupportedCart
      || cartridgeSwitchingRef.current
      || cartridgeStartingRef.current
    ) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".gb") && !lower.endsWith(".gbc")) {
      setMessage("That is not a .gb or .gbc cartridge image.");
      return;
    }

    activeFileRef.current = file;
    setCataloguing({
      phase: "reading",
      fileName: file.name,
      system: lower.endsWith(".gbc") ? "gbc" : "gb",
      title: safeFileStem(file.name).replace(/-/g, " "),
    });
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
      if (activeFileRef.current !== file) return;
      const system = romSystem(bytes);
      const plastic = cartPlastic(bytes);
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
      if (activeFileRef.current !== file) return;
      if (cachedEntry) {
        const duplicateTitle = cachedEntry.title || readRomTitle(bytes);
        const duplicate = {
          artwork: cachedEntry.artwork || createLabel(duplicateTitle, system, hash),
          artworkSource: cachedEntry.artworkSource || "cached",
          fileName: cachedEntry.fileName || file.name,
          id: key,
          phase: "duplicate",
          plastic,
          system,
          title: duplicateTitle,
        };
        setCataloguing(duplicate);
        setLibraryStatus(`${duplicateTitle.toUpperCase()} · ALREADY IN LIBRARY`);
        setMessage("Already in your library, so nothing was added.");
        setStatus("Duplicate cartridge blocked");
        await waitForMotion(SPIN_IN_TIME + 750);
        if (activeFileRef.current !== file) return;
        await shelve(duplicate, "twin");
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
        plastic,
        system,
        title,
      };
      setCataloguing(baseState);
      setStatus("Cataloguing cartridge");
      setMessage("");
      // Look for the cover while the cartridge is being put together.
      const findingArtwork = resolveRomArtwork({ bytes, fileName: file.name, title, system, seed: hash });
      await waitForMotion(ASSEMBLY_TIME);
      if (activeFileRef.current !== file) return;

      setCataloguing({ ...baseState, phase: "checking" });
      const [{ artwork, artworkSource }] = await Promise.all([findingArtwork, waitForMotion(SEARCH_TIME)]);
      if (activeFileRef.current !== file) return;

      // A file that is not a game stops here, before anything is painted.
      const header = newEmulator(system === "gbc" ? "cgb" : "dmg").loadROM(bytes);

      // The press decodes its own picture. Shelving must not wait for the decoder.
      const labelled = { ...baseState, artwork, artworkSource };
      if (artworkSource === "generated") {
        setCataloguing({ ...labelled, phase: "fallback" });
        await waitForMotion(1000);
        if (activeFileRef.current !== file) return;
      }

      const addedAt = Date.now();
      setCataloguing({ ...labelled, phase: "painting" });
      await waitForMotion(PAINT_TIME);
      if (activeFileRef.current !== file) return;

      const stored = await putLibraryRom(createLibraryRecord({
        id: key, fileName: file.name, title, header, rom: bytes, artwork, artworkSource, addedAt, lastPlayedAt: 0,
      }));
      updateShelf(stored);
      if (activeFileRef.current !== file) return;
      const shelved = shelve(labelled, "shelving");
      setLibraryStatus(`${title.toUpperCase()} · ADDED TO LIBRARY`);
      setMessage(`${title} is in your library. Choose it to play.`);
      await shelved;
    } catch (error) {
      if (activeFileRef.current !== file) return;
      setCataloguing((current) => ({
        ...current,
        error: error instanceof Error ? error.message : "Unable to read this cartridge.",
        phase: "error",
      }));
      setMessage(error instanceof Error ? error.message : "Unable to catalogue this cartridge.");
      setStatus("Catalogue error");
      await waitForMotion(2600);
      if (activeFileRef.current !== file) return;
      if (pauseReasonRef.current === "catalogue") resumeGame("catalogue");
    } finally {
      if (activeFileRef.current === file) {
        activeFileRef.current = null;
        setCataloguing(null);
      }
    }
  }, [
    unsupportedCart,
    closeDrawers,
    libraryRoms,
    newEmulator,
    openShelfAt,
    pauseGame,
    updateShelf,
    resumeGame,
  ]);

  const dismissUnsupportedCart = useCallback(() => {
    setUnsupportedCart(null);
    if (pauseReasonRef.current === "catalogue") resumeGame("catalogue");
  }, [resumeGame]);

  return { cataloguing, catalogueFile, unsupportedCart, setUnsupportedCart, dismissUnsupportedCart };
}
