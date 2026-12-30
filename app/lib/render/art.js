// Draws flat SVG art straight onto a canvas, with the page's own colours, classes and
// fonts. An SVG used as a picture sees none of those, and takes a moment to load.
const SVG = "http://www.w3.org/2000/svg";
const number = (el, name) => el[name]?.baseVal?.value ?? 0;

function shapeOf(el) {
  switch (el.localName) {
    case "path": return new window.Path2D(el.getAttribute("d") ?? "");
    case "polygon": case "polyline": return new window.Path2D(`M${el.getAttribute("points")}${el.localName === "polygon" ? "Z" : ""}`);
    case "line": return new window.Path2D(`M${number(el, "x1")} ${number(el, "y1")}L${number(el, "x2")} ${number(el, "y2")}`);
    case "circle": case "ellipse": {
      const path = new window.Path2D();
      const [rx, ry] = el.localName === "circle" ? [number(el, "r"), number(el, "r")] : [number(el, "rx"), number(el, "ry")];
      path.ellipse(number(el, "cx"), number(el, "cy"), rx, ry, 0, 0, 2 * Math.PI);
      return path;
    }
    case "rect": {
      const path = new window.Path2D();
      const [x, y, w, h] = ["x", "y", "width", "height"].map((name) => number(el, name));
      const [rx, ry] = [number(el, "rx"), number(el, "ry")];
      if (rx || ry) path.roundRect(x, y, w, h, { x: Math.min(w / 2, rx || ry), y: Math.min(h / 2, ry || rx) });
      else path.rect(x, y, w, h);
      return path;
    }
    default: return null;
  }
}

// Pictures have to be decoded before anything can be painted with them.
const pictures = new Map();
export const isLoaded = (source) => pictures.has(source);
// Keeps a picture, or a canvas, that art can then show by the name `source`.
export function keepPicture(source, picture) {
  // Only the last few are worth keeping.
  if (pictures.size > 24) pictures.delete(pictures.keys().next().value);
  pictures.set(source, picture);
  return source;
}
export const loadPicture = (source) => {
  if (!source || pictures.has(source)) return null;
  const picture = new window.Image();
  picture.src = source;
  return picture.decode().catch(() => {}).then(() => {
    keepPicture(source, picture);
  });
};
function image(ink, el, style, opacity) {
  const picture = pictures.get(el.getAttribute("href"));
  if (!picture) return;
  const { naturalWidth: wide = picture.width, naturalHeight: high = picture.height } = picture;
  if (!wide) return;
  let [x, y, w, h] = ["x", "y", "width", "height"].map((name) => number(el, name));
  if (el.getAttribute("preserveAspectRatio") !== "none") {
    const k = Math.min(w / wide, h / high);
    const [across, down] = [wide * k, high * k];
    [x, y, w, h] = [x + (w - across) / 2, y + (h - down) / 2, across, down];
  }
  ink.globalAlpha = opacity;
  ink.imageSmoothingEnabled = style.imageRendering !== "pixelated";
  ink.imageSmoothingQuality = "high";
  ink.drawImage(picture, x, y, w, h);
}

const named = (el, reference) => {
  const id = /#([^")]+)/.exec(reference)?.[1];
  return id ? el.ownerSVGElement.querySelector(`#${window.CSS.escape(id)}`) : null;
};
const lengthOf = (text, full) => parseFloat(text) * (text.endsWith("%") ? full / 100 : 1);

function gradient(ink, el, source, path) {
  const list = source.gradientUnits.baseVal === 2;
  // Shares of the shape's own box, unless it says otherwise.
  const box = list ? el.getBBox() : { x: 0, y: 0, width: 1, height: 1 };
  const read = (name, fallback) => lengthOf(source.getAttribute(name) ?? fallback, 1);
  const paint = source.localName === "linearGradient"
    ? ink.createLinearGradient(read("x1", "0"), read("y1", "0"), read("x2", "100%"), read("y2", "0"))
    : ink.createRadialGradient(read("fx", source.getAttribute("cx") ?? "50%"), read("fy", source.getAttribute("cy") ?? "50%"), 0,
      read("cx", "50%"), read("cy", "50%"), read("r", "50%"));
  for (const stop of source.children) {
    const style = window.getComputedStyle(stop);
    paint.addColorStop(stop.offset.baseVal, `color-mix(in srgb, ${style.stopColor} ${style.stopOpacity * 100}%, transparent)`);
  }
  const place = new window.DOMMatrix([box.width, 0, 0, box.height, box.x, box.y]);
  const own = source.gradientTransform.baseVal.consolidate()?.matrix;
  if (own) place.multiplySelf(new window.DOMMatrix([own.a, own.b, own.c, own.d, own.e, own.f]));
  ink.save();
  ink.clip(path, window.getComputedStyle(el).fillRule);
  ink.transform(place.a, place.b, place.c, place.d, place.e, place.f);
  ink.fillStyle = paint;
  ink.fillRect(-1e4, -1e4, 2e4, 2e4);
  ink.restore();
}

