import { PRESS_ROWS } from "./lib/labelPress";

const PIN = 24;

// The frame that clamps over a blank label, and the head that slides along it.
// Drawn in the cartridge's own units. labelPress.js moves both. `drop` is how much
// lower than usual this cartridge wears its label.
export function LabelPress({ drop }) {
  return (
    <svg className="label-press" viewBox="0 0 570 660" focusable="false">
      {/* The frame is drawn round a 380 square label. This fits it to the one there is. */}
      <g transform={`translate(14.8 ${75.8 + drop}) scale(.9684)`}>
      <g className="press-shade" transform="translate(12 16)">
        <path d="M-20 78H580V108H-20ZM-20 516H580V546H-20Z" />
      </g>
      {[74, 512].map((y) => (
        <g key={y} transform={`translate(0 ${y})`}>
          <path className="press-rail" d="M-20 4H580V30H-20Z" />
          <path className="press-shine" d="M-12 11H572" />
          <path className="press-groove" d="M-12 22H572" />
        </g>
      ))}
      {[["press-left", -46], ["press-right", 566]].map(([side, x]) => (
        <g key={side} className={side} transform={`translate(${x} 0)`}>
          <path className="press-side" d="M40 62L52 74V570H12L0 558H40Z" />
          <path className="press-post" d="M0 62H40V558H0Z" />
          <path className="press-shine" d="M9 74V546" />
          <path className="press-panel" d="M12 268H28V352H12Z" />
          {[91, 529].map((y) => <circle key={y} className="press-bolt" cx="20" cy={y} r="8" />)}
        </g>
      ))}
      <g className="press-head">
        <path className="press-shade" d="M-24 64H52V588H-24Z" />
        <path className="press-side" d="M30 50L42 62V582H-22L-34 570H30Z" />
        <path className="press-body" d="M-34 50H30V570H-34Z" />
        <path className="press-shine" d="M-26 60V560" />
        {[56, 508].map((y) => (
          <g key={y} transform={`translate(0 ${y})`}>
            <path className="press-shoe" d="M-26 6H22V48H-26Z" />
            <circle className="press-bolt" cx="-2" cy="27" r="9" />
          </g>
        ))}
        <path className="press-bed" d="M-19 116H15V504H-19Z" />
        {Array.from({ length: PRESS_ROWS }, (_, row) => (
          <rect key={row} className="press-pin" x={-2 - PIN / 2} y={120 + row * 380 / PRESS_ROWS + 1.5} width={PIN} height={PIN} />
        ))}
      </g>
      </g>
    </svg>
  );
}
