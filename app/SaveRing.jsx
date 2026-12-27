import { Fragment, useEffect, useLayoutEffect, useRef } from "react";
import { SaveBack, SolidCartridge } from "./Cartridge";
import { formatSavedAt } from "./lib/format";
import { createSaveRing } from "./lib/saveRing";

export function SaveRing({ open, ejecting, ring, rigRef, moment, artwork, cartridgeKind, onAct, onTurn, onDismiss, onReopen }) {
  const { controlsRef, loadedRef, carts, out, showFront, dropCart, putAway, step } = ring;
  const stageRef = useRef(null);
  // The console forgets its cartridge and its moment while this one is still in the air.
  const worn = useRef({});
  if (open) worn.current = { artwork, cartridgeKind, picture: moment?.preview };
  const act = useRef({});
  useLayoutEffect(() => {
    act.current = { onAct, onTurn, onDismiss, onReopen, showFront, dropCart, putAway };
  });

  useLayoutEffect(() => {
    if (!out) return;
    const stage = stageRef.current;
    const controls = createSaveRing({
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
    stage.focus({ preventScroll: true });
    return () => {
      controlsRef.current = null;
      controls.dispose();
    };
  }, [out, controlsRef, rigRef]);

  useLayoutEffect(() => {
    const controls = controlsRef.current;
    if (!out || !controls) return;
    for (const node of stageRef.current.querySelectorAll(".ring-cart")) {
      controls.nodes.set(Number(node.dataset.id), { node, shade: node.previousElementSibling });
    }
    controls.sync(carts);
  }, [out, carts, controlsRef]);

  useLayoutEffect(() => {
    if (!out) return;
    if (open) controlsRef.current?.reopen();
    else controlsRef.current?.close({ eject: ejecting, load: loadedRef.current });
    loadedRef.current = false;
  }, [open, out, ejecting, controlsRef, loadedRef]);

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
          <Fragment key={id}>
            <i className="ring-shade" />
            <div className="ring-cart" data-id={id} data-slot={slot ?? "new"}>
              <SolidCartridge artwork={worn.current.artwork} cartridgeKind={worn.current.cartridgeKind} back={(
                <SaveBack
                  tag={save ? String(slot + 1).padStart(2, "0") : "NEW"}
                  note={save ? formatSavedAt(save.savedAt) : "THIS MOMENT"}
                  model={save?.model}
                  stamp={save?.savedAt}
                >
                  {save
                    ? save.preview ? <img src={save.preview} alt={`Slot ${slot + 1} preview`} draggable="false" decoding="sync" /> : <span>SAVED</span>
                    : worn.current.picture && <img src={worn.current.picture} alt="This moment" draggable="false" decoding="sync" />}
                </SaveBack>
              )} />
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
}
