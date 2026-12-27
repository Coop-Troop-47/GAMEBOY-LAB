// The near face of a solid cartridge is closer than the page, so perspective makes
// it a little larger. This is the size that lines its face up with a flat one.
export const PERSPECTIVE = 1200;

export function faceSize(size, mount) {
  const depth = parseFloat(window.getComputedStyle(mount).getPropertyValue("--cart-depth"));
  return size / (1 + (size * mount.offsetWidth * depth) / 2 / PERSPECTIVE);
}
