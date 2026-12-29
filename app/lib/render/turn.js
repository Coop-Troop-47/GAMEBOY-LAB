import { solidOn } from "./console";
import { DISTANCE, flattened, landingOf, poseOf } from "./camera";

// A console lifted off the desk to turn: the colour change and the volume dial both
// pose it, against one clock that the motion lock waits on.
export function turnSolid(view, rig, level) {
  const { handheld, side } = view;
  const { offsetWidth: width, offsetHeight: height } = handheld;
  const box = handheld.getBoundingClientRect();
  const scale = box.width / width;
  const shadow = handheld.querySelector(".solid-shadow");
  const { at, lathe } = view.part("volume");
  const hand = at[0] > width / 2 ? 1 : -1;
  const [[radius, back], [, front]] = [lathe.profile[0], lathe.profile.at(-1)];
  rig.dataset.turning = "true";
  view.turn(true);
  const { foot } = view.place();
  const room = { width, height, side, foot };

  // As wide as the case looks from here. Its far side is smaller.
  function castShadow({ angle, pitch = 0, y = 0, lift = 1 }) {
    const [cos, sin] = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)];
    // The shadow lies on the desk, so it goes as the case leaves it.
    const grounded = Math.max(0, 1 + Math.min(0, y) / 40);
    const reach = side / 2 + (1 - cos ** 2) * width / 2;
    const { near, flat } = flattened(Math.max(0, cos) ** 2 * grounded, reach);
    const edges = [-1, 1].flatMap((right) => [0, -side].map((z) => {
      const x = right * width / 2, w = flat + near * (z + side / 2);
      return (x * cos + (z + side / 2) * sin) / (w - ((z + side / 2) * cos - x * sin - reach * w) / DISTANCE);
    }));
    const [left, right] = [Math.min(...edges), Math.max(...edges)];
    shadow.style.opacity = grounded;
    shadow.style.transform = `translate(${width / 2 + left + 10 * lift}px,${16 * lift}px) scale(${(right - left) / width}, ${Math.cos(pitch * Math.PI / 180)})`;
  }
  function pose(next) {
    castShadow(next);
    // The light on living paint stays put while the case turns under it.
    handheld.dispatchEvent(new window.CustomEvent("shellturn", { detail: next.angle % 360 }));
    view.pose(next);
  }
  function remove() {
    delete rig.dataset.turning;
    shadow.removeAttribute("style");
    handheld.dispatchEvent(new window.CustomEvent("shellturn", { detail: 0 }));
    if (solidOn(handheld) === view) view.turn(false);
  }
  const setDial = (amount) => view.spin("volume", hand * amount * 2.35);
  setDial(level);

  return {
    handheld, width, height, box, pose, remove, setDial, volume: { hand }, glint: view.glint,
    // Where the hand meets the rim of the wheel, on the page.
    contact(next) {
      const [x, y] = landingOf(poseOf(next, room), [at[0] + hand * radius, at[1], (at[2] ?? 0) + (back + front) / 2]);
      return { x: box.left + x * scale, y: box.top + y * scale };
    },
    play({ duration, draw, finish, sounds, cancelOnResize = false }) {
      const clock = handheld.animate(null, { duration });
      let frame;
      function tick() {
        draw(Math.min(duration, Number(clock.currentTime) || 0));
        frame = window.requestAnimationFrame(tick);
      }
      const cancel = () => clock.cancel();
      function release() {
        window.cancelAnimationFrame(frame);
        if (cancelOnResize) window.removeEventListener("resize", cancel);
        remove();
        finish();
      }
      if (cancelOnResize) window.addEventListener("resize", cancel);
      clock.finished.then(release, () => {
        sounds.forEach((stop) => stop());
        release();
      });
      tick();
      return clock;
    },
  };
}
