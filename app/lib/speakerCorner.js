import { casePath, clipTo } from "./caseShape";

// The DMG speaker slots cross a sloping plane. The crease passes through
// (224,652) and (397,562). Its depth is zero all along that line.
const SLOPE_X = 224;
const SLOPE = 90 / 173;
const FALL = .34;
const distancePastFold = ({ x, y }) => (x - SLOPE_X) * SLOPE + y - 652;

// Insert a vertex at each end of the crease before trimming the front
// edges of the side walls. The back edge stays straight.
function foldOutline(points) {
  const outline = [points[0]];
  for (const b of points.slice(1)) {
    const a = outline.at(-1);
    const start = distancePastFold(a), end = distancePastFold(b);
    if (start * end < 0) {
      const t = start / (start - end);
      outline.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
    }
    outline.push(b);
  }
  return outline;
}

export function speakerCorner(body, handheld, depth) {
  // The corner is cut inside a plane of its own. Chromium drops pieces of a clipped
  // plane when it sorts it among the others.
  const plane = document.createElement("div");
  plane.className = "speaker-plane";
  plane.style.visibility = "hidden";
  const corner = document.createElement("div");
  corner.className = "speaker-corner dmg";
  const real = handheld.classList.contains("real");
  corner.classList.add(real ? "real" : "upright");
  corner.style.setProperty("--outline", handheld.style.getPropertyValue("--outline"));
  plane.style.transformOrigin = SLOPE_X + "px 652px";
  const cut = x => 652 - (x - SLOPE_X) * SLOPE;
  corner.style.clipPath = `polygon(180px ${cut(180) - 1}px,450px ${cut(450) - 1}px,450px 710px,180px 710px)`;
  const front = [[-100, -100], [450, -100], [450, cut(450)], [-100, cut(-100)]];
  const polygon = points => `polygon(${points.map(([x, y]) => `${x}px ${y}px`)})`;
  const face = polygon(front);
  // Cut only what crosses the crease. Chromium drops pieces of a clipped plane when it
  // sorts it among the others, and clipping the whole front let the cartridge show through.
  handheld.style.setProperty("--face", face);
  handheld.style.setProperty("--front", real ? clipTo(casePath("dmg", { folded: true })) : face);
  // The slots sit in a turned box, so the same line is turned back into its axes.
  const slots = handheld.querySelector(".speaker");
  const middle = [slots.offsetLeft + slots.offsetWidth / 2, slots.offsetTop + slots.offsetHeight / 2];
  const turn = new window.DOMMatrix(window.getComputedStyle(slots).transform).inverse();
  slots.style.setProperty("--slots", polygon(front.map(([x, y]) => {
    const point = turn.transformPoint({ x: x - middle[0], y: y - middle[1] });
    return [point.x + slots.offsetWidth / 2, point.y + slots.offsetHeight / 2];
  })));
  plane.append(corner);
  body.append(plane);
  let paint, source;
  let visible = false;
  function copySurface() {
    corner.replaceChildren();
    // No second display, controls or input targets. Only the plastic, ink
    // and the continuation of the same six speaker slots go round the fold.
    for (const layer of handheld.querySelectorAll(":scope > :is(.case,.shell-paint,.shell-insides,.case-edges,.shell-print)")) {
      corner.append(layer.cloneNode(true));
    }
    const grille = document.createElement("div");
    grille.className = "hardware-controls";
    grille.append(slots.cloneNode(true));
    corner.append(grille);
    const canvas = corner.querySelector(".shell-paint canvas");
    paint = canvas?.getContext("2d");
    source = canvas && handheld.querySelector(".shell-paint canvas");
    copyPaint();
  }
  // The LAB paint keeps moving. Copy only the part below the fold, each time it is
  // painted, however often the case itself is posed.
  function copyPaint() {
    if (!visible || !paint) return;
    const x = Math.floor(source.width * SLOPE_X / 397);
    const y = Math.floor(source.height * 562 / 652);
    const w = source.width - x, h = source.height - y;
    paint.drawImage(source, x, y, w, h, x, y, w, h);
  }
  copySurface();
  handheld.addEventListener("shellpaint", copyPaint);
  return {
    copySurface,
    foldOutline,
    trim(wall, a, b) {
      if (distancePastFold(a) <= 0 && distancePastFold(b) <= 0) return;
      const edge = p => `calc(${depth + .4}px - ${FALL * Math.max(0, distancePastFold(p))}px * var(--fold))`;
      wall.classList.add("trimmed");
      wall.style.setProperty("--front-a", edge(a));
      wall.style.setProperty("--front-b", edge(b));
    },
    // `slope` is how much of the fold to show, from 0 to 1.
    draw(folded, slope, strength, lift) {
      if (folded !== visible) {
        visible = folded;
        handheld.toggleAttribute("data-folded", folded);
        plane.style.visibility = folded ? "visible" : "hidden";
        copyPaint();
      }
      if (!folded) return;
      const fall = FALL * slope;
      body.style.setProperty("--fold", slope);
      plane.style.transform = `matrix3d(1,0,${-fall * SLOPE},0,0,1,${-fall},0,0,0,1,0,0,0,${depth / 2},1)`;
      corner.style.setProperty("--rim-strength", strength);
      corner.style.setProperty("--shell-lift", lift);
      corner.style.setProperty("--join", "100%");
    },
    remove() {
      handheld.removeEventListener("shellpaint", copyPaint);
      handheld.removeAttribute("data-folded");
      handheld.style.removeProperty("--face");
      handheld.style.removeProperty("--front");
      slots.style.removeProperty("--slots");
    },
  };
}
