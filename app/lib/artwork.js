import { bareTitle, fileStem, readTitle, regionsOf, titleMatch } from "./gameTitles.js";
import { createLabel } from "./labels/label.js";

// The cartridge arms and the label frame wait for this, so it can't go on for long.
const SEARCH_LIMIT_MS = 9000;
const HOST_LIMIT_MS = 4000;
const MAX_ARTWORK_BYTES = 3_000_000;
const MAX_COVER_NAMES = 12;
const COVERS_AT_ONCE = 4;

const SYSTEMS = { gb: "Nintendo - Game Boy", gbc: "Nintendo - Game Boy Color" };
// Used in this order when nothing says which region a cartridge is from.
const REGIONS = ["World", "USA", "Europe", "Australia", "Japan"];
// Tags that a normal release can have. Any other marks a later re-release.
const USUAL_TAGS = /^(?:World|USA|Europe|Australia|Japan|France|Germany|Spain|Italy|Rev \w+|SGB Enhanced|GB Compatible|Rumble Version|[A-Z][a-z](?:-[A-Z]+)?|, ?|\+)+$/;
const UNFINISHED = /\((?:[^)]*\b)?(?:Proto|Beta|Sample|Demo|Pirate|Unl)\b/i;

let crcTable;
export function crc32(bytes) {
  crcTable ??= Uint32Array.from({ length: 256 }, (_, i) => {
    let value = i;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
    return value;
  });
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0").toUpperCase();
}

// Reads a No-Intro list, which has the proper name and checksum of every known cartridge.
export function readGameList(text, system) {
  return [...text.matchAll(/^game \(\r?\n\tname "(.*)"\r?$([\s\S]*?)^\)/gm)].map(([, name, body]) => ({
    name,
    system,
    crc: body.match(/\bcrc ([0-9A-F]{8})\b/i)?.[1].toUpperCase() || "",
    title: readTitle(name),
  }));
}

// Every name a game's cover may be filed under, best first. The checksum settles
// which game it is, whatever the file is called. Otherwise its name has to do.
export function coverNames(games, { crc, fileName, title, system }) {
  const exact = games.find((game) => game.crc === crc);
  let wanted = exact?.title;
  if (!wanted) {
    for (const name of [fileName, title]) {
      const asked = readTitle(name);
      const scored = games.map((game) => ({ game, score: titleMatch(asked, game.title) }));
      const best = Math.max(0, ...scored.map(({ score }) => score));
      if (!best) continue;
      let winners = scored.filter(({ score }) => score === best).map(({ game }) => game);
      // The same game often has another name in Japan.
      if (new Set(winners.map((game) => game.title.key)).size > 1) {
        const marked = regionsOf(fileName);
        const from = REGIONS.filter((region) => (marked.size ? marked.has(region) : region !== "Japan"));
        winners = winners.filter((game) => from.some((region) => regionsOf(game.name).has(region)));
      }
      // Two games that fit equally well would only be a guess.
      if (new Set(winners.map((game) => game.title.key)).size !== 1) continue;
      wanted = winners[0].title;
      break;
    }
  }
  if (!wanted) return [];
  const regions = regionsOf(exact?.name || fileName);
  const rank = (game) => {
    const own = regionsOf(game.name);
    const usual = REGIONS.findIndex((region) => own.has(region));
    const reissue = [...game.name.matchAll(/\(([^)]*)\)/g)].some(([, tag]) => !USUAL_TAGS.test(tag));
    return (game === exact ? 0 : 1000)
      + (reissue ? 200 : 0)
      + (UNFINISHED.test(game.name) ? 100 : 0)
      + (REGIONS.concat("France", "Germany", "Spain", "Italy").some((region) => regions.has(region) && own.has(region)) ? 0 : 20)
      + (game.system === system ? 0 : 10)
      + (usual < 0 ? REGIONS.length : usual);
  };
  return games
    .filter((game) => game.title.key === wanted.key)
    .sort((left, right) => rank(left) - rank(right))
    .slice(0, MAX_COVER_NAMES)
    .map(({ name, system: shelf }) => ({ name, system: shelf }));
}

