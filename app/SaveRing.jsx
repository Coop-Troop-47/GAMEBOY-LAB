import { useEffect, useLayoutEffect, useRef } from "react";
import "./showcase.css";
import { formatSavedAt } from "./lib/format";
import { screenPictures } from "./lib/savePictures";
import { createSaveRing } from "./lib/saveRing";

export function SaveRing({ open, ejecting, ring, rigRef, moment, screen, artwork, cartridgeKind, plastic, onAct, onTurn, onDismiss, onReopen }) {
  const { controlsRef, carts, out, showFront, dropCart, putAway, step } = ring;
  const stageRef = useRef(null);
  // The console forgets its cartridge and its moment while this one is still in the air.
  const worn = useRef({});
  if (open) worn.current = { artwork, cartridgeKind, plastic, picture: moment?.preview };
  // Every picture is shown as the console's screen would show it.
  const picturesRef = useRef(null);
  const { picture } = worn.current;
  const act = useRef({});
  useLayoutEffect(() => {
    act.current = { onAct, onTurn, onDismiss, onReopen, showFront, dropCart, putAway };
  });

  useLayoutEffect(() => {
    if (!out) return;
    const stage = stageRef.current;
    const controls = createSaveRing({
      look: { artwork: worn.current.artwork, kind: worn.current.cartridgeKind, plastic: worn.current.plastic },
      stage, rig: rigRef.current,
      onFront: (id, moved) => {
        act.current.showFront(id);
        // Moving the ring around the player is different from turning it by hand.
        if (!moved) act.current.onTurn();
      },
      onAct: () => act.current.onAct(),
      onDismiss: () => act.current.onDismiss(),
      onReopen: () => act.current.onReopen(),
      onGone: (id) => act.current.dropCart(id),
      onDone: () => act.current.putAway(),
    });
    controlsRef.current = controls;
    picturesRef.current = screenPictures(screen.current, controls.glass());
    stage.focus({ preventScroll: true });
    return () => {
      controlsRef.current = null;
      controls.dispose();
    };
  }, [out, controlsRef, rigRef, screen]);

  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!out || !controls) return undefined;
    for (const node of stageRef.current.querySelectorAll(".ring-cart")) {
      controls.nodes.set(Number(node.dataset.id), node);
    }
    const pictures = picturesRef.current;
    const write = () => {
      for (const { id, slot, save } of carts) controls.write(id, save
        ? { tag: String(slot + 1).padStart(2, "0"), note: formatSavedAt(save.savedAt), model: save.model, stamp: save.savedAt, picture: pictures.of(save.preview) }
        : { tag: "NEW", note: "THIS MOMENT", picture: pictures.of(picture) });
    };
    write();
    let stale = false;
    const again = () => { if (!stale) write(); };
    if (moment) pictures.now(moment.preview)?.then(again);
    pictures.load(carts.flatMap(({ save }) => save ?? []))?.then(again);
    return () => { stale = true; };
  }, [out, carts, moment, picture, controlsRef]);
  useLayoutEffect(() => {
    if (out) controlsRef.current?.sync(carts);
  }, [out, carts, controlsRef]);

  useLayoutEffect(() => {
    if (!out) return;
    if (open) controlsRef.current?.reopen();
    else controlsRef.current?.close({ eject: ejecting });
  }, [open, out, ejecting, controlsRef]);

  useEffect(() => {
    if (!open) return;
    const turn = (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key) || event.target.matches?.("input, select, textarea")) return;
      event.preventDefault();
      step(event.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", turn);
    return () => window.removeEventListener("keydown", turn);
  }, [open, step]);

  if (!out) return null;
  return (
    <div
      ref={stageRef}
      className="save-ring"
      tabIndex={-1}
      role="group"
      aria-roledescription="carousel"
      aria-label="Save states. Use the left and right arrow keys to turn the ring."
      data-open={open}
      data-ejecting={ejecting || undefined}
    >
      <div className="ring-world">
        {carts.map(({ id, slot, save }) => (
          <div key={id} className="ring-cart" data-id={id} data-slot={slot ?? "new"}>
            {(save ? save.preview : picture)
              && <img src={save ? save.preview : picture} alt={save ? `Slot ${slot + 1} preview` : "This moment"} draggable="false" />}
          </div>
        ))}
      </div>
    </div>
  );
}
