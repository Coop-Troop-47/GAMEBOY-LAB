import { copyCart } from "./render/carts";
import { solidOn } from "./render/console";
import { openConsole } from "./render/workshop";

function element(className, ...children) {
  const node = document.createElement("div");
  node.className = className;
  node.append(...children);
  return node;
}

// A layer on the page body for a copy of a cartridge.
function pageLayer(...children) {
  const layer = element("console-transition-shell console-parts", ...children);
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  return layer;
}

function copyOf(cartridge) {
  const copy = cartridge.cloneNode(true);
  copyCart(cartridge, copy);
  Object.assign(copy.style, { transition: "none", animation: "none" });
  return copy;
}

// The cartridge in screen-only mode has its own scale, so place it by its
// visible bounds and let it leave from there.
export function captureCartridge(rig) {
  const source = rig?.querySelector(".game-cartridge");
  if (!source) return null;
  const bounds = source.getBoundingClientRect();
  if (!bounds.width) return null;
  const copy = copyOf(source);
  Object.assign(copy.style, { left: "0", top: "0", width: "100%", height: "100%", transform: "none", transformOrigin: "50% 50%" });
  const layer = pageLayer(copy);
  const seat = source.parentElement.getBoundingClientRect();
  layer.dataset.hiddenBottom = Math.max(0, bounds.bottom - seat.bottom);
  // How far it has to come up to be clear of the screen it stands behind.
  layer.dataset.inSlot = Math.max(0, bounds.bottom - seat.top);
  Object.assign(layer.style, {
    left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px`,
  });
  return layer;
}

// Moves `layers` with the rig when it moves or changes size.
function followRig(target, layers) {
  const start = target.getBoundingClientRect();
  const origins = layers.filter(Boolean).map(({ style }) => ({
    style, x: parseFloat(style.left) || 0, y: parseFloat(style.top) || 0, transform: style.transform,
  }));
  return () => {
    const now = target.getBoundingClientRect();
    if (!start.width || !now.width) return;
    const zoom = now.width / start.width;
    for (const { style, x, y, transform } of origins) {
      style.left = `${now.left + (x - start.left) * zoom}px`;
      style.top = `${now.top + (y - start.top) * zoom}px`;
      style.transform = `scale(${zoom}) ${transform}`;
    }
  };
}

// Takes the console on the page to pieces, which are drawn over it, and copies the
// cartridge in it. The live LCD belongs to React and stays in the page.
// Call this while the console layout is in place, even if it is not visible.
export function buildConsoleParts(handheld, frame) {
  const view = solidOn(handheld);
  const parts = view && openConsole(view, frame);
  if (!parts) return null;
  const seated = handheld.closest(".device-rig").querySelector(".game-cartridge");
  if (!seated) return { ...parts, followRig: (target, loose) => followRig(target, [loose]) };
  const cartridge = copyOf(seated);
  const { left, top, width, height, transform } = window.getComputedStyle(seated);
  Object.assign(cartridge.style, { left, top, width, height, transform });
  const stage = element("parts-stage", cartridge), layer = pageLayer(stage);
  Object.assign(layer.style, {
    left: `${parts.bounds.left}px`, top: `${parts.bounds.top}px`, width: `${parts.width}px`, height: `${parts.height}px`, transform: `scale(${parts.scale})`,
  });
  document.body.append(layer);
  return {
    ...parts, cartridge, stages: [...parts.stages, stage],
    followRig: (target, loose) => followRig(target, [layer, loose]),
    remove() {
      layer.remove();
      parts.remove();
    },
  };
}
