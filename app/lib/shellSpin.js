import { caseMarkup, casePath, caseStyle, rimMarkup } from "./caseShape";
import { playAlong, playSound } from "./deskSounds";

// Changing colour: the console is flicked into the air like a coin and comes down
// in its new case. It turns in steps, like a sprite, and shows its back on the way.
const WIND_UP = 180;
const IMPACT = 900;
const SPIN_DURATION = 1320;
const TURNS = 720;
const TWIST = -26;
const STEP = 15;
const THICKNESS = 66;
const HOP = 92;

const turnedBy = (t) => TWIST + (TURNS - TWIST) * (1 - (1 - t) ** 1.45);

function poseAt(time, hop) {
  if (time < WIND_UP) {
    const t = 1 - (1 - time / WIND_UP) ** 2;
    return { angle: TWIST * t, y: 0, sx: 1 + 0.018 * t, sy: 1 - 0.04 * t, lift: 1 - 0.7 * t };
  }
  if (time < IMPACT) {
    const t = (time - WIND_UP) / (IMPACT - WIND_UP);
    const angle = turnedBy(t);
    const height = 4 * t * (1 - t);
    return { angle: Math.round(angle / STEP) * STEP, y: -hop * height, sx: 1, sy: 1 + 0.02 * height, lift: 1 + 2.4 * height };
  }
  // It lands flat, gives, and rocks to a stop.
  const t = (time - IMPACT) / (SPIN_DURATION - IMPACT);
  const fade = (1 - t) ** 2;
  const give = Math.cos(t * Math.PI * 3) * fade;
  return {
    angle: TURNS + Math.sin(t * Math.PI * 3) * 13 * fade, y: -7 * Math.sin(Math.min(1, t * 1.6) * Math.PI) * fade,
    sx: 1 + 0.03 * give, sy: 1 - 0.045 * give, lift: 1 - 0.8 * give,
  };
}

// The air is loudest and highest while the console turns fastest, and is cut twice
// a turn as the flat of the case comes round. The landing rocks with the last pose.
const AIR_STEPS = 60;
function spinSounds(at) {
  const air = Array.from({ length: AIR_STEPS }, (_, i) => {
    const t = (i / AIR_STEPS * IMPACT - WIND_UP) / (IMPACT - WIND_UP);
    if (t < 0) return [0, 0];
    const speed = (1 - t) ** 0.45;
    const flat = Math.abs(Math.cos(turnedBy(t) * Math.PI / 180));
    return [speed * (0.2 + 0.8 * flat), speed * 9 + flat * 5];
  });
  return [playAlong("air", air, IMPACT, { at }), playSound("slap", { at, delay: IMPACT })];
}

const SCREW = (x, y) => `<circle class="reverse-screw" cx="${x}" cy="${y}" r="6"/><path d="M${x} ${y}V${y - 4}M${x} ${y}L${x - 3.5} ${y + 2}M${x} ${y}L${x + 3.5} ${y + 2}"/>`;
const print = (x, y, width) => Array.from({ length: 5 }, (_, i) => `M${x} ${y + i * 8}H${x + width * [1, 0.94, 0.98, 0.9, 0.6][i]}`).join("");

