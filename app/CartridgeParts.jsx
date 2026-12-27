import { useMemo } from "react";
import { CartridgeBack, CartridgeSides, SecurityScrew } from "./Cartridge";
import { cartridgeBoard } from "./lib/cartridgeBoard";

// What goes into the front shell before the back closes it. The back is a copy of
// the finished cartridge's, with its half of the sides, and swaps for the real one
// when it lands. Everything here is seen from behind.
export function CartridgeParts({ mapper, hasBattery }) {
  const board = useMemo(() => cartridgeBoard({ mapper, hasBattery }), [mapper, hasBattery]);
  return (
    <>
      <svg className="cart-inside" viewBox="0 0 570 660" focusable="false">
        <g transform="translate(570 0) scale(-1 1)">
          <path className="inside-floor" d="M8 3H551V580Q551 614 518 643H41Q8 614 8 580Z" />
          <path className="inside-well" d="M30 26H529V574Q529 602 508 621H51Q30 602 30 574Z" />
        </g>
        <path className="inside-ribs" d="M70 40V96M510 40V96M130 60H450M52 200H86M494 200H528M52 420H86M494 420H528" />
        <circle className="inside-post" cx="290.5" cy="472" r="30" />
        <circle className="inside-hole" cx="290.5" cy="472" r="12" />
      </svg>
      <svg className="cart-board part-board" viewBox="0 0 570 660" focusable="false" dangerouslySetInnerHTML={{ __html: board }} />
      <div className="cart-lid"><CartridgeBack /><CartridgeSides /></div>
      <div className="loose-screw"><SecurityScrew /></div>
    </>
  );
}
