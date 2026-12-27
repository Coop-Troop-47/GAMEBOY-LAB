import { useLayoutEffect, useRef } from "react";
import { SolidCartridge } from "./Cartridge";
import { assembleCartridge, spinIn } from "./lib/assembleCartridge";
import { createLabelPress } from "./lib/labelPress";
import { shelveCartridge, throwOut } from "./lib/shelveCartridge";
import { CatalogueSign } from "./CatalogueSign";
import { CartridgeParts } from "./CartridgeParts";
import { LabelPress } from "./LabelPress";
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
  const { artwork, artworkSource, hasBattery, id, mapper, onShelved, phase, system, title } = cataloguing;
  const kind = system === "gbc" ? "gbc" : "gb";
  const mountRef = useRef(null);
  const pressRef = useRef(null);
  const buildRef = useRef(null);
  const armsRef = useRef(null);
  const armsBehindRef = useRef(null);
  const finished = phase === "duplicate" || phase === "twin";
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

  useLayoutEffect(() => {
    const press = createLabelPress(mountRef.current);
    pressRef.current = press;
    return () => press.stop();
  }, []);

  useLayoutEffect(() => {
    const mount = mountRef.current;
    const press = pressRef.current;
    if (phase === "outline") buildRef.current = assembleCartridge(mount, armsRef.current, armsBehindRef.current);
    if (phase === "duplicate") buildRef.current = spinIn(mount);
    if (phase === "checking") press.search();
    if (phase === "painting") press.paint(artwork);
    if (phase === "error") return throwOut(mount, press.reject());
    if (phase === "shelving" || phase === "twin") {
      press.stop();
      return shelveCartridge(mount, id, { duplicate: phase === "twin", onDone: onShelved });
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
            <SolidCartridge artwork={phase === "fallback" ? "" : artwork} cartridgeKind={kind}
              parts={!finished && <CartridgeParts mapper={mapper} hasBattery={hasBattery} />}>
              <canvas className="label-plates" />
              <LabelPress />
            </SolidCartridge>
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
