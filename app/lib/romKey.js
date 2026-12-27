import { listBuiltInRoms, readBuiltInRom } from "./builtInRoms";
import { getLibraryRom, identifyRom } from "./romLibrary";
import { saveStore } from "./saveStore";

// The ID for a ROM file, checked against the cartridges and saves already here.
export async function findRomKey(bytes) {
  await saveStore.open();
  const builtInRoms = await listBuiltInRoms();
  return identifyRom(bytes, {
    findRom: async (id) => {
      const builtIn = builtInRoms.find((entry) => entry.id === id);
      if (builtIn) return readBuiltInRom(builtIn);
      try {
        return (await getLibraryRom(id))?.rom ?? null;
      } catch {
        // A game must still load when the library cannot be read.
        return null;
      }
    },
    hasSaves: (id) => saveStore.hasSaves(id),
  });
}