function reverseMarkup(model, width, height) {
  if (width > height) {
    return `<rect class="reverse-label" x="${width / 2 - 120}" y="34" width="240" height="84" rx="5"/>
      <path class="reverse-print" d="${print(width / 2 - 106, 72, 212)}"/><text x="${width / 2}" y="60">GAME BOY</text>
      <path class="reverse-door" d="M${width / 2 - 130} 140H${width / 2 + 130}V262H${width / 2 - 130}Z"/>
      ${[[30, 34], [width - 30, 34], [44, height - 40], [width - 44, height - 40]].map(([x, y]) => SCREW(x, y)).join("")}`;
  }
  if (model === "cgb") {
    return `<path class="reverse-slot" d="M66 0H292V82H66Z"/><path class="reverse-bay" d="M42 88H316V316H42Z"/><path class="reverse-seam" d="M42 88H316"/>
      <rect class="reverse-label" x="54" y="196" width="250" height="106" rx="5"/><path class="reverse-print" d="${print(66, 236, 226)}"/>
      <text x="179" y="222">GAME BOY COLOR</text>
      <path class="reverse-door" d="M48 326H310V478Q310 498 290 500H68Q48 498 48 478Z"/><path class="reverse-emboss" d="M122 398H236V432H122Z"/>
      <text class="reverse-stamp" x="179" y="421">GAME BOY</text><path class="reverse-latch" d="M150 488H208V524H150Z"/>
      ${[[32, 52], [326, 52], [26, 262], [332, 262]].map(([x, y]) => SCREW(x, y)).join("")}`;
  }
  return `<path class="reverse-slot" d="M66 0H331V104H66Z"/><path class="reverse-bay" d="M46 112H351V330H46Z"/>
    <path class="reverse-seam" d="M0 32H66M331 32H397M46 128H351M46 142H351M46 156H351"/>
    <rect class="reverse-label" x="84" y="182" width="229" height="122" rx="6"/><path class="reverse-print" d="${print(98, 232, 200)}"/>
    <text x="198" y="214">GAME BOY</text>
    <path class="reverse-door" d="M54 366H343V584H54Z"/><path class="reverse-seam" d="${Array.from({ length: 8 }, (_, i) => `M80 ${404 + i * 13}H317`).join("")}"/>
    <path class="reverse-latch" d="M168 356H229V384H168Z"/>
    ${[[30, 56], [367, 56], [28, 340], [369, 340], [36, 616], [361, 616]].map(([x, y]) => SCREW(x, y)).join("")}`;
}

// The solid between the two faces: the case's own outline, repeated through its
// thickness. Every curve and corner carries round the side as it would in plastic.
const SLICES = 44;
const MARGIN = 84;
const PEN = "#1a1b24";
// Heights down the side, as a share of the case, for the parts moulded into it.
const SIDE_PARTS = {
  dmg: { left: [["wheel", 0.2, 0.3]], right: [["port", 0.12, 0.19], ["wheel", 0.24, 0.34]] },
  cgb: { left: [["port", 0.19, 0.26], ["wheel", 0.46, 0.57]], right: [["switch", 0.2, 0.3]] },
};

function outlineOf(node, model, width, height) {
  const path = new window.Path2D();
  // Centred across, and with the lip that shows under the case.
  if (node.classList.contains("real")) {
    path.addPath(new window.Path2D(casePath(model, { foot: 6 })), new window.DOMMatrix([1, 0, 0, 1, -width / 2, 0]));
    return path;
  }
  const style = window.getComputedStyle(node);
  const [topLeft, topRight, bottomRight, bottomLeft] = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((corner) => {
    const [x, y = x] = style[`border${corner}Radius`].split(" ");
    const size = (value, full) => parseFloat(value) * (value.endsWith("%") ? full / 100 : 1);
    return { x: size(x, width), y: size(y, height) };
  });
  const [left, right, bottom] = [-width / 2, width / 2, height + 6];
  path.moveTo(left + topLeft.x, 0);
  path.lineTo(right - topRight.x, 0);
  path.ellipse(right - topRight.x, topRight.y, topRight.x, topRight.y, 0, -Math.PI / 2, 0);
  path.lineTo(right, bottom - bottomRight.y);
  path.ellipse(right - bottomRight.x, bottom - bottomRight.y, bottomRight.x, bottomRight.y, 0, 0, Math.PI / 2);
  path.lineTo(left + bottomLeft.x, bottom);
  path.ellipse(left + bottomLeft.x, bottom - bottomLeft.y, bottomLeft.x, bottomLeft.y, 0, Math.PI / 2, Math.PI);
  path.lineTo(left, topLeft.y);
  path.ellipse(left + topLeft.x, topLeft.y, topLeft.x, topLeft.y, 0, Math.PI, Math.PI * 1.5);
  path.closePath();
  return path;
}

