import { memo, useMemo } from "react";
import { flatCartridge } from "./lib/cartArt";
import { plainPlastic, toneOf } from "./lib/cartPlastic";
import "./cart.css";

// A cartridge lying flat, in the library and on the tray. The solid ones are drawn by
// lib/render/carts.js, from the same art.
export const CartridgeGraphic = memo(function CartridgeGraphic({ artwork, cartridgeKind, plastic = plainPlastic(cartridgeKind), className = "" }) {
  const art = useMemo(() => ({ __html: flatCartridge({ plastic, artwork }) }), [plastic, artwork]);
  return (
    <svg
      className={`${className} ${cartridgeKind === "gbc" ? "gbc-cartridge" : "gb-cartridge"}`}
      data-plastic={toneOf(plastic)}
      viewBox="0 0 570 660"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={art}
    />
  );
});
