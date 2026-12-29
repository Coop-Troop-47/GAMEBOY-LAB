// What a scroll or pinch asks of the console's size, in points of the size slider.

// A trackpad is followed by the distance the fingers travel. A wheel is counted in
// notches, because what a notch reports in pixels ranges from 4 to over 100.
const POINTS_PER_PIXEL = 0.1;
const POINTS_PER_NOTCH = 5;
const MOST_NOTCHES = 3;

// How far the console gives when pushed past the smallest or largest size, and how
// much scrolling past the end it takes to get most of the way there.
const GIVE = 2;
const PUSH = 6;
const MOST_PUSH = PUSH * 3;

function notches(event) {
  // Firefox counts a wheel in lines, three to a notch.
  if (event.deltaMode) return -event.deltaY / (event.deltaMode === 1 ? 3 : 1);
  // Elsewhere a notch is 120 of the old wheel units. A trackpad's are its pixels,
  // or three times them on a Mac.
  const units = event.wheelDeltaY ?? 0;
  const tracked = [1, 3].some((times) => Math.abs(Math.abs(units) - times * Math.abs(event.deltaY)) <= 1);
  const wheel = units && units % 120 === 0 && !tracked;
  return wheel ? units / 120 : 0;
}

// Where a wheel event takes the size from `aim`.
export function scrolled(aim, event, limits) {
  // Sideways scrolling isn't a change of size.
  if (!event.deltaY) return aim;
  const count = notches(event);
  if (count) {
    return pushed(aim, Math.sign(count) * Math.min(MOST_NOTCHES, Math.max(1, Math.abs(count))) * POINTS_PER_NOTCH, limits);
  }
  // A trackpad pinch arrives as a wheel with Control held, a hundredth of the
  // fingers' stretch at a time.
  if (event.ctrlKey) return stretched(aim, Math.exp(-event.deltaY / 100), limits);
  return pushed(aim, -event.deltaY * POINTS_PER_PIXEL, limits);
}

export function stretched(aim, factor, limits) {
  return pushed(aim, aim * (factor - 1), limits);
}

function pushed(aim, by, [min, max]) {
  // Turning back from an end starts from the end, with nothing to unwind first.
  const from = by < 0 ? Math.min(aim, max) : Math.max(aim, min);
  return Math.max(min - MOST_PUSH, Math.min(max + MOST_PUSH, from + by));
}

// The size on show: true to the aim between the ends, and only giving a little past them.
export function yielding(aim, [min, max]) {
  const end = Math.max(min, Math.min(max, aim));
  const past = aim - end;
  return end + Math.sign(past) * GIVE * (1 - Math.exp(-Math.abs(past) / PUSH));
}
