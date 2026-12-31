// The near face of a solid cartridge is closer than the page, so perspective makes
// it a little larger. This is the size that lines its face up with a flat one.
export const PERSPECTIVE = 1200;
// The shell occupies 564 of the SVG's 570 units. Use its visible width
// for the 57 x 7.8 mm cross-section in the dock, press and save ring.
export const CART_DEPTH = 564 / 570 * 7.8 / 57;

export function faceSize(size, mount) {
  return size / (1 + (size * mount.offsetWidth * CART_DEPTH) / 2 / PERSPECTIVE);
}
