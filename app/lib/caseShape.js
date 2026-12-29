// The outlines of the real consoles, traced from straight-on photographs, in shell
// units. A border radius can't draw them: the GBC has small corners and then one
// shallow curve along the bottom, and a seam nicks both sides of the DMG.
// `foot` makes a case that much taller, for the lip that shows below it. `folded` cuts
// the DMG along the crease through its speaker, where speakerCorner.js takes over.
const CASES = {
  dmg: ({ foot = 0, mirrored = false, seam = true, folded = false }) => {
    const corners = [[110, 92], [8, 8]];
    const [[rx, ry], [lx, ly]] = mirrored ? corners.reverse() : corners;
    const base = 652 + foot;
    const nick = seam ? ["V26A2 2 0 0 1 395 28V32A2 2 0 0 1 397 34", "V34A2 2 0 0 1 2 32V28A2 2 0 0 1 0 26"] : ["", ""];
    const corner = folded ? "V562L224 652" : `V${base - ry}A${rx} ${ry} 0 0 1 ${397 - rx} ${base}`;
    return `M8 0H389A8 8 0 0 1 397 8${nick[0]}${corner}`
      + `H${lx}A${lx} ${ly} 0 0 1 0 ${base - ly}${nick[1]}V8A8 8 0 0 1 8 0Z`;
  },
  cgb: ({ foot = 0 }) => `M14 0H344A14 14 0 0 1 358 14V${561.5 + foot}A34 34 0 0 1 332 ${594.5 + foot}`
    + `A677 677 0 0 1 26 ${594.5 + foot}A34 34 0 0 1 0 ${561.5 + foot}V14A14 14 0 0 1 14 0Z`,
};
// The GBC's lens has the same kind of bottom edge. A border radius does for the DMG's.
const CGB_LENS = "M9 0H309A9 9 0 0 1 318 9V261.2A10.5 10.5 0 0 1 308.95 271.6A1090 1090 0 0 1 9.05 271.6A10.5 10.5 0 0 1 0 261.2V9A9 9 0 0 1 9 0Z";

export const casePath = (model, options = {}) => CASES[model](options);

// Everything printed on or set into a case is cut to its outline.
export const clipTo = (path) => `path("${path}")`;
export const caseStyle = (model, options) => ({ "--outline": clipTo(casePath(model, options)) });

// Light along the top left edges and shade along the bottom right ones. Each is the
// outline with a copy of itself, moved over, cut out. hardware.css sets how far.
const rim = (path) => `<path class="rim-shade" fill-rule="evenodd" d="M-60 -60H760V760H-60Z${path}"/>`
  + `<path class="rim-shine" fill-rule="evenodd" d="M-60 -60H760V760H-60Z${path}"/>`;

export function caseMarkup(model, options) {
  const path = casePath(model, options);
  return `<svg class="case-under"><g class="desk-depth"><path class="case-shadow" d="${path}"/>`
    + `<path class="case-line" d="${casePath(model, { ...options, foot: 7 })}"/><path class="case-lip" d="${casePath(model, { ...options, foot: 6 })}"/></g>`
    + `<path class="case-line" d="${path}"/></svg><div class="case-face"></div>`;
}
export function rimMarkup(model, options) {
  const path = casePath(model, { ...options, seam: false });
  return rim(path) + `<path class="rim-bead" fill="none" d="${path}"/>`;
}
export const lensStyle = { "--outline": clipTo(CGB_LENS) };
export const lensMarkup = `<svg class="case-under"><path class="lens-lip" d="${CGB_LENS}"/></svg><div class="case-face"></div>`
  + `<svg class="case-rim">${rim(CGB_LENS)}<path class="rim-line" d="${CGB_LENS}"/></svg>`;

// The same black tri-wing fastener sits in the rear well and flies out during teardown.
export const screwHead = `<circle cx="9" cy="9" r="7.5" fill="#191920" stroke="#0e0e15" stroke-width="1.5"/>
  <path d="M9 9V4.2M9 9L4.9 11.4M9 9L13.1 11.4" stroke="#747382" stroke-width="1.8"/>`;