async function get(url, signal) {
  return globalThis.fetch(url, {
    // Older browsers can only follow one limit, so they keep to the overall one.
    signal: globalThis.AbortSignal.any?.([signal, globalThis.AbortSignal.timeout(HOST_LIMIT_MS)]) ?? signal,
    cache: "force-cache",
  });
}

// GitHub turns people away when it is busy. jsDelivr has the same files.
async function getFromGitHub(repository, path, signal) {
  const file = path.split("/").map(encodeURIComponent).join("/");
  let response;
  try {
    response = await get(`https://raw.githubusercontent.com/${repository}/master/${file}`, signal);
  } catch {
    signal.throwIfAborted();
  }
  if (response?.ok || response?.status === 404) return response;
  return get(`https://cdn.jsdelivr.net/gh/${repository}@master/${file}`, signal);
}

const gameLists = new Map();
function loadGameList(system, signal) {
  if (!gameLists.has(system)) {
    const loading = getFromGitHub("libretro/libretro-database", `metadat/no-intro/${SYSTEMS[system]}.dat`, signal)
      .then(async (response) => {
        if (!response.ok) throw new Error("The game list is not available.");
        return readGameList(await response.text(), system);
      });
    gameLists.set(system, loading);
    loading.catch(() => gameLists.delete(system));
  }
  return gameLists.get(system);
}

async function loadGames(signal) {
  const lists = await Promise.allSettled(Object.keys(SYSTEMS).map((system) => loadGameList(system, signal)));
  return lists.flatMap(({ value }) => value || []);
}

const IMAGES = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/gif", [0x47, 0x49, 0x46, 0x38]],
  ["image/bmp", [0x42, 0x4d]],
];

async function readPicture(response) {
  if (!response?.ok) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  const type = IMAGES.find(([, start]) => start.every((value, i) => bytes[i] === value))?.[0];
  if (!type) return { text: bytes.length < 400 ? new globalThis.TextDecoder().decode(bytes).trim() : "" };
  if (bytes.length > MAX_ARTWORK_BYTES) return null;
  return {
    url: await new Promise((resolve, reject) => {
      const reader = new globalThis.FileReader();
      reader.onerror = () => reject(reader.error || new Error("Unable to keep the cartridge artwork."));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(new globalThis.Blob([bytes], { type }));
    }),
  };
}

async function libretroPicture(folder, { name, system }, signal, hops = 0) {
  // Libretro leaves out the characters that Windows doesn't allow in file names.
  const file = `${name.replace(/[&*/:`<>?\\|"]/g, "_")}.png`;
  const picture = await readPicture(await getFromGitHub(
    `libretro-thumbnails/${SYSTEMS[system].replaceAll(" ", "_")}`,
    `${folder}/${file}`,
    signal,
  ));
  // One cover shared by several cartridges is a line of text naming the other file.
  const alias = picture?.text?.match(/^([^/\\]+)\.png$/i)?.[1];
  if (alias && hops < 2) return libretroPicture(folder, { name: alias, system }, signal, hops + 1);
  return picture?.url || null;
}

// Asks for a few at a time, and keeps the best one rather than the quickest.
async function firstLibretroPicture(folder, names, signal) {
  for (let i = 0; i < names.length; i += COVERS_AT_ONCE) {
    const group = await Promise.allSettled(
      names.slice(i, i + COVERS_AT_ONCE).map((name) => libretroPicture(folder, name, signal)),
    );
    const found = group.find(({ value }) => value);
    if (found) return found.value;
    signal.throwIfAborted();
  }
  return null;
}

