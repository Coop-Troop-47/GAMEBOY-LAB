import { memo, useEffect, useLayoutEffect, useRef } from "react";

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#191a23" d="M3 0h42v39l-9 9H3Z" />
      <path fill="#f4f2e9" d="M6 3h36v34l-8 8H6Z" />
      <path fill="#191a23" d="M9 6h30v19l-3 3H9Z" />
      <g fill="#c4fa45">
        <path d="M16 10h4v7h-4Z" />
        <path className="wink" d="M28 10h4v7h-4Z" />
        <path d="M19 19h3v2h4v-2h3v3h-2v2h-6v-2h-2Z" />
      </g>
      <path fill="#191a23" d="M13 31h4v4h4v4h-4v4h-4v-4H9v-4h4Z" />
      <circle cx="28" cy="38" r="3.5" fill="#00bfb9" />
      <circle cx="36" cy="34" r="3.5" fill="#ff3874" />
    </svg>
  );
}

export function ConsoleIcon({ model, shellColour }) {
  const isColor = model === "cgb";
  return (
    <svg
      className={`console-option-icon ${isColor ? "is-gbc" : ""}`}
      data-shell={shellColour}
      viewBox="0 0 48 64"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="console-icon-shell"
        d={isColor
          ? "M4 2H44V53Q44 62 24 62Q4 62 4 53Z"
          : "M4 2H44V53Q44 62 35 62H4Z"}
      />
      <path className="console-icon-trim" d={isColor ? "M4 52Q4 62 24 62Q44 62 44 53L44 49Q43 57 24 57Q5 57 4 49Z" : "M4 57H35Q43 57 44 50V53Q44 62 35 62H4Z"} />
      <path className="console-icon-bezel" d="M9 8H39V27Q39 31 35 31H9Z" />
      <rect className="console-icon-lcd" x="14" y="12" width="20" height="15" />
      <path className="console-icon-dpad" d="M7.5 40H12.5V35H18.5V40H23.5V46H18.5V51H12.5V46H7.5Z" />
      <circle className="console-icon-button button-b" cx="29.5" cy="44" r="3.6" />
      <circle className="console-icon-button button-a" cx="35.5" cy="38" r="3.6" />
    </svg>
  );
}

function SettingIcon({ type }) {
  const paths = {
    timing: <><circle cx="16" cy="17" r="11" /><path d="M16 10v7l5 3M13 2h6M24 7l3-3" /></>,
    behavior: <path d="M4 10h6m6 0h12M4 22h13m6 0h5M10 7h6v6h-6zM17 19h6v6h-6z" />,
    display: <><rect x="4" y="5" width="24" height="17" /><path d="M12 28H20M16 22V28" /></>,
    lcd: <><rect x="4" y="4" width="24" height="24" /><path d="M10 4V28M16 4V28M22 4V28M4 10H28M4 16H28M4 22H28" /></>,
    audio: <><path d="M5 13H11L18 7V25L11 19H5Z" /><path d="M22 11Q27 16 22 21M25 7Q33 16 25 25" /></>,
    controls: <><path d="M4 13Q4 7 10 7H22Q28 7 28 13V22Q28 26 24 26L19 21H13L8 26Q4 26 4 22Z" /><path d="M9 14H15M12 11V17M21 13H21.1M24 16H24.1" /></>,
    data: <><path d="M5 7H27V26H5Z" /><path d="M10 7V3H22V7M10 14H22M10 20H18" /></>,
    chip: <><rect x="8" y="8" width="16" height="16" /><path d="M12 1V8M20 1V8M12 24V31M20 24V31M1 12H8M1 20H8M24 12H31M24 20H31M13 13H19V19H13Z" /></>,
  };
  return (
    <svg className="setting-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {paths[type]}
    </svg>
  );
}

