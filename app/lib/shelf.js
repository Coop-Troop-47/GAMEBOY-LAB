import { createMover, SPRINGS } from "./mover";

const REACH = 1.6;
const PUSH = 18;
const APPEAR = { rate: 26, damping: 1 };
const HIDDEN = { y: 56, scale: 0.84, show: 0 };

// How far each of the closest neighbours moves out of a cartridge's way.
function shoves(surface, card) {
  const moves = new Map();
  const width = card.offsetWidth;
  const height = card.offsetHeight;
  for (const item of surface.children) {
    if (item === card) continue;
    const dx = item.offsetLeft - card.offsetLeft;
    const dy = item.offsetTop - card.offsetTop;
    const distance = Math.hypot(dx / width, dy / height);
    if (!distance || distance >= REACH) continue;
    const push = PUSH * (REACH - distance);
    const length = Math.hypot(dx, dy);
    moves.set(item, { x: (dx / length) * push, y: (dy / length) * push, turn: Math.sign(dx) * push * 0.28, distance });
  }
  return moves;
}

const shelves = new WeakMap();

// Owns every cartridge on the table. The button stays still, so the pointer never
// slips off it, and everything inside it moves as one body. Arriving, rising to the
// pointer and making room can all overlap, because each only changes where a
// cartridge is heading.
export function createShelf(surface, tray) {
  const root = surface.closest(".library-results");
  const seats = new Map();
  // Arriving, but still under the edge of a tray that is being pulled out.
  const covered = new Set();
  let raised = null;
  let parted = new Map();
  let isOut = false;
  let scrolled = root.scrollTop;

  function draw(card, body, { x, y, turn, scale, show }) {
    body.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${turn.toFixed(3)}deg) scale(${scale.toFixed(4)})`;
    body.style.opacity = show >= 1 ? "" : Math.max(0, show).toFixed(3);
    // On its way back down it still passes over its neighbours.
    card.style.zIndex = card === raised ? 3 : scale > 1.008 && show >= 1 ? 2 : "";
  }

  const spotOf = (card) => ({ x: card.offsetLeft, y: card.offsetTop });

  // Whether a cartridge is out of view when it is `y` away from its spot.
  function isPast({ card, spot }, y) {
    const top = spot.y + y - scrolled;
    return top >= root.clientHeight || top <= -card.offsetHeight;
  }

  function seat(card) {
    seats.get(card)?.mover.stop();
    const body = card.querySelector(".cart-body");
    const tilt = parseFloat(card.style.getPropertyValue("--cart-tilt")) || 0;
    const start = { x: 0, turn: tilt * 4.5, ...HIDDEN };
    const mover = createMover(start, (values) => {
      draw(card, body, values);
      if (item.leaving && isPast(item, values.y)) {
        // Its new spot is further along. It arrives there when that is scrolled to.
        delete card.dataset.revealed;
        watch(card, seat(card));
      }
    });
    const item = { card, tilt, mover, arrivesAt: Infinity, leaving: false, spot: seats.get(card)?.spot };
    seats.set(card, item);
    mover.place(start);
    return item;
  }

  function aim(item, spring, wait = 0) {
    if (item.arrivesAt === Infinity || item.leaving) return;
    const shove = parted.get(item.card);
    // One that hasn't appeared yet keeps its turn, unless the pointer is on it.
    const early = item.card === raised ? 0 : item.arrivesAt - window.performance.now();
    const target = item.card === raised
      ? { x: 0, y: -8, turn: 0, scale: 1.05 }
      : { x: shove?.x ?? 0, y: shove?.y ?? 0, turn: item.tilt + (shove?.turn ?? 0), scale: 1 };
    const delay = Math.max(wait, early);
    // Turned aside while it is still arriving or crossing the table, it has further
    // to go and takes longer.
    const { x, y, show } = item.mover.values;
    let course = spring;
    if (early > 0) course = SPRINGS.rise;
    else if (Math.hypot(target.x - x, target.y - y) > 80) course = SPRINGS.glide;
    else if (show < 0.9 && spring !== SPRINGS.rise) course = SPRINGS.divert;
    item.mover.to(target, course, { delay });
    item.mover.to({ show: 1 }, APPEAR, { delay: Math.max(0, early) });
  }

  // Everything that has to move, and nothing else.
  function part(moves, spring) {
    const before = parted;
    parted = moves;
    for (const card of before.keys()) {
      if (moves.has(card)) continue;
      card.removeAttribute("data-shoved");
      const item = seats.get(card);
      if (item && card !== raised) aim(item, spring);
    }
    for (const [card, { distance }] of moves) {
      card.setAttribute("data-shoved", "");
      const item = seats.get(card);
      if (item) aim(item, spring, distance * 28);
    }
  }

  function arrive(item, wait) {
    covered.delete(item);
    item.arrivesAt = window.performance.now() + wait;
    item.card.dataset.revealed = "rise";
    aim(item, SPRINGS.rise);
  }

  const observer = new window.IntersectionObserver((entries) => {
    const visible = entries.filter(({ isIntersecting, target }) => isIntersecting && seats.get(target)?.arrivesAt === Infinity);
    if (!visible.length) return;
    const wait = tray.wait();
    const origin = Math.min(...visible.map(({ boundingClientRect: r }) => r.left + r.top));
    const speed = Math.max(2.2, (root.clientWidth + root.clientHeight + 160) / 520);
    for (const { target, boundingClientRect: r } of visible) {
      observer.unobserve(target);
      const item = seats.get(target);
      if (tray.isPulled()) covered.add(item);
      else arrive(item, wait + (r.left + r.top - origin) / speed * 0.55);
    }
    if (covered.size) uncover();
  }, { root });

  // Pulled out by hand, each column arrives as it clears the edge of the page.
  function uncover() {
    const settled = !tray.isPulled() && !tray.isMoving();
    for (const item of covered) {
      const { left, width, top } = item.card.getBoundingClientRect();
      if (settled || left + width / 2 > 0) arrive(item, Math.max(0, top - root.getBoundingClientRect().top) * 0.16);
    }
  }

  function watch(card, item = seats.get(card) ?? seat(card)) {
    if (isOut && item.arrivesAt === Infinity) observer.observe(card);
  }

  // Where each spot on the table is, for the next time they are dealt out again.
  function survey() {
    for (const item of seats.values()) item.spot = spotOf(item.card);
    scrolled = root.scrollTop;
  }

  // No further than out of view, however far along its new spot is.
  function leave(item) {
    const below = item.spot.y > scrolled;
    const height = item.card.offsetHeight;
    item.mover.to({ x: 0, y: scrolled - item.spot.y + (below ? root.clientHeight + height / 2 : -height * 1.5) }, SPRINGS.glide);
  }

  // Cartridges that stay on the table cross it from their old spots to their new ones.
  function deal() {
    const before = new Map([...seats.values()].map((item) => [item, item.spot]));
    const from = scrolled;
    survey();
    const moves = raised ? shoves(surface, raised) : new Map();
    for (const [item, old] of before) {
      if (item.mover.values.show <= 0) continue;
      const { y } = item.mover.values;
      // One that was out of view comes in from just past the edge.
      const top = Math.min(root.clientHeight, Math.max(-item.card.offsetHeight, old.y + y - from));
      const by = { x: old.x - item.spot.x, y: top - (item.spot.y + y - scrolled) };
      if (!by.x && !by.y) continue;
      item.leaving = isPast(item, 0);
      // Draws it, which also puts it away if it is out of view at both ends.
      item.mover.shift(by);
      if (seats.get(item.card) !== item) continue;
      if (item.leaving) leave(item);
      else aim(item, SPRINGS.glide);
    }
    part(moves, SPRINGS.glide);
  }

  // Searching and sorting change the cartridges on the table without replacing them all.
  const changes = new window.MutationObserver((records) => {
    for (const { removedNodes } of records) {
      for (const card of removedNodes) {
        // Only moved along the row.
        if (surface.contains(card)) continue;
        observer.unobserve(card);
        covered.delete(seats.get(card));
        seats.get(card)?.mover.stop();
        seats.delete(card);
        parted.delete(card);
        if (card === raised) shelf.raise(null);
      }
    }
    for (const card of surface.children) if (!seats.has(card)) watch(card);
    deal();
  });
  const layout = new window.ResizeObserver(survey);
  const onScroll = () => {
    if (root.scrollTop === scrolled) return;
    scrolled = root.scrollTop;
    for (const item of seats.values()) {
      if (!item.leaving) continue;
      item.leaving = isPast(item, 0);
      if (item.leaving) leave(item);
      else aim(item, SPRINGS.glide);
    }
  };

  const shelf = {
    raise(card) {
      if (card === raised) return;
      const before = seats.get(raised);
      raised?.removeAttribute("data-raised");
      raised = card;
      card?.setAttribute("data-raised", "");
      // Every position is read here, before the first style changes.
      const moves = card ? shoves(surface, card) : new Map();
      if (before && !moves.has(before.card)) aim(before, SPRINGS.lift);
      part(moves, SPRINGS.shove);
      if (seats.has(card)) aim(seats.get(card), SPRINGS.lift);
    },
    // Make room for a cartridge that is flying in. Returns a function that closes up.
    makeRoom(card) {
      part(shoves(surface, card), SPRINGS.room);
      return () => part(new Map(), SPRINGS.room);
    },
    // The tray is coming out, or has gone.
    show(out) {
      isOut = out;
      for (const card of surface.children) {
        if (out) watch(card);
        else observer.unobserve(card);
      }
    },
    // Out of sight, ready to arrive again.
    putAway() {
      shelf.raise(null);
      covered.clear();
      for (const { card } of seats.values()) {
        delete card.dataset.revealed;
        seat(card);
      }
    },
    dispose() {
      observer.disconnect();
      changes.disconnect();
      layout.disconnect();
      root.removeEventListener("scroll", onScroll);
      stopListening();
      for (const { mover } of seats.values()) mover.stop();
      shelves.delete(surface);
    },
  };
  const stopListening = tray.onMove(() => covered.size && uncover());
  for (const card of surface.children) seat(card);
  survey();
  changes.observe(surface, { childList: true });
  layout.observe(surface);
  root.addEventListener("scroll", onScroll, { passive: true });
  shelves.set(surface, shelf);
  return shelf;
}

// A cartridge flying in has its neighbours glide aside. Returns a function that
// closes them up again.
export function glideAside(surface, card) {
  return shelves.get(surface)?.makeRoom(card) ?? (() => {});
}
