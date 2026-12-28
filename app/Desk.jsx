import { useLayoutEffect, useRef } from "react";
import "./desk.css";
import "./hardware.css";
import "./teardown.css";
import "./drawers.css";

import { LAB_BADGE } from "./lib/labPaint";

// Thirteen rows, like the print on the beaker. Coalesce each run into one path.
const glyphs = {
  G: ["..#######", ".########", "###......", "###......", "###......", "###.#####", "###.#####", "###...###", "###...###", "###...###", "###...###", ".########", "..#######"],
  A: LAB_BADGE.map(row => row.slice(25, 34)),
  M: ["###.....###", "####...####", "#####.#####", "###########", "###.###.###", "###..#..###", ...Array(7).fill("###.....###")],
  E: ["########", "########", "###.....", "###.....", "###.....", "#######.", "#######.", "###.....", "###.....", "###.....", "########", "########", "########"],
  B: LAB_BADGE.map(row => row.slice(35)),
  O: ["..#####..", ".#######.", ...Array(9).fill("###...###"), ".#######.", "..#####.."],
  Y: [...Array(4).fill("###...###"), ".###.###.", ".#######.", "..#####..", ...Array(6).fill("...###...")],
};
const ink = rows => rows.map((row, y) => Array.from(row.matchAll(/#+/g),
  run => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}Z`).join("")).join("");
const game = ink(LAB_BADGE.map((_, y) => Array.from("GAMEBOY", c => glyphs[c][y]).join("..")));
const lab = ink(LAB_BADGE.map(row => row.slice(15)));

export function Wordmark() {
  return (
    <svg className="wordmark" viewBox="0 0 116 19" role="img" aria-label="GAMEBOY LAB" shapeRendering="crispEdges">
      <path fill="currentColor" d={game} transform="translate(0 3)" />
      <path fill="var(--pen)" d="M80 0H116V16H113V19H80Z" />
      <path fill="var(--acid)" d={lab} transform="translate(83 3)" />
    </svg>
  );
}

export function DeskIcon({ name }) {
  const icons = {
    eject: <path d="m4 14 8-10 8 10H4ZM4 19h16" />,
    close: <path d="M6 6l12 12M18 6L6 18" />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="M16 16l5 5" />
      </>
    ),
    add: <path d="M12 5v14M5 12h14" />,
    sort: <path d="M3 7h11M3 12h8M3 17h5M18 5v14m-3-3 3 3 3-3" />,
    table: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
    list: <path d="M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11" />,
    save: <path d="M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6" />,
    download: <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />,
    upload: <path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4" />,
    restore: <path d="M4 10a8 8 0 1 1 1 7M4 5v6h6M12 8v5l3 2" />,
    sound: <path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14" />,
    silent: <path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6" />,
    expand: <path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5" />,
    shrink: <path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5" />,
    camera: (
      <>
        <path d="M3 7h4l2-3h6l2 3h4v13H3z" />
        <circle cx="12" cy="13" r="4" />
      </>
    ),
    options: (
      <>
        <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
        <circle cx="8.5" cy="7" r="2.5" />
        <circle cx="15.5" cy="17" r="2.5" />
      </>
    ),
    chip: (
      <>
        <rect x="5" y="5" width="14" height="14" rx="2" />
        <path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M10 10h4v4h-4z" />
      </>
    ),
    cart: <path d="M4 3h16v15l-3 3H7l-3-3ZM8 3v5h8V3M9 15h6" />,
  };
  return (
    <svg
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      {icons[name]}
    </svg>
  );
}

// The hand on the tray's tab. tray.js owns the movement itself.
export function TrayHandle({ tray, count, open, disabled, onOpen, onClose, onPull }) {
  const gesture = useRef(null);
  const skipClick = useRef(false);

  function move(event) {
    const pull = gesture.current;
    if (!pull || event.pointerId !== pull.id) return;
    if (!skipClick.current) {
      if (Math.abs(event.clientX - pull.start) <= 5) return;
      skipClick.current = true;
      // Caught while it slides, it stays where the hand caught it.
      if (tray.isMoving()) Object.assign(pull, { start: event.clientX, origin: tray.out() });
      pull.stage.dataset.pulling = "true";
      onPull();
    }
    tray.pull(pull.origin + (event.clientX - pull.start) / pull.width, event.timeStamp);
  }

  function finish(event, cancel = false) {
    const pull = gesture.current;
    if (!pull || event.pointerId !== pull.id) return;
    gesture.current = null;
    if (!skipClick.current) return;
    delete pull.stage.dataset.pulling;
    const travel = (tray.out() - Number(open)) * pull.width;
    tray.letGo();
    if (!cancel && Math.abs(travel) > Math.min(65, pull.width / 4)) {
      if (open) onClose();
      else onOpen();
    }
  }

  return (
    <button
      type="button"
      className="tray-handle"
      disabled={disabled}
      aria-controls="library-drawer"
      aria-expanded={open}
      aria-label={open ? "Slide library closed" : `Open ROM library. ${count} cartridges stored.`}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        const stage = event.currentTarget.parentElement;
        const width = stage.querySelector("#library-drawer").offsetWidth;
        skipClick.current = false;
        gesture.current = { stage, width, origin: tray.out(), start: event.clientX, id: event.pointerId };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={move}
      onPointerUp={(event) => finish(event)}
      onLostPointerCapture={(event) => finish(event, true)}
      onClick={(event) => {
        if (!event.detail || !skipClick.current) (open ? onClose : onOpen)();
      }}
    >
      <svg className="tab-carts" viewBox="0 0 98 108" aria-hidden="true">
        {[
          ["#fc5386", 17, 0],
          ["#42ded3", 9, 8],
          ["#ebeae0", 0, 16],
        ].map(([fill, x, y]) => (
          <g key={fill} transform={`translate(${x} ${y})`} stroke="#171821" strokeWidth="2.8">
            <path d="M2 2H78V80L70 89H10L2 80Z" fill={fill} />
            <path d="M9 7v9m7-9v9m7-9v9m7-9v9m7-9v9m7-9v9m7-9v9m7-9v9m7-9v9M3 21h74" opacity=".45" />
            <path d="M13 28H67V71H13Z" fill="#20202a" />
            <path d="M21 36h36M21 42h25" stroke="#fcfaf1" />
            <path d="M20 50h14l-8 15H12Z" fill="#fc5386" stroke="none" />
            <path d="M37 50h14l-8 15H29Z" fill="#42ded3" stroke="none" />
            <path d="M54 50h12l-8 15H46Z" fill="#cbfb49" stroke="none" />
            <path d="M35 77h9l-5 4Z" />
          </g>
        ))}
      </svg>
      <span className="tab-count">{String(count).padStart(2, "0")}</span>
      <span className="tab-grip">
        <i />
        LIBRARY
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <path d="M3 3l5 6-5 6m7-12 5 6-5 6" fill="none" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      </span>
    </button>
  );
}

// A single sliding highlight follows variable-width labels and narrow
// layouts. Read offsets relative to the group, independent of drawer travel.
export function SelectionRail({ value }) {
  const rail = useRef(null);
  useLayoutEffect(() => {
    const marker = rail.current;
    const group = marker.parentElement;
    const button = group.querySelector('button[aria-pressed="true"]');
    if (!button) return;
    const place = () => {
      marker.style.top = button.offsetTop + "px";
      marker.style.height = button.offsetHeight + "px";
      marker.style.width = button.offsetWidth + "px";
      marker.style.transform = `translateX(${button.offsetLeft}px)`;
    };
    place();
    const observer = new window.ResizeObserver(place);
    observer.observe(group);
    observer.observe(button);
    return () => observer.disconnect();
  }, [value]);
  return <span aria-hidden="true" className="selection-rail" ref={rail} />;
}

export function DrawerTabs({ choices, value, onChange, label }) {
  return (
    <nav className="drawer-tabs" aria-label={label}>
      <SelectionRail value={value} />
      {choices.map((name) => (
        <button
          type="button"
          key={name}
          aria-pressed={value === name}
          onClick={(event) => {
            event.currentTarget.closest(".control-deck").scrollTop = 0;
            onChange(name);
          }}
        >
          {name}
        </button>
      ))}
    </nav>
  );
}

export function DrawerHeading({ title, icon, count, onClose }) {
  return (
    <div className="drawer-heading">
      <div className="drawer-symbol">
        <DeskIcon name={icon} />
      </div>
      <h2>{title}</h2>
      {count != null && <span className="drawer-count">{count}</span>}
      <button type="button" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}>
        <DeskIcon name="close" />
      </button>
    </div>
  );
}