const RANGE_POINTER_BEHAVIOUR = {
  onPointerDown(event) {
    event.currentTarget.classList.add("range-hover-latched");
  },
  onPointerUp(event) {
    if (!event.currentTarget.matches(":hover")) {
      event.currentTarget.classList.remove("range-hover-latched");
    }
  },
  onPointerLeave(event) {
    if (event.buttons === 0) {
      event.currentTarget.classList.remove("range-hover-latched");
    }
  },
  onPointerCancel(event) {
    event.currentTarget.classList.remove("range-hover-latched");
  },
  onBlur(event) {
    event.currentTarget.classList.remove("range-hover-latched");
  },
};

/* A dragged range input remains :hover after pointer-up. Keep its hover
   treatment dormant until the pointer actually leaves and re-enters, so the
   finished thumb does not flash underneath the cursor. */
export function RangeInput({ min, max, value, ...props }) {
  const percent = (value - min) / (max - min) * 100;
  return (
    <input type="range" min={min} max={max} value={value} style={{ "--level": `${percent}%` }}
      {...RANGE_POINTER_BEHAVIOUR} {...props} />
  );
}

// A fixed socket and one rocking cap keep all four highlights on the rim.
export const DpadSurface = memo(function DpadSurface({ model }) {
  const cross = "M37 1H63Q66 1 66 4V32Q66 34 68 34H96Q99 34 99 37V63Q99 66 96 66H68Q66 66 66 68V96Q66 99 63 99H37Q34 99 34 96V68Q34 66 32 66H4Q1 66 1 63V37Q1 34 4 34H32Q34 34 34 32V4Q34 1 37 1Z";
  return (
    <>
      <svg className="dpad-socket" viewBox="0 0 100 100" aria-hidden="true">
        <path d={cross} transform="translate(0 3)" strokeWidth="3" />
      </svg>
      <svg className="dpad-cap" viewBox="0 0 100 100" aria-hidden="true">
        <path d={cross} fill="var(--pad-face)" />
        <path d="M35 33V4Q35 2 38 2H63L61 5H38V32L35 35ZM2 62V37Q2 35 5 35H33L31 38H5V60ZM67 35H96L94 38H69ZM35 67L38 69V94L35 96Z" fill="var(--pad-light)" />
        <path d="M65 4V32L62 30V6ZM96 36L98 38V63Q98 65 96 65H67L70 62H95ZM65 67V96Q65 98 62 98H37L39 95H62V70ZM3 63H31L34 65H5Z" fill="var(--pad-shade)" />
        <path d={cross} stroke="var(--pad-ink)" strokeWidth="2.1" fill="none" />
        <circle cx="50" cy="51" r="11.8" fill="var(--pad-light)" />
        <circle cx="50" cy="49.6" r="11.4" fill="var(--pad-ink)" />
        <circle cx="50" cy="50" r="9.6" fill="var(--pad-shade)" />
        <path d="M41 53Q50 43 59 48A9.3 9.3 0 0 1 41 53Z" fill="var(--pad-face)" />
        {model === "cgb" && ["up", "right", "down", "left"].map((dir, index) => (
          <g key={dir} className={`dpad-glyph-${dir}`} transform={`rotate(${index * 90} 50 50)`}>
            <path d="M44 21L50 13L56 21Z" fill="var(--pad-ink)" />
            <path d="M44 19.5L50 11.5L56 19.5Z" fill="currentColor" />
          </g>
        ))}
      </svg>
    </>
  );
});

