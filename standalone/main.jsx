import React from "react";
import { createRoot } from "react-dom/client";
import "../app/globals.css";
import Emulator from "../app/Emulator.jsx";
import { readySpare } from "../app/lib/render/stage";

// The graphics card gets the console's programs ready while the rest starts.
readySpare();
// The page carries its fonts, which take a moment to unpack. A console's lettering is
// painted in them once, so they come first.
Promise.allSettled([...document.fonts].map((face) => face.load())).then(() => {
  createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <Emulator />
    </React.StrictMode>,
  );
});
