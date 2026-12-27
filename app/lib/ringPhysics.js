// The save ring as a wheel on a notched bearing. Everything here is plain numbers,
// so the tests can turn it without a page. Positions count cartridges, not degrees:
// `turn` is the position that faces the viewer.

export const STEP = 1 / 240;
const DRAG = 1.5;
const NOTCH = 95;
const CAUGHT_DRAG = 9;
const DRIVE = { pull: 12, damping: 0.86 };
export const TOP_SPEED = 16;

// The shortest way round from the front, from -count/2 to count/2.
export const wrap = (distance, count) => distance - count * Math.round(distance / count);

export function advanceSpring(spring, target, { pull, damping }, dt = STEP) {
  spring.speed += (pull * pull * (target - spring.at) - 2 * damping * pull * spring.speed) * dt;
  spring.at += spring.speed * dt;
}

// Pushed by hand, the wheel coasts from notch to notch until one catches it, then
// rocks to rest. With a target, a motor takes it there from whatever speed it has.
export function advanceWheel(wheel, dt = STEP) {
  if (wheel.target !== null) {
    const spring = { at: wheel.turn, speed: wheel.speed };
    advanceSpring(spring, wheel.target, DRIVE, dt);
    wheel.turn = spring.at;
    wheel.speed = spring.speed;
    return;
  }
  const past = 2 * Math.PI * wheel.turn;
  const energy = wheel.speed ** 2 / 2 + NOTCH * (1 - Math.cos(past)) / (4 * Math.PI ** 2);
  const caught = energy < NOTCH / (2 * Math.PI ** 2);
  wheel.speed += (-NOTCH * Math.sin(past) / (2 * Math.PI) - (caught ? CAUGHT_DRAG : DRAG) * wheel.speed) * dt;
  wheel.turn += wheel.speed * dt;
}

export function wheelAtRest(wheel) {
  const rest = wheel.target ?? Math.round(wheel.turn);
  return Math.abs(wheel.turn - rest) < 0.001 && Math.abs(wheel.speed) < 0.01;
}

// Where a wheel let go now would stop.
export function landing({ turn, speed }) {
  const wheel = { turn, speed, target: null };
  for (let i = 0; i < 4 / STEP && !wheelAtRest(wheel); i += 1) advanceWheel(wheel);
  return Math.round(wheel.turn);
}

// In cartridge widths. A fuller ring is a bigger one, so neighbours keep clear.
export const ringRadius = (count) => Math.max(1.3, 1.08 / Math.sin(2 * Math.PI / Math.max(4, count)));

// What the ring holds, newest save first, after the moment being played. Cartridges
// keep their id for as long as they are the same object. A new save is the front
// cartridge that was just stamped, so it takes that id and a blank one follows.
export function arrangeRing(before, slots, newId) {
  const kept = before.filter((cart) => !cart.gone);
  const saved = slots
    .map((save, slot) => ({ slot, save }))
    .filter(({ save }) => save)
    .sort((a, b) => b.save.savedAt - a.save.savedAt || b.slot - a.slot);
  const added = saved.filter(({ slot }) => !kept.some((cart) => cart.slot === slot));
  let now = kept.find((cart) => cart.slot === null);
  const stamped = now && added.length === 1 ? now.id : null;
  if (!now || stamped !== null) now = { id: newId(), slot: null };
  const carts = saved.map(({ slot, save }) => {
    const id = kept.find((cart) => cart.slot === slot)?.id ?? (stamped ?? newId());
    return { id, slot, save };
  });
  const gone = before
    .filter((cart) => cart.gone || (cart.slot !== null && !slots[cart.slot]))
    .map((cart) => ({ ...cart, gone: true }));
  return [{ id: now.id, slot: null, save: null }, ...carts, ...gone];
}

// Swaps the cartridges on the wheel without moving any of them: each keeps its
// place in space and gets a new one to go to. Returns the wheel's new position.
export function reseat({ carts, turn, count, order, front }) {
  const away = new Map(order.map((id) => {
    const cart = carts.get(id);
    return [id, cart ? wrap(cart.at - turn, count) : null];
  }));
  const next = order.length;
  const place = order.indexOf(front);
  const start = place - (away.get(front) ?? 0);
  const seats = new Map(order.map((id, i) => {
    const was = away.get(id);
    if (was === null) return [id, { at: i, seat: i }];
    // Of the equal places a lap apart, the nearest.
    const ahead = i - place;
    const laps = Math.round((was / count * next - ahead) / next);
    return [id, { at: start + was, seat: i + laps * next }];
  }));
  return { turn: start, target: place, seats };
}