// Only articles that Wikipedia lists as Game Boy games count. Their other names,
// such as a longer title, are the pages that redirect to them.
async function wikipediaPicture(title, signal) {
  const query = new globalThis.URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    origin: "*",
    generator: "search",
    // Every word has to be on the page, and subtitles often aren't.
    gsrsearch: `${title.split(" - ")[0].replace(/["|:]/g, " ")} incategory:"Game Boy games|Game Boy Color games"`,
    gsrlimit: "10",
    prop: "pageimages|redirects",
    piprop: "thumbnail",
    pithumbsize: "640",
    pilicense: "any",
    rdlimit: "max",
  });
  const response = await get(`https://en.wikipedia.org/w/api.php?${query}`, signal);
  if (!response.ok) return null;
  const pages = (await response.json()).query?.pages || [];
  const wanted = readTitle(title);
  const page = pages
    .filter((entry) => entry.thumbnail)
    .map((entry) => ({
      ...entry,
      score: Math.max(...[entry, ...(entry.redirects || [])].map((name) => titleMatch(wanted, readTitle(name.title)))),
    }))
    .filter(({ score }) => score >= 0.9)
    .sort((left, right) => right.score - left.score || left.index - right.index)[0];
  if (!page) return null;
  return (await readPicture(await get(page.thumbnail.source, signal)))?.url || null;
}

async function homebrewPicture(title, signal) {
  const words = title
    .replace(/^(.*?), (The|An?)(?= - |$)/i, "$2 $1")
    .normalize("NFKD").replace(/\p{Diacritic}|['’]/gu, "")
    .toLowerCase().match(/[a-z0-9]+/g) || [];
  for (const folder of new Set([words.join("-"), words.join("")])) {
    if (!folder) continue;
    const response = await getFromGitHub("gbdev/database", `entries/${folder}/game.json`, signal);
    if (!response.ok) continue;
    const entry = await response.json();
    if (titleMatch(readTitle(title), readTitle(entry.title)) !== 1) continue;
    const pictures = entry.screenshots || [];
    const file = pictures.find((name) => /^cover\.(?!gif)/i.test(name))
      || pictures.find((name) => !/\.gif$/i.test(name))
      || pictures[0];
    if (!file) continue;
    const picture = await readPicture(await getFromGitHub("gbdev/database", `entries/${folder}/${file}`, signal));
    if (picture?.url) return picture.url;
  }
  return null;
}

async function searchForArtwork({ bytes, fileName, title, system }, signal) {
  const attempt = async (artworkSource, search) => {
    try {
      const artwork = await search;
      return artwork && { artwork, artworkSource };
    } catch {
      signal.throwIfAborted();
      return null;
    }
  };
  const games = loadGames(signal);
  const stem = { name: fileStem(fileName), system };
  // A file with its proper name needs no looking up.
  const named = await attempt("libretro", libretroPicture("Named_Boxarts", stem, signal));
  if (named) return named;

  let names = coverNames(await games, { crc: crc32(bytes), fileName, title, system });
  const officialTitle = bareTitle(names[0]?.name || title || fileName);
  // Without a match in the list, the usual names are still worth a try.
  if (!names.length) names = ["World", "USA, Europe", "USA"].map((region) => ({ name: `${officialTitle} (${region})`, system }));
  return await attempt("libretro", firstLibretroPicture("Named_Boxarts", names, signal))
    || await attempt("wikipedia", wikipediaPicture(officialTitle, signal))
    || await attempt("homebrew hub", homebrewPicture(officialTitle, signal))
    || await attempt("libretro", firstLibretroPicture("Named_Titles", names, signal));
}

export async function resolveRomArtwork({ bytes, fileName, title, system, seed }) {
  let found = null;
  try {
    found = await searchForArtwork({ bytes, fileName, title, system }, globalThis.AbortSignal.timeout(SEARCH_LIMIT_MS));
  } catch {
    // Offline or out of time, so LAB makes the label.
  }
  return found || {
    artwork: createLabel(title || fileStem(fileName), system, seed),
    artworkSource: "generated",
  };
}
