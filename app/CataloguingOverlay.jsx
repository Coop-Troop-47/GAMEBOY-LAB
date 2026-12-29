import { useLayoutEffect, useRef, useState } from "react";
import { labelDrop, plainPlastic } from "./lib/cartPlastic";
import { assembleCartridge, spinIn } from "./lib/assembleCartridge";
import { createLabelPress } from "./lib/labelPress";
import { shelveCartridge, throwOut } from "./lib/shelveCartridge";
import { CatalogueSign } from "./CatalogueSign";
import { createBuildView } from "./lib/render/build";
import { LabelPress } from "./LabelPress";
import "./cart.css";
import "./catalogue.css";

export function CataloguingOverlay({ cataloguing }) {
  const reading = cataloguing?.phase === "reading";
  return (
    <>
      {reading && (
        <div className="catalogue-scrim" role="status" aria-label="Reading cartridge">
          <span className="library-loader" aria-hidden="true" />
        </div>
      )}
      {cataloguing && !reading && <CataloguingScene cataloguing={cataloguing} />}
      <CatalogueSign cataloguing={reading ? null : cataloguing} />
    </>
  );
}

function CataloguingScene({ cataloguing }) {
  const { artwork, artworkSource, hasBattery, id, onShelved, phase, plastic, system, title } = cataloguing;
  const kind = system === "gbc" ? "gbc" : "gb";
  const mountRef = useRef(null);
  const viewRef = useRef(null);
  const [isNew] = useState(phase === "outline");
  const pressRef = useRef(null);
  const buildRef = useRef(null);
  const armsRef = useRef(null);
  const armsBehindRef = useRef(null);
  // The sign shows these in fewer words.
  const heading = {
    outline: "Building the cartridge",
    checking: "Finding artwork",
    fallback: "No artwork found",
    painting: artworkSource === "generated" ? "LAB is generating a label" : "Artwork found. Printing the label",
    shelving: "Added to library",
    duplicate: "Already in library",
    twin: "Already in library",
    error: "Couldn’t add cartridge",
  }[phase];

  const drop = labelDrop(plastic ?? plainPlastic(kind));
  // The parts have to be in place before it is first drawn.
  useLayoutEffect(() => {
    if (!isNew) return;
    buildRef.current = assembleCartridge(mountRef.current, armsRef.current, armsBehindRef.current);
  }, [isNew]);
  useLayoutEffect(() => {
    const view = createBuildView(mountRef.current.closest(".catalogue-scrim"),
      { artwork: "", kind, plastic: plastic ?? plainPlastic(kind) }, { hasBattery });
    viewRef.current = view;
    return () => view?.remove();
  }, [kind, plastic, hasBattery]);
  const label = phase === "fallback" ? "" : artwork;
  useLayoutEffect(() => { viewRef.current?.label(label); }, [label]);
  useLayoutEffect(() => {
    const press = createLabelPress(mountRef.current);
    pressRef.current = press;
    return () => press.stop();
  }, []);

  useLayoutEffect(() => {
    const mount = mountRef.current;
    const press = pressRef.current;
    if (phase === "duplicate") buildRef.current = spinIn(mount);
    if (phase === "checking") press.search();
    if (phase === "painting") press.paint(artwork);
    if (phase === "error") return throwOut(mount, press.reject());
    if (phase === "shelving" || phase === "twin") {
      press.stop();
      return shelveCartridge(mount, id, { duplicate: phase === "twin", onDone: onShelved, view: viewRef.current });
    }
  }, [phase, artwork, id, onShelved]);

  useLayoutEffect(() => () => buildRef.current?.(), []);

  return (
    <div className={`catalogue-scrim catalogue-${phase}`} role="presentation">
      <div className="catalogue-arms behind" ref={armsBehindRef} aria-hidden="true" />
      <section
        className="catalogue-stage"
        role="dialog"
        aria-modal="true"
        aria-busy={!["shelving", "duplicate", "twin", "error"].includes(phase)}
        aria-labelledby="catalogue-title"
        aria-describedby="catalogue-detail"
      >
        <div className="catalogue-machine" aria-hidden="true">
          <div className="catalogue-mount" ref={mountRef}>
            {/* render/build.js draws the cartridge where these are. */}
            <div className="inspection-tilt">
              <div className="inspection-front">
                <canvas className="label-plates" style={{ "--label-drop": drop }} />
                <LabelPress drop={drop} />
              </div>
              {isNew && <><i className="cart-board" /><i className="cart-lid" /><i className="loose-screw" /></>}
            </div>
          </div>
        </div>
        <div className="visually-hidden">
          <h2 id="catalogue-title">{heading}</h2>
          <p id="catalogue-detail">{title}</p>
        </div>
        {phase === "error" && <p className="catalogue-reason">{cataloguing.error || "This file could not be read."}</p>}
      </section>
      <div className="catalogue-arms" ref={armsRef} aria-hidden="true" />
    </div>
  );
}
