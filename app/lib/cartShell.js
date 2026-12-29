// The shape of a cartridge in the 570 x 660 units it is drawn in, measured from
// straight-on photographs of real ones: a 564 x 640 shell for 57 x 65 mm. The front,
// the back and the side walls are all cut from it, so they meet all the way round.
import { seeThrough } from "./cartPlastic";

// A Game Boy cartridge has a step cut from one top corner. A Color-only one has none,
// and a top that rises to its middle.
const NOTCHED = {
  front: "M11 3H516V33H559Q567 33 567 41V635Q567 643 559 643H11Q3 643 3 635V11Q3 3 11 3Z",
  back: "M11 33H54V3H559Q567 3 567 11V635Q567 643 559 643H11Q3 643 3 635V41Q3 33 11 33Z",
};
const DOMED = {
  front: "M3 34Q3 10 30 8Q285 -2 540 8Q567 10 567 34V631Q567 643 555 643H15Q3 643 3 631Z",
};
DOMED.back = DOMED.front;

export const shellPath = (plastic, side = "front") => (seeThrough(plastic) ? DOMED : NOTCHED)[side];

// The grooves above the label wrap round from the front to the sides.
export const RIDGES = [58, 74, 91, 110, 130];