function mould(canvas, outline, { model, wide, width, height }) {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = (width + MARGIN * 2) * scale;
  canvas.height = (height + MARGIN * 2) * scale;
  Object.assign(canvas.style, {
    left: `${-MARGIN}px`, top: `${-MARGIN}px`, width: `${width + MARGIN * 2}px`, height: `${height + MARGIN * 2}px`,
  });
  const context = canvas.getContext("2d");
  const parts = wide ? null : SIDE_PARTS[model];

  return ({ sin, cos, sx, sy, lift }) => {
    // The case and back colours come from the stylesheet.
    const { color: front, borderTopColor: back } = window.getComputedStyle(canvas);
    const across = (Math.abs(cos) < 0.01 ? 0.01 : cos) * sx;
    const slice = (depth) => {
      // Seen from the side, the edges round off towards each face.
      const near = Math.max(0, (Math.abs(depth) - 0.42) / 0.08);
      const round = 7 * (1 - Math.sqrt(1 - near ** 2)) * sin ** 8;
      const path = new window.Path2D();
      path.addPath(outline, new window.DOMMatrix([
        across, 0, 0, sy * (1 - 2 * round / height), depth * THICKNESS * sin, height * (1 - sy) + round,
      ]));
      return path;
    };
    // From the far face to the near one, each a fraction of the thickness from the middle.
    const depths = Array.from({ length: SLICES + 1 }, (_, i) => (i / SLICES - 0.5) * (cos < 0 ? -1 : 1));
    const slices = depths.map(slice);
    const solid = new window.Path2D();
    slices.forEach((path) => solid.addPath(path));

    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width + MARGIN * 2, height + MARGIN * 2);
    context.translate(MARGIN + width / 2, MARGIN);
    context.save();
    context.translate(10 * lift, 16 * lift);
    context.fillStyle = "#1a1b2426";
    context.fill(solid);
    context.restore();

    context.lineJoin = "round";
    context.lineWidth = 4;
    context.strokeStyle = PEN;
    context.stroke(solid);

    // Light comes from the upper left, as on the faces.
    const lit = sin > 0;
    const shade = context.createLinearGradient(0, 0, 0, height);
    for (const [stop, dark] of [[0, 0], [0.7, 0.03], [1, 0.2]]) {
      shade.addColorStop(stop, `rgb(34 18 58 / ${dark + (lit ? 0.1 : 0.3)})`);
    }
    slices.forEach((path, i) => {
      const depth = depths[i];
      context.fillStyle = depth > 0 ? front : back;
      context.fill(path);
      context.fillStyle = shade;
      context.fill(path);
      // A softened edge beside each face, and the seam where the halves meet.
      const edge = Math.abs(depth);
      if (edge > 0.4 && edge < 0.47) {
        context.fillStyle = lit ? "#ffffff52" : "#ffffff29";
        context.fill(path);
      } else if (edge < 0.012) {
        context.fillStyle = PEN;
        context.fill(path);
      }
    });

    // Wheels and sockets sit across the seam, on the side that faces us.
    const wall = (lit ? -1 : 1) * width / 2 * across;
    const reach = THICKNESS * Math.abs(sin);
    for (const [kind, from, to] of parts?.[lit ? "left" : "right"] ?? []) {
      const half = reach * (kind === "wheel" ? 0.15 : 0.2);
      if (half < 2) continue;
      const top = height * (1 - sy) + from * height * sy;
      const tall = (to - from) * height * sy;
      context.fillStyle = PEN;
      context.fillRect(wall - half, top, half * 2, tall);
      context.fillStyle = kind === "port" ? "#3b3948" : "#6d6a7c";
      context.fillRect(wall - half + 2, top + 2, Math.max(0, half * 2 - 4), kind === "switch" ? tall * 0.45 : tall - 4);
      if (kind === "wheel") {
        context.fillStyle = PEN;
        for (let y = top + 6; y < top + tall - 3; y += 6) context.fillRect(wall - half, y, half * 2, 2);
      }
    }
    // Close the near edge with a line as heavy as the rest.
    context.lineWidth = 4;
    if (Math.abs(cos) > 0.05) context.stroke(slices.at(-1));
  };
}

function part(className, model, wide) {
  const node = document.createElement("div");
  node.className = `${className} ${model} ${wide ? "wide" : ""}`;
  node.setAttribute("aria-hidden", "true");
  return node;
}

