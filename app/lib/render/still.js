import { colourOf, paintArt } from "./art";
import { INK, weightOf } from "./ink";

// What shows from the front.
const FRONT = /^(case-front|button-tray|lens|screen-surround|lamp|speaker-cloth|dpad|a|b|select|start)$/;

// A console square on, painted once from the same parts, for a browser without WebGL2.
// It can't turn or come apart, but the page's own controls over it still work.
export function showStill(handheld, home, canvas, parts) {
  const flat = parts.filter(({ id }) => FRONT.test(id));
  // The z its front reaches, and its near faces as one path.
  const seen = (part) => {
    const { points } = part.solid, [x = 0, y = 0, z = 0] = part.at ?? [], path = new window.Path2D();
    let near = -Infinity;
    for (let i = 0; i < points.length; i += 9) {
      const [ax, ay, , bx, by, , cx, cy] = points.subarray(i, i + 9);
      // The rim that keeps a button in lies under the case.
      if (part.thin && points[i + 2] < -10) continue;
      near = Math.max(near, points[i + 2] + z, points[i + 5] + z, points[i + 8] + z);
      if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 1e-3) path.addPath(new window.Path2D(`M${ax + x} ${ay + y}L${bx + x} ${by + y}L${cx + x} ${cy + y}Z`));
    }
    return { part, near, path };
  };
  const layers = flat.map(seen).sort((a, b) => a.near - b.near);

  let lit = "off";
  function fit() {
    const { offsetWidth: width, offsetHeight: height } = handheld;
    if (!width || handheld.closest(".screen-only")) return;
    const density = window.devicePixelRatio || 1, room = 24;
    const scale = handheld.getBoundingClientRect().width / width * density;
    Object.assign(canvas, { width: Math.ceil((width + 2 * room) * scale), height: Math.ceil((height + 2 * room) * scale) });
    Object.assign(canvas.style, { left: `${-room}px`, top: `${-room}px`, width: `${width + 2 * room}px`, height: `${height + 2 * room}px` });
    const ink = canvas.getContext("2d");
    const css = (colour) => `rgb(${colourOf(home, colour).map((n, i) => i < 3 ? n * 255 : n).join(" ").replace(/ (\S+)$/, " / $1")})`;
    ink.setTransform(scale, 0, 0, scale, room * scale, room * scale);
    ink.lineJoin = "round";
    for (const { part, path } of layers) {
      const [x = 0, y = 0] = part.at ?? [], weight = weightOf(part, [[0, Infinity]]);
      ink.strokeStyle = css(INK);
      ink.lineWidth = weight * 2;
      if (weight) ink.stroke(path);
      ink.fillStyle = ink.strokeStyle = css(part.colour);
      // Closes the hairs between its triangles.
      ink.lineWidth = .4;
      ink.stroke(path);
      ink.fill(path);
      ink.save();
      ink.clip(path);
      for (const { face, box, markup, className, light = lit } of part.art ?? []) {
        if (face !== "front" || light !== lit) continue;
        const { canvas: sheet, area } = paintArt(home, markup, box, scale, [0, 0], className);
        ink.drawImage(sheet, area[0] + x, area[1] + y, area[2], area[3]);
      }
      ink.restore();
    }
  }
  handheld.addEventListener("lcdfit", fit);
  return {
    fit, wear: fit, press() {},
    light(on) {
      lit = on ? "on" : "off";
      fit();
    },
    remove() {
      handheld.removeEventListener("lcdfit", fit);
      home.remove();
      canvas.remove();
    },
  };
}
