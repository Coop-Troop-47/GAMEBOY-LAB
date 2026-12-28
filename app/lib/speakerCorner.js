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
  const corner = document.createElement("div");
  corner.className = "speaker-corner dmg";
  const real = handheld.classList.contains("real");
  corner.classList.add(real ? "real" : "upright");
  corner.style.setProperty("--outline", handheld.style.getPropertyValue("--outline"));
  corner.style.transform = `matrix3d(1,0,${-FALL * SLOPE},0,0,1,${-FALL},0,0,0,1,0,0,0,${depth / 2},1)`;
  corner.style.transformOrigin = SLOPE_X + "px 652px";
  const cut = x => 652 - (x - SLOPE_X) * SLOPE;
  corner.style.clipPath = `polygon(180px ${cut(180) - 1}px,450px ${cut(450) - 1}px,450px 710px,180px 710px)`;
  const face = `polygon(-100px -100px,450px -100px,450px ${cut(450)}px,100px ${cut(100)}px,-100px 740px)`;
  body.append(corner);
  let paint, source;
  function copySurface() {
    corner.replaceChildren();
    // No second display, controls or input targets. Only the plastic, ink
    // and the continuation of the same six speaker slots go round the fold.
    for (const layer of handheld.querySelectorAll(":scope > :is(.case,.shell-paint,.shell-insides,.case-edges,.shell-print)")) {
      corner.append(layer.cloneNode(true));
    }
    const grille = document.createElement("div");
    grille.className = "hardware-controls";
    grille.append(handheld.querySelector(".speaker").cloneNode(true));
    corner.append(grille);
    const canvas = corner.querySelector(".shell-paint canvas");
    paint = canvas?.getContext("2d");
    source = canvas && handheld.querySelector(".shell-paint canvas");
  }
  copySurface();
  let visible;
  return {
    copySurface,
    foldOutline,
    trim(wall, a, b) {
      if (distancePastFold(a) <= 0 && distancePastFold(b) <= 0) return;
      const edge = p => depth - FALL * Math.max(0, distancePastFold(p)) + .4;
      wall.style.setProperty("--front-a", edge(a) + "px");
      wall.style.setProperty("--front-b", edge(b) + "px");
    },
    draw(flat, strength) {
      // The original face already draws the whole corner when square-on.
      const folded = flat < .998;
      if (folded !== visible) {
        visible = folded;
        handheld.style.clipPath = folded ? face : "";
        corner.style.visibility = folded ? "visible" : "hidden";
      }
      if (!folded) return;
      corner.style.setProperty("--rest-depth", flat);
      corner.style.setProperty("--rim-strength", strength);
      corner.style.setProperty("--join", (100 - 65 * flat) + "%");
      if (paint && source) {
        // The LAB paint changes every turn. Copy only the part below the fold.
        const x = Math.floor(source.width * SLOPE_X / 397);
        const y = Math.floor(source.height * 562 / 652);
        const w = source.width - x, h = source.height - y;
        paint.drawImage(source, x, y, w, h, x, y, w, h);
      }
    },
  };
}