// `wear` is called with the case to show each time the console is edge on.
// Returns the animation that times the whole move.
export function spinShell(rig, { model, wide, from, to, wear }) {
  const handheld = rig.querySelector(".handheld");
  const seated = rig.querySelector(".cartridge-visual-rig");
  const width = handheld.offsetWidth;
  const height = handheld.offsetHeight;
  // Stay inside the window, whatever scale the console is drawn at.
  const box = handheld.getBoundingClientRect();
  const hop = Math.min(HOP, Math.max(24, (box.top - 10) * height / box.height - 0.02 * height));
  const reverse = part("shell-reverse", model, wide);
  const details = `<svg viewBox="0 0 ${width} ${height}">${reverseMarkup(model, width, height)}</svg>`;
  if (handheld.classList.contains("real")) {
    // Seen from behind, the outline is the other way round.
    const behind = { mirrored: true };
    reverse.classList.add("real");
    reverse.style.setProperty("--outline", caseStyle(model, behind)["--outline"]);
    reverse.innerHTML = `<div class="case">${caseMarkup(model, behind)}</div>${details}<div class="case-edges"><svg class="case-rim">${rimMarkup(model, behind)}</svg></div>`;
  } else reverse.innerHTML = details;
  const body = document.createElement("canvas");
  body.className = `shell-body ${model}`;
  body.setAttribute("aria-hidden", "true");
  const glint = part("shell-glint", model, wide);
  rig.dataset.turning = "true";
  rig.append(body, reverse);
  const drawBody = mould(body, outlineOf(handheld, model, width, height), { model, wide, width, height });

  // Front, back, front, back, front.
  const faces = [from, from, to, to, to];
  let face = -1;
  let landed = false;
  let frame = 0;
  // Only a clock: every frame is posed by draw().
  const animation = handheld.animate(null, { duration: SPIN_DURATION });
  const sounds = spinSounds(handheld);
  const place = (node, x, y, sx, sy) => { node.style.transform = `translate(${x}px, ${y}px) scale(${sx}, ${sy})`; };

  function draw() {
    const time = Math.min(SPIN_DURATION - 1, Number(animation.currentTime) || 0);
    const { angle, y, sx, sy, lift } = poseAt(time, hop);
    const radians = angle * Math.PI / 180;
    const [sin, cos] = [Math.sin(radians), Math.cos(radians)];
    const next = Math.min(4, Math.max(0, Math.floor((angle + 90) / 180)));
    if (next !== face) {
      face = next;
      const shown = faces[face];
      reverse.dataset.shell = shown;
      body.dataset.shell = shown;
      wear(shown);
    }
    const back = face % 2 === 1;
    const edgeOn = Math.abs(cos) < 0.05;
    handheld.style.opacity = back || edgeOn ? "0" : "";
    reverse.style.visibility = back && !edgeOn ? "visible" : "hidden";
    const lean = THICKNESS / 2 * sin * (back ? -1 : 1);
    for (const node of [handheld, reverse]) {
      // Never quite zero: Chromium drops parts of a console with no width.
      place(node, lean, y, Math.max(0.01, Math.abs(cos)) * sx, sy);
      // The body casts the shadow for all of it.
      node.style.setProperty("--shell-lift", 0);
    }
    if (seated) place(seated, -THICKNESS / 4 * sin, y, Math.max(0.12, Math.abs(cos)) * sx, sy);
    body.style.transform = `translateY(${y}px)`;
    drawBody({ sin, cos, sx, sy, lift });
    handheld.dispatchEvent(new window.CustomEvent("shellturn", { detail: angle % 360 }));
    if (!landed && time >= IMPACT) {
      landed = true;
      // Over the case, its paint and its print, under the screen and buttons.
      const surface = [...handheld.querySelectorAll(":scope > :is(.shell-paint, .shell-insides, .case-edges, .shell-print)")].at(-1);
      if (surface) surface.after(glint);
      else handheld.prepend(glint);
      const at = (offset) => `50% calc(50% + ${offset}px)`;
      rig.closest(".app-shell").animate(
        [0, 6, -3, 1, 0].map((offset) => ({ backgroundPosition: at(offset) })), { duration: 360, easing: "ease-out" },
      );
    }
  }

  function tick() {
    draw();
    frame = window.requestAnimationFrame(tick);
  }
  function finish() {
    window.cancelAnimationFrame(frame);
    for (const node of [handheld, seated]) node?.style.removeProperty("transform");
    handheld.style.removeProperty("opacity");
    handheld.style.removeProperty("--shell-lift");
    [reverse, body].forEach((node) => node.remove());
    delete rig.dataset.turning;
    wear(to);
    handheld.dispatchEvent(new window.CustomEvent("shellturn", { detail: 0 }));
    // The last of the shine is still crossing the case.
    window.setTimeout(() => glint.remove(), 260);
  }
  animation.finished.then(finish, () => {
    sounds.forEach((stop) => stop());
    finish();
  });
  draw();
  frame = window.requestAnimationFrame(tick);
  return animation;
}
