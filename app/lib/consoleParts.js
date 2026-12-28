import { caseMarkup, casePath, caseStyle, screwHead } from "./caseShape";
import { buttonMats, consoleInsides } from "./consoleBoards";

function element(className, ...children) {
  const node = document.createElement("div");
  node.className = className;
  node.append(...children);
  return node;
}

// A layer on the page body for a copy of something in the console. `source` is where
// it takes the colours and measurements it would have inherited from.
function pageLayer(className, source, properties, ...children) {
  const layer = element(`console-transition-shell console-parts ${className}`.trim(), ...children);
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  for (const property of properties) layer.style.setProperty(property, source.getPropertyValue(property));
  return layer;
}

function drawing(className, width, height, markup) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.innerHTML = markup;
  return svg;
}

function seatedCartridge(rig) {
  const cartridge = rig.querySelector(".game-cartridge")?.cloneNode(true);
  if (!cartridge) return null;
  const style = window.getComputedStyle(rig.querySelector(".game-cartridge"));
  Object.assign(cartridge.style, {
    left: style.left, top: style.top, width: style.width, height: style.height,
    transform: style.transform, transition: "none", animation: "none",
  });
  return cartridge;
}

// The cartridge in screen-only mode has its own scale, so place it by its
// visible bounds and let it leave from there.
export function captureCartridge(rig) {
  const source = rig?.querySelector(".game-cartridge");
  if (!source) return null;
  const bounds = source.getBoundingClientRect();
  if (!bounds.width) return null;
  const copy = pageLayer("", null, [], source.cloneNode(true));
  const slot = source.parentElement.getBoundingClientRect();
  copy.dataset.hiddenBottom = Math.max(0, bounds.bottom - slot.bottom);
  Object.assign(copy.style, {
    left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px`,
  });
  Object.assign(copy.firstChild.style, {
    left: "0", top: "0", width: "100%", height: "100%", transform: "none", transition: "none", animation: "none",
  });
  return copy;
}

// How wide the LCD's surround is, as a share of its picture. Element sizes like
// offsetWidth are whole numbers, which is too coarse for something this thin.
export function rimOf(frame) {
  const picture = frame.querySelector(".lcd-output").getBoundingClientRect().width;
  return (frame.getBoundingClientRect().width - picture) / 2 / picture;
}

const ARM_COLOURS = ["--pen", "--magenta", "--acid", "--cyan"];

// How deep each part sits, as a z-index on the page. The gaps leave room for the
// rear jaw of a claw, which goes right behind whatever the hand is holding.
export const DEPTH = {
  cartridge: 8, shell: 10, jack: 11, main: 13, front: 15, loose: 17, lcd: 20, face: 23, lens: 25, controls: 27, hands: 32,
};

// Build a copy of the console as separate parts, each in a layer of its own. The
// live LCD belongs to React and stays in the page, between the boards and the
// faceplate.
// Call this while the console layout is in place, even if it is not visible.
export function buildConsoleParts(handheld, frame) {
  const rig = handheld?.closest(".device-rig");
  if (!rig) return null;
  const bounds = handheld.getBoundingClientRect();
  const width = handheld.offsetWidth;
  const height = handheld.offsetHeight;
  if (!bounds.width || !width) return null;
  const scale = bounds.width / width;
  const model = handheld.classList.contains("cgb") ? "cgb" : "dmg";
  const form = ["wide", "upright"].find((name) => handheld.classList.contains(name)) ?? "real";
  const wide = form === "wide";
  const lcd = frame.getBoundingClientRect();
  const screen = {
    x: (lcd.left - bounds.left) / scale, y: (lcd.top - bounds.top) / scale,
    width: lcd.width / scale, height: lcd.height / scale,
  };

  const clone = () => {
    const copy = handheld.cloneNode(true);
    copy.querySelector(".screen-frame")?.remove();
    copy.classList.add("transition-shell-clone");
    copy.style.removeProperty("visibility");
    // A copied canvas is blank until its picture is copied too.
    const paint = handheld.querySelector(".shell-paint canvas");
    if (paint) copy.querySelector(".shell-paint canvas").getContext("2d").drawImage(paint, 0, 0);
    return copy;
  };
  const face = element("part-face", clone());
  const drawnBoards = face.querySelector(".shell-insides");
  if (drawnBoards) {
    const film = drawnBoards.cloneNode();
    film.classList.add("shell-film");
    drawnBoards.before(film);
  }
  const lens = element("part-lens", clone());
  // The hole follows the LCD's outline exactly. Any overlap would cover part of the
  // thin surround, which would then change width as the parts come and go. The LCD has
  // a lip that tucks under the lens, so nothing shows through the seam.
  const { x, y } = screen;
  const right = x + screen.width;
  const bottom = y + screen.height;
  const corner = parseFloat(window.getComputedStyle(frame).borderTopLeftRadius) || 0;
  const round = (across, down) => `a${corner} ${corner} 0 0 1 ${across * corner} ${down * corner}`;
  const opening = `path(evenodd, "M-60 -60H${width + 60}V${height + 60}H-60Z`
    + `M${x + corner} ${y}H${right - corner}${round(1, 1)}V${bottom - corner}${round(-1, 1)}`
    + `H${x + corner}${round(-1, -1)}V${y + corner}${round(1, -1)}Z")`;
  face.style.clipPath = opening;
  lens.style.clipPath = opening;
  const controls = element("part-controls", clone());

  const back = document.createElement("div");
  back.className = `handheld ${model} ${form} part-back`;
  back.dataset.shell = handheld.dataset.shell;
  if (form === "real") {
    back.style.setProperty("--outline", caseStyle(model)["--outline"]);
    back.innerHTML = `<div class="case">${caseMarkup(model)}<svg class="case-wall"><path d="${casePath(model)}"/><path d="${casePath(model)}"/></svg></div>`;
  }
  const insides = consoleInsides(model, form, screen);
  back.append(drawing("part-board", width, height, insides.shell));
  const shell = element("part-shell", back);
  const boards = insides.boards.map(({ front, back: reverse }) => {
    const turn = element("board-turn", drawing("part-board", width, height, front));
    if (reverse) turn.append(drawing("part-board board-reverse", width, height, reverse));
    return { node: element("part-circuit", turn), turn: reverse ? turn : null };
  });
  // The DMG's LCD hangs from a dark flex below it. The GBC's orange one goes up to
  // the top of the board.
  const ribbon = element(`part-ribbon ribbon-${model}`);
  const middle = y + screen.height / 2;
  const ribbonWidth = model === "cgb" ? 128 : Math.min(190, screen.width - 26);
  const ribbonEnd = model === "cgb" ? y + 14 : (wide ? bottom + 24 : 393);
  Object.assign(ribbon.style, {
    left: `${x + (screen.width - ribbonWidth) / 2}px`, width: `${ribbonWidth}px`,
    top: `${Math.min(middle, ribbonEnd)}px`, height: `${Math.abs(ribbonEnd - middle)}px`,
  });
  // The socket on the front board that holds the free end of the ribbon.
  const latch = element(`ribbon-latch latch-${model}`, element("latch-bar"));
  Object.assign(latch.style, {
    left: `${x + (screen.width - ribbonWidth) / 2 - 9}px`, width: `${ribbonWidth + 18}px`,
    top: `${model === "cgb" ? ribbonEnd - 13 : ribbonEnd - 5}px`,
  });
  boards.at(-1).node.firstChild.append(latch);
  const mats = buttonMats(insides).map(({ centre, dark, markup }) => {
    const mat = drawing(`part-board part-mat ${dark ? "mat-dark" : ""} mat-${model}`, width, height, markup);
    mat.style.transformOrigin = `${centre[0]}px ${centre[1]}px`;
    return mat;
  });
  const cartridge = seatedCartridge(rig);
  const screws = insides.posts.map(([left, top]) => {
    const screw = drawing("part-screw", 18, 18, screwHead);
    screw.style.left = `${left - 9}px`;
    screw.style.top = `${top - 9}px`;
    return screw;
  });

  const [front, ...inner] = [...boards].reverse();
  // The DMG's headphone board stays screwed to the back shell.
  const main = inner.find(({ turn }) => turn);
  const jack = inner.find(({ turn }) => !turn);
  front.node.classList.add("front-board");
  main?.node.classList.add("main-board");
  const depths = [
    [DEPTH.cartridge, cartridge], [DEPTH.shell, shell], [DEPTH.jack, jack?.node], [DEPTH.main, main?.node],
    [DEPTH.front, front.node], [DEPTH.loose, ribbon, ...mats, ...screws],
    [DEPTH.face, face], [DEPTH.lens, lens], [DEPTH.controls, controls],
  ].filter(([, part]) => part);
  const stages = depths.map(([, ...nodes]) => element("parts-stage", ...nodes));
  const style = window.getComputedStyle(handheld);
  const layers = stages.map((stage, index) => {
    const layer = pageLayer("", style, [
      "--lens-left", "--lens-top", "--lens-width", "--lens-height", "--lcd-bezel-width",
      "--cartridge-width", "--sans", ...ARM_COLOURS,
    ], stage);
    Object.assign(layer.style, {
      zIndex: depths[index][0],
      left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${width}px`, height: `${height}px`,
      transform: `scale(${scale})`,
    });
    return layer;
  });
  const [armLeft, armRight, behindLeft, behindRight] = Array.from({ length: 4 }, () => pageLayer("parts-arms", style, ARM_COLOURS));
  layers.push(behindLeft, behindRight, armLeft, armRight);
  document.body.append(...layers);

  return {
    stages, arms: [armLeft, armRight], armsBehind: [behindLeft, behindRight],
    // The layers sit on the page so the claws can reach over and under the
    // live LCD. Reposition their origins together if the rig moves or scales.
    followRig(target, looseCartridge) {
      const start = target.getBoundingClientRect();
      const armLayers = new Set([behindLeft, behindRight, armLeft, armRight]);
      const partOrigins = [...layers.filter((layer) => !armLayers.has(layer)), looseCartridge]
        .filter(Boolean)
        .map(({ style }) => ({
          style, x: parseFloat(style.left) || 0, y: parseFloat(style.top) || 0, transform: style.transform,
        }));
      // Keep each .parts-arms wrapper pinned to the viewport (inset: 0; overflow: clip)
      // and transform its child arm instead, so resizing never clips or offsets the claws.
      const armOrigins = [...armLayers]
        .flatMap((layer) => [...layer.children])
        .map(({ style }) => ({ style, transform: style.transform }));
      return () => {
        const now = target.getBoundingClientRect();
        if (!start.width || !now.width) return;
        const zoom = now.width / start.width;
        for (const { style, x, y, transform } of partOrigins) {
          style.left = `${now.left + (x - start.left) * zoom}px`;
          style.top = `${now.top + (y - start.top) * zoom}px`;
          style.transform = `scale(${zoom}) ${transform}`;
        }
        const dx = now.left - start.left * zoom;
        const dy = now.top - start.top * zoom;
        for (const { style, transform } of armOrigins) {
          style.transform = `translate(${dx}px, ${dy}px) scale(${zoom}) ${transform}`;
        }
      };
    },
    face, lens, shell, ribbon, latch, mats, screws, cartridge, drawnBoards,
    pull: model === "cgb" ? 1 : -1, scale, width, height, bounds,
    lcd: { left: lcd.left, top: lcd.top, width: lcd.width, height: lcd.height, rim: rimOf(frame) },
    boards: { front, main, jack },
    buttons: [".dpad", ".button-b", ".button-a", "[aria-label=Select]", "[aria-label=Start]"]
      .map((selector) => controls.querySelector(selector)),
    remove: () => layers.forEach((layer) => layer.remove()),
  };
}