// Pass pointer={false} when a parent handles touch and mouse for the button.
export function ControlButton({ label, sublabel, button, onPress, pressed = false, className = "", pointer = true }) {
  const held = useRef(false);
  const release = () => {
    if (!held.current) return;
    held.current = false;
    onPress(button, false, held);
  };
  // A finger can still be down when the layout changes and removes the button.
  useEffect(() => () => {
    if (held.current) onPress(button, false, held);
    held.current = false;
  }, [button, onPress]);
  return (
    <button
      type="button"
      className={`control-button ${className} ${pressed ? "is-pressed" : ""}`}
      aria-label={sublabel || label}
      {...(pointer && {
        onPointerDown(event) {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          held.current = true;
          onPress(button, true, held);
        },
        onPointerUp(event) {
          event.preventDefault();
          release();
        },
        onPointerCancel: release,
        onLostPointerCapture: release,
      })}
      onClick={(event) => {
        // Pointer input is already handled above; detail 0 is a keyboard-
        // generated activation and gets a short, deterministic button pulse.
        if (event.detail !== 0) return;
        const pulse = Symbol();
        onPress(button, true, pulse);
        window.setTimeout(() => onPress(button, false, pulse), 90);
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span>{label}</span>
      {sublabel && <small>{sublabel}</small>}
    </button>
  );
}

export function SafetyPrompt({
  busy = false,
  cancelLabel = "CANCEL",
  confirmLabel,
  detail,
  eyebrow,
  onCancel,
  onConfirm,
  title,
}) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const previous = document.activeElement;
    dialog.current.querySelector("button").focus();
    return () => previous?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="safety-scrim" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onCancel();
    }}>
      <section
        ref={dialog}
        className="safety-prompt"
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          event.preventDefault();
          const [cancel, confirm = cancel] = event.currentTarget.querySelectorAll("button");
          (event.target === cancel ? confirm : cancel).focus();
        }}
        role="alertdialog"
        aria-busy={busy}
        aria-modal="true"
        aria-labelledby="safety-prompt-title"
        aria-describedby="safety-prompt-detail"
      >
        <span>{eyebrow}</span>
        <h2 id="safety-prompt-title">{title}</h2>
        <p id="safety-prompt-detail">{detail}</p>
        <div className="safety-prompt-actions">
          <button type="button" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          {onConfirm && (
            <button type="button" className="confirming" disabled={busy} onClick={onConfirm}>
              {confirmLabel}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export function UpdatePrompt({ update, onDismiss }) {
  const changes = update.changes ?? [];
  return (
    <section className="update-prompt" role="dialog" aria-labelledby="update-prompt-title">
      <div className="update-prompt-copy">
        <span>NEW STANDALONE BUILD</span>
        <h2 id="update-prompt-title">GAMEBOY LAB v{update.version}</h2>
        <p>
          A newer one-file build is ready. Your games and browser saves stay
          where they are; replace this HTML only when you are ready.
        </p>
        {changes.length > 0 && (
          <div className="update-changelog">
            <span>WHAT CHANGED</span>
            <ul>
              {changes.map((change) => <li key={change}>{change}</li>)}
            </ul>
          </div>
        )}
      </div>
      <div className="update-prompt-actions">
        <button type="button" onClick={onDismiss}>LATER</button>
        <a href={update.downloadUrl} download="gbc-lab.html">
          DOWNLOAD UPDATE
        </a>
      </div>
    </section>
  );
}

export function SettingsHeading({ number, icon, title, children }) {
  const heading = <h2>{title}</h2>;
  return (
    <div className="section-heading">
      {number && <span>{number}</span>}
      <SettingIcon type={icon} />
      {children ? <div>{heading}<p>{children}</p></div> : heading}
    </div>
  );
}

export function PreferenceToggle({
  className, children, offLabel = "OFF", disabledLabel, ...props
}) {
  const pressed = props["aria-pressed"];
  const status = props.disabled && disabledLabel ? disabledLabel : pressed ? "ON" : offLabel;
  return (
    <button
      type="button"
      className={["preference-toggle", className, pressed && "active"].filter(Boolean).join(" ")}
      {...props}
    >
      <span>{children}</span>
      <b>{status}</b>
    </button>
  );
}

export function PresetChoice({ label, layout, presets, value, onChange }) {
  return (
    <>
      <div className="advanced-choice-heading">
        <span>{label}</span>
        <b>{presets[value].label}</b>
      </div>
      <div className={`segmented ${layout}`} aria-label={label}>
        {Object.entries(presets).map(([id, preset]) => (
          <button
            type="button"
            key={id}
            className={value === id ? "active" : ""}
            onClick={() => onChange(id)}
            aria-pressed={value === id}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </>
  );
}
