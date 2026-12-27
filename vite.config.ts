import { openCartridges } from "./scripts/cartridges.mjs";
import { cartridgeHasBattery, cartridgeName, cartridgeRamSize, readRomTitle } from "./app/lib/gameboy.js";
import { hashBytes } from "./app/lib/romLibrary.js";
import { existsSync, readFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const standaloneRoot = fileURLToPath(new URL("./standalone/", import.meta.url));
const outputRoot = fileURLToPath(new URL("./dist/", import.meta.url));
const embeddedRomRoot = fileURLToPath(new URL("./SELECT_ROMS/", import.meta.url));
const embeddedArtworkRoot = join(embeddedRomRoot, "artwork");
const embeddedRomModule = "virtual:gameboy-lab-library";
const resolvedEmbeddedRomModule = `\0${embeddedRomModule}`;
const firmwareModule = "virtual:gameboy-lab-firmware";
const firmwarePaths = ["embeddedBios.js", "openBios.js"].map((name) =>
  join(projectRoot, "app", "lib", name),
);

function embeddedDisplayTitle(fileName: string) {
  let title = basename(fileName, extname(fileName));
  while (/\s+\([^()]*\)$/.test(title)) {
    title = title.replace(/\s+\([^()]*\)$/, "");
  }
  const invertedArticle = title.match(/^(.*), The - (.*)$/);
  if (invertedArticle) {
    return `The ${invertedArticle[1]}: ${invertedArticle[2]}`;
  }
  title = title.replace(/^Pokemon\b/, "Pokémon");
  return title.replace(" - ", title.startsWith("Pokémon - ") ? " " : ": ");
}

// The games and covers are plain text at the end of the page, after the app. It
// starts while the browser is still reading them, and never has to parse them.
function embeddedLibraryRoms() {
  let library: ReturnType<typeof readLibrary> | null = null;

  function readLibrary() {
    const cartridges = openCartridges(projectRoot);
    const files = cartridges.source ? [cartridges.source] : [];
    const blocks: string[] = [];
    const embed = (id: string, text: string) => {
      blocks.push(`<script type="text/plain" id="${id}">${text}</script>`);
      return id;
    };
    const entries = cartridges.names.map((fileName, index) => {
      const stem = basename(fileName, extname(fileName));
      const artworkPath = join(embeddedArtworkRoot, `${stem}.png`);
      const bytes = cartridges.read(fileName);
      const artwork = existsSync(artworkPath) ? readFileSync(artworkPath) : null;
      if (!cartridges.source) files.push(join(embeddedRomRoot, fileName));
      files.push(artworkPath);
      const hash = hashBytes(bytes);
      const cgb = (bytes[0x143] & 0x80) !== 0;
      return {
        id: `${bytes.length}:${hash}`,
        fileName,
        title: embeddedDisplayTitle(fileName),
        headerTitle: readRomTitle(bytes),
        system: cgb ? "gbc" : "gb",
        cgbOnly: bytes[0x143] === 0xc0,
        cartridgeKind: cgb ? "gbc" : "gb",
        mapper: cartridgeName(bytes[0x147]),
        battery: cartridgeHasBattery(bytes[0x147]),
        ramSize: cartridgeRamSize(bytes[0x147], bytes[0x149]),
        romSize: bytes.length,
        romElement: embed(`library-rom-${index}`, bytes.toString("base64")),
        artworkElement: artwork
          ? embed(`library-cover-${index}`, `data:image/png;base64,${artwork.toString("base64")}`)
          : null,
        artworkSource: artwork ? "libretro" : "generated",
      };
    });
    return { entries, blocks, files };
  }

  return {
    name: "gameboy-lab-private-library",
    resolveId(id: string) {
      return id === embeddedRomModule ? resolvedEmbeddedRomModule : null;
    },
    load(id: string) {
      if (id !== resolvedEmbeddedRomModule) return null;
      library = readLibrary();
      for (const file of library.files) this.addWatchFile(file);
      return `export const EMBEDDED_LIBRARY_ROMS = ${JSON.stringify(library.entries)};`;
    },
    transformIndexHtml(html: string, { bundle }: { bundle?: object }) {
      // The development server asks for the page before the script.
      library ??= readLibrary();
      const { blocks } = library;
      if (!blocks.length) return html;
      const app = bundle && html.match(/<script type="module"[^>]*><\/script>/)?.[0];
      if (!app) return html.replace("</body>", () => `${blocks.join("\n")}\n</body>`);
      return html.replace(app, "").replace("</body>", () => (
        `${[app.replace("<script", "<script async"), ...blocks].join("\n")}\n</body>`
      ));
    },
  };
}

// The public source leaves out the consoles' firmware and uses our own.
function bootFirmware() {
  return {
    name: "gameboy-lab-firmware",
    resolveId(id: string) {
      if (id !== firmwareModule) return null;
      return firmwarePaths.find((path) => existsSync(path));
    },
  };
}

export default defineConfig({
  root: standaloneRoot,
  plugins: [
    embeddedLibraryRoms(),
    bootFirmware(),
    react(),
    viteSingleFile(),
    {
      name: "bundled-licences",
      transformIndexHtml(html) {
        const notices = [
          "LICENSE.md",
          "docs/third-party-notices.md",
          ...["react", "@fontsource/archivo-black", "@fontsource/space-grotesk", "@fontsource/ibm-plex-mono"]
            .map((name) => `node_modules/${name}/LICENSE`),
        ].map((path) => readFileSync(join(projectRoot, path), "utf8"));
        return html.replace("</body>", () => `<!--\n${notices.join("\n")}\n-->\n</body>`);
      },
    },
  ],
  server: {
    open: "/gbc-lab.html",
  },
  preview: {
    open: "/gbc-lab.html",
  },
  build: {
    outDir: outputRoot,
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    rollupOptions: {
      input: `${standaloneRoot}gbc-lab.html`,
    },
  },
  resolve: {
    alias: {
      "@": projectRoot,
    },
  },
});
