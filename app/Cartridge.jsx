import { memo } from "react";
import { CART_DEPTH } from "./lib/solidCartridge";
import "./showcase.css";

export const CartridgeGraphic = memo(function CartridgeGraphic({ artwork, cartridgeKind, className = "" }) {
  return (
    <svg
      className={`${className} ${cartridgeKind === "gbc" ? "gbc-cartridge" : "gb-cartridge"}`}
      viewBox="0 0 570 660"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <path className="cart-shadow" d="M18 9H559V582Q559 618 526 650H48Q18 620 18 584Z" />
      <path className="cart-shell" d="M8 3H551V580Q551 614 518 643H41Q8 614 8 580Z" />
      <path className="cart-shell-outline" d="M8 3H551V580Q551 614 518 643H41Q8 614 8 580Z" />
      <path className="cart-highlight" d="M19 16H29V570Q29 599 51 622H43Q19 601 19 574Z" />
      <rect className="cart-grip-bed" x="37" y="21" width="484" height="88" />
      <path
        className="cart-grip-lines"
        d="M50 29V91M84 29V91M118 29V91M152 29V91M186 29V91M220 29V91M254 29V91M288 29V91M322 29V91M356 29V91M390 29V91M424 29V91M458 29V91M492 29V91M38 105H520"
      />
      <rect className="cart-label-shadow" x="96" y="126" width="394" height="394" />
      <rect className="cart-label-border" x="83" y="113" width="394" height="394" />
      <rect className="cart-label-paper" x="90" y="120" width="380" height="380" />
      {artwork && (
        <image
          className="cart-artwork"
          href={artwork}
          x="90"
          y="120"
          width="380"
          height="380"
          preserveAspectRatio="xMidYMid meet"
        />
      )}
      <rect className="cart-label-outline" x="90" y="120" width="380" height="380" />
      <path className="cart-arrow" d="M246 556H314Q327 556 318 566L287 599Q280 606 273 599L242 566Q233 556 246 556Z" />
      <path className="cart-arrow-shade" d="M239 560Q240 556 246 556H314Q320 556 321 560" />
      <path className="cart-arrow-light" d="M242 566L273 599Q280 606 287 599L318 566" />
    </svg>
  );
});

// The same cartridge as a solid object, for scenes that turn it round. Children
// sit on its front face and `parts` inside the shell. showcase.css has its sides.
export function SolidCartridge({ artwork, cartridgeKind, children, parts, back = <CartridgeBack /> }) {
  return (
    <div style={{ "--cart-depth": CART_DEPTH }} className={`inspection-tilt ${cartridgeKind === "gbc" ? "gbc" : "gb"}-cartridge`}>
      <div className="inspection-front">
        <CartridgeGraphic artwork={artwork} cartridgeKind={cartridgeKind} />
        {children}
      </div>
      {back}
      <CartridgeSides />
      {parts}
    </div>
  );
}

// The back's outline, inked round the cut corners that its border loses to the clip.
function BackOutline() {
  return (
    <svg className="back-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M0 0H100V90.5L98.5 95.5L94 100H6L1.5 95.5L0 90.5Z" />
    </svg>
  );
}

// Laid out like a real one: a panel between two grooves, a plain strip over the
// contacts, a small dimple, and the screw below it in its own hole.
export function CartridgeBack() {
  return (
    <div className="inspection-back">
      <i className="back-groove left" />
      <i className="back-groove right" />
      <i className="back-strip" />
      <b>MADE IN JAPAN</b>
      <span>PAT. PEND.</span>
      <i className="back-dimple" />
      <em className="back-screw"><SecurityScrew /></em>
      <BackOutline />
    </div>
  );
}

// The back of a cartridge in the save ring: the same shell and screw, with the moment
// it holds on a screen set into it. The blank one has a back shell in its own colour,
// which wipes away as it is saved.
export function SaveBack({ tag, note, model, stamp, children }) {
  return (
    <div className="inspection-back save-back" data-model={model ?? "new"}>
      {stamp && <i key={stamp} className="blank-shell" />}
      <div className="save-screen">
        {children}
        {stamp && <i key={stamp} className="save-flash" />}
      </div>
      <strong key={stamp ?? "new"} data-stamped={stamp ? "" : undefined}>{tag}</strong>
      <em className="back-screw"><SecurityScrew /></em>
      <i className="back-strip" />
      <small>{note}</small>
      <i className="ring-haze" />
      <BackOutline />
    </div>
  );
}

export function CartridgeSides() {
  return ["cart-edge left", "cart-edge right", "cart-chamfer left", "cart-chamfer right", "cart-chamfer heel left", "cart-chamfer heel right", "cart-end top", "cart-end bottom"]
    .map((side) => <div key={side} className={side} />);
}

// The 3.8 mm security screw: its hole in the shell, and a head with six rounded lobes.
export function SecurityScrew() {
  return (
    <svg className="security-screw" viewBox="-30 -30 60 60" aria-hidden="true" focusable="false">
      <circle className="screw-well" r="28" />
      <circle className="screw-hole" r="11" />
      <circle className="screw-head" r="20" />
      {Array.from({ length: 6 }, (_, i) => <circle key={i} className="screw-lobe" cx="0" cy="-11" r="4.6" transform={`rotate(${i * 60})`} />)}
      <path className="screw-glint" d="M-15 -9A17 17 0 0 1 -5 -16.5" />
    </svg>
  );
}
