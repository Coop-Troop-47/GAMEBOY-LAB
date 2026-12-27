/* global Buffer */

import { execFileSync } from "node:child_process";

// Import a historical core in isolation without checking out a different tree.
export async function importCore(reference = null) {
  if (!reference) {
    return import("../app/lib/gameboy.js");
  }
  const source = execFileSync("git", ["show", "--end-of-options", `${reference}:app/lib/gameboy.js`], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
}
