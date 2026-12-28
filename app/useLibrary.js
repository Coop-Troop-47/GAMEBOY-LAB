import { useCallback, useEffect, useState } from "react";
import { BUILT_IN_COUNT, listBuiltInRoms } from "./lib/builtInRoms";
import { createLabel, isCurrentLabel } from "./lib/labels/label";
import { librarySummary, listLibraryRoms, updateLibraryLabel, removeLibraryRom, sortLibraryRecords } from "./lib/romLibrary";
import { waitForMotion } from "./lib/motion";
import { REMOVE_TIME } from "./lib/removeCartridge";

function createBuiltInLibraryRecord(entry, existing = null) {
  return {
    ...existing,
    ...entry,
    artwork: entry.artwork || createLabel(entry.title, entry.system, entry.id),
    addedAt: existing?.addedAt || 0,
    lastPlayedAt: existing?.lastPlayedAt || 0,
    builtIn: true,
  };
}

async function createBuiltInLibraryRecords(existingRecords = []) {
  const existingById = new Map(existingRecords.map((record) => [record.id, record]));
  return (await listBuiltInRoms()).map((entry) => (
    createBuiltInLibraryRecord(entry, existingById.get(entry.id))
  ));
}

export function useLibrary() {
  const [libraryRoms, setLibraryRoms] = useState([]);
  const [libraryReady, setLibraryReady] = useState(false);
  const [libraryStatus, setLibraryStatus] = useState("LOCAL ARCHIVE READY");
  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryFilter, setLibraryFilter] = useState("all");
  const [removingLibraryId, setRemovingLibraryId] = useState(null);
  const [deletingLibraryId, setDeletingLibraryId] = useState(null);
  const [activeLibraryId, setActiveLibraryId] = useState("");
  const updateShelf = useCallback((record) => {
    const summary = record.builtIn ? record : librarySummary(record);
    setLibraryRoms((records) => sortLibraryRecords([
      ...records.filter((item) => item.id !== summary.id), summary,
    ], "recent"));
  }, []);

  const refreshLibrary = useCallback(async () => {
    try {
      const storedRecords = await listLibraryRoms();
      const refreshedStoredRecords = await Promise.all(storedRecords.map(async (record) => {
        if (record.artworkSource !== "generated" || isCurrentLabel(record.artwork)) return record;
        const seed = String(record.id || "").split(":").at(-1).split("-")[0] || record.title;
        const artwork = createLabel(record.title, record.system, seed);
        const refreshed = { ...record, artwork };
        try {
          await updateLibraryLabel(record.id, artwork);
        } catch {
          // The refreshed label can still be used for this session.
        }
        return refreshed;
      }));
      const builtInRecords = await createBuiltInLibraryRecords(refreshedStoredRecords);
      const builtInIds = new Set(builtInRecords.map((record) => record.id));
      const staleStoredBuiltIns = refreshedStoredRecords.filter((record) => record.builtIn);
      if (staleStoredBuiltIns.length) {
        await Promise.all(staleStoredBuiltIns.map((record) => removeLibraryRom(record.id)));
      }
      const records = sortLibraryRecords([
        ...refreshedStoredRecords.filter((record) => !record.builtIn && !builtInIds.has(record.id)),
        ...builtInRecords,
      ], "recent");
      setLibraryRoms(records);
      setLibraryStatus(
        `${records.length} CARTRIDGES · ${builtInRecords.length} BUILT IN`,
      );
    } catch (error) {
      const builtInRecords = await createBuiltInLibraryRecords();
      setLibraryRoms(builtInRecords);
      setLibraryStatus(error instanceof Error
        ? `${builtInRecords.length} BUILT IN · STORAGE: ${error.message.toUpperCase()}`
        : `${builtInRecords.length} BUILT IN · LOCAL STORAGE UNAVAILABLE`);
    } finally {
      setLibraryReady(true);
    }
  }, []);

  useEffect(() => {
    refreshLibrary();
  }, [refreshLibrary]);

  const removeFromLibrary = useCallback(async (id) => {
    if (libraryRoms.find((record) => record.id === id)?.builtIn) return;
    if (deletingLibraryId) return;
    if (removingLibraryId !== id) {
      setRemovingLibraryId(id);
      return;
    }
    setRemovingLibraryId(null);
    setDeletingLibraryId(id);
    setLibraryStatus("REMOVING CARTRIDGE…");
    await waitForMotion(REMOVE_TIME);
    try {
      await removeLibraryRom(id);
      if (activeLibraryId === id) setActiveLibraryId("");
      setLibraryRoms((records) => records.filter((record) => record.id !== id));
      setLibraryStatus("CARTRIDGE REMOVED · LOCAL SAVES KEPT");
    } catch (error) {
      setLibraryStatus(error instanceof Error ? error.message.toUpperCase() : "UNABLE TO REMOVE CARTRIDGE");
      await refreshLibrary();
    } finally {
      setDeletingLibraryId(null);
    }
  }, [
    activeLibraryId,
    deletingLibraryId,
    libraryRoms,
    refreshLibrary,
    removingLibraryId,
  ]);

  return {
    libraryRoms, updateShelf, libraryReady, libraryStatus, setLibraryStatus, libraryQuery,
    libraryCount: libraryReady ? libraryRoms.length : BUILT_IN_COUNT,
    setLibraryQuery, libraryFilter, setLibraryFilter, removingLibraryId, setRemovingLibraryId,
    deletingLibraryId, activeLibraryId, setActiveLibraryId, refreshLibrary, removeFromLibrary,
  };
}