function letters(ink, el, style, opacity) {
  ink.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  if ("fontStretch" in ink) ink.fontStretch = style.fontStretch === "100%" ? "normal" : ink.fontStretch;
  ink.textBaseline = "alphabetic";
  ink.textAlign = "left";
  let index = 0;
  const own = el.localName === "text" ? el : el.closest("text");
  // Nested spans count on from the letters before them.
  const walker = document.createTreeWalker(own, window.NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const mine = node.parentElement === el;
    for (const letter of node.data.replace(/\s+/g, " ")) {
      if (index >= own.getNumberOfChars()) return;
      if (mine && letter !== " ") {
        const { x, y } = own.getStartPositionOfChar(index);
        const turn = own.getRotationOfChar(index);
        ink.save();
        ink.translate(x, y);
        if (turn) ink.rotate(turn * Math.PI / 180);
        const line = () => {
          if (style.stroke === "none") return;
          stroked(ink, style, opacity);
          ink.strokeText(letter, 0, 0);
        };
        if (style.paintOrder.startsWith("stroke")) line();
        if (style.fill !== "none") {
          ink.globalAlpha = opacity * style.fillOpacity;
          ink.fillStyle = style.fill;
          ink.fillText(letter, 0, 0);
        }
        if (!style.paintOrder.startsWith("stroke")) line();
        ink.restore();
      }
      index++;
    }
  }
}

function stroked(ink, style, opacity) {
  ink.globalAlpha = opacity * style.strokeOpacity;
  ink.strokeStyle = style.stroke;
  ink.lineWidth = parseFloat(style.strokeWidth);
  ink.lineCap = style.strokeLinecap;
  ink.lineJoin = style.strokeLinejoin;
  ink.miterLimit = style.strokeMiterlimit;
  ink.setLineDash(style.strokeDasharray === "none" ? [] : style.strokeDasharray.split(/[ ,]+/).map(parseFloat));
  ink.lineDashOffset = parseFloat(style.strokeDashoffset) || 0;
}

function draw(ink, el, above) {
  if (["defs", "clipPath", "linearGradient", "radialGradient", "title"].includes(el.localName)) return;
  const style = window.getComputedStyle(el);
  if (style.display === "none") return;
  const opacity = above * style.opacity;
  if (!opacity) return;
  ink.save();
  const move = el.transform?.baseVal.consolidate()?.matrix;
  if (move) ink.transform(move.a, move.b, move.c, move.d, move.e, move.f);
  else if (style.transform !== "none" && el.localName !== "svg") {
    const { a, b, c, d, e, f } = new window.DOMMatrix(style.transform);
    ink.transform(a, b, c, d, e, f);
  }
  const clip = style.clipPath === "none" ? null : named(el, style.clipPath);
  if (clip) {
    const edge = new window.Path2D();
    for (const child of clip.children) edge.addPath(shapeOf(child));
    ink.clip(edge);
  }
  const path = shapeOf(el);
  if (path) {
    const line = () => {
      if (style.stroke === "none" || !parseFloat(style.strokeWidth)) return;
      stroked(ink, style, opacity);
      ink.stroke(path);
    };
    if (style.paintOrder.startsWith("stroke")) line();
    ink.globalAlpha = opacity * style.fillOpacity;
    if (style.fill.startsWith("url")) gradient(ink, el, named(el, style.fill), path);
    else if (style.fill !== "none") {
      ink.fillStyle = style.fill;
      ink.fill(path, style.fillRule);
    }
    if (!style.paintOrder.startsWith("stroke")) line();
  } else {
    if (el.localName === "text" || el.localName === "tspan") letters(ink, el, style, opacity);
    if (el.localName === "image") image(ink, el, style, opacity);
    if (el.localName === "use") {
      ink.translate(number(el, "x"), number(el, "y"));
      const copy = named(el, el.href.baseVal);
      if (copy) draw(ink, copy, opacity);
    }
    for (const child of el.children) draw(ink, child, opacity);
  }
  ink.restore();
}

// Where the canvas for art in `box` lies, in whole device pixels, and back in the art's units.
function sheetFor([x, y, width, height], scale, [ox, oy] = [0, 0]) {
  const left = Math.floor(ox + x * scale), top = Math.floor(oy + y * scale);
  const across = Math.max(1, Math.ceil(ox + (x + width) * scale) - left), down = Math.max(1, Math.ceil(oy + (y + height) * scale) - top);
  return { left, top, across, down, area: [(left - ox) / scale, (top - oy) / scale, across / scale, down / scale] };
}
export const areaOf = (box, scale, origin) => sheetFor(box, scale, origin).area;

// `home` is a hidden place in the console, so classes and colours match the shell it
// wears. The canvas covers `box`, in the art's units, starting at whole device pixels.
export function paintArt(home, markup, box, scale, [ox, oy] = [0, 0], className = "") {
  const { left, top, across, down, area } = sheetFor(box, scale, [ox, oy]);
  const canvas = document.createElement("canvas");
  canvas.width = across;
  canvas.height = down;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", className);
  svg.innerHTML = markup;
  home.append(svg);
  const ink = canvas.getContext("2d");
  ink.setTransform(scale, 0, 0, scale, ox - left, oy - top);
  for (const child of svg.children) draw(ink, child, 1);
  svg.remove();
  return { canvas, area };
}

// Any colour the page can write, as four shares of one.
let dab = null;
const mixed = new Map();
export function colourOf(home, value) {
  if (palette?.has(value)) return palette.get(value);
  home.style.color = "";
  home.style.color = value;
  const seen = window.getComputedStyle(home).color;
  if (!mixed.has(seen)) {
    dab ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    dab.clearRect(0, 0, 1, 1);
    dab.fillStyle = seen;
    dab.fillRect(0, 0, 1, 1);
    mixed.set(seen, [...dab.getImageData(0, 0, 1, 1).data].map((n) => n / 255));
  }
  palette?.set(value, mixed.get(seen));
  return mixed.get(seen);
}

// Asks the page for each colour once during `run`, in which nothing it depends on changes.
let palette = null;
export function onOnePalette(run) {
  palette = new Map();
  try {
    return run();
  } finally {
    palette = null;
  }
}
