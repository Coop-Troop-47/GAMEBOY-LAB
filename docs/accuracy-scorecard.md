# Accuracy scorecard

These are GAMEBOY LAB's results on public hardware test suites, and how they were
measured. For other emulators, see the
[web emulator comparison](web-emulator-comparison.md).

## Version 4.1.0

The open firmware build matched **20/20** CPU CGB D images and **22/24**
DMG-blob images in Mealybug revision `70e88fb`. It also passed **76/76** corrected
SameSuite cases using one open Color startup image across revisions. The two
new Color matches exercise the tile select change with and without a window.
They helped guide the fix. Four Color tests have no reference image.

See the [4.1.0 measurements](../release/v4.1.0.md#measurements) for the comparison
with 4.0.2. The older comparison below used different firmware.

## Results, 26 December 2026

SameSuite's published source no longer builds correctly. It was written for
an assembler that turned `ld [rXX], a` into the shorter `ldh` form. RGBDS 0.7
and later no longer does that, which changes the instruction timing in 20 of
the suite's source files. The corrected ROMs come from the same SameSuite
commit with `ldh` written out. The method is in
[scripts/reference](../scripts/reference/README.md#building-samesuite).

| Suite | LAB before | LAB now | SameBoy 1.0.3 |
| --- | ---: | ---: | ---: |
| SameSuite, corrected build | 61/76 | 76/76 | 73/76 |
| SameSuite, as published | 60/76 | 67/76 | 65/76 |
| Mooneye acceptance, applicable | 68/70 | 70/70 | 70/70 |
| Mealybug DMG-blob, exact | 7/24 | 22/24 | 15/24 |
| Mealybug CPU CGB D, exact | 6/20 | 18/20 | 16/20 |

"LAB before" is `96ca419`. SameBoy's Mooneye result is from 3 August 2026. Its three
SameSuite misses are cases for older GBC revisions. SameBoy's Mealybug pictures were
taken at the same breakpoint, with its DMG-B and CGB-D models. LAB's line renderer was
tuned against these same reference pictures, so its lead there is not independent
evidence. These suites test narrow behaviours, so the totals do not rank the two
emulators overall. In 600 frames of each of 40 games, LAB's channel volumes match
SameBoy's on 92.4% of GBC frames, up from 64.5%. The DMG figure stayed at 96.2%.

## How a result counts

- **SameSuite** (commit `f15645f`): each of the 76 cases must finish with its own pass
  code and the right processor registers, within 80,000,000 base-clock cycles. LAB
  and SameBoy ran the same ROM files with the boot ROM for each console revision.
- **Mooneye acceptance:** the same rule with Mooneye's own registers. Five cases for
  the Super Game Boy and Game Boy Advance are left out.
- **Mealybug Tearoom:** the picture must match the reference exactly once its colours
  are mapped one-to-one. One wrong pixel is a miss. Four GBC cases have no reference
  picture and are left out.

What changed in the emulator, and the cases that still miss, are in
[`EMULATION_AUDIT.md`](../EMULATION_AUDIT.md).
