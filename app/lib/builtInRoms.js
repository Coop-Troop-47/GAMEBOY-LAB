import { cartPlastic } from "./cartPlastic";
import { EMBEDDED_LIBRARY_ROMS } from "virtual:gameboy-lab-library";
import { base64ToBytes } from "./stateCodec";

export const BUILT_IN_COUNT = EMBEDDED_LIBRARY_ROMS.length;

// The games and covers come after the app in the page, so the desk is up while
// the browser is still reading them. vite.config.ts puts them there.
const pageRead = BUILT_IN_COUNT && document.readyState === "loading"
  ? new Promise((resolve) => { document.addEventListener("DOMContentLoaded", resolve, { once: true }); })
  : Promise.resolve();

const embeddedText = (id) => (id && document.getElementById(id)?.textContent) || null;
let records = null;

export async function listBuiltInRoms() {
  await pageRead;
  records ??= EMBEDDED_LIBRARY_ROMS.map(({ artworkElement, ...entry }) => ({
    ...entry,
    artwork: embeddedText(artworkElement),
    // The header is in the first 336 bytes, so the rest of each game is left alone.
    plastic: cartPlastic(base64ToBytes((embeddedText(entry.romElement) ?? "").slice(0, 448))),
  }));
  return records;
}

export function readBuiltInRom(entry) {
  const data = embeddedText(entry.romElement);
  if (!data) throw new Error("This built-in cartridge is missing its embedded ROM data.");
  return base64ToBytes(data);
}
