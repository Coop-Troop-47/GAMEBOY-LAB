# GAMEBOY LAB Emulation Audit

## Color tile selection in 4.1.0

Both Color misses in the 26 December table now match. During a tile select
change, signed background reads were replacing a byte left by an unsigned tile
or sprite. Preserving it through the following line fixes the eight pixels at
x=16 on line 128 and x=8 on line 64 in the window test. The fast and detailed
paths now keep that byte and both tile planes in save states. The two DMG-blob
differences remain. See the [4.1.0 results](release/v4.1.0.md#measurements).

## Blank LCD — 2026-12-26

The screen now goes blank while a game has the LCD switched off, and for the
first frame after it is switched on. LAB used to leave the last picture up. A
GBC repeats its last frame instead when the LCD is only off for a moment, using
the limit measured by SameBoy. A blank DMG screen is slightly lighter than its
lightest shade.

Against SameBoy, over 420 frames of each local game, matching frames rose from
96.7% to **99.7%** on the DMG and from 95.5% to **97.1%** on the GBC. No game
lost frames. SameSuite, Mooneye and Mealybug totals did not change.

## Mid-line screen effects — 2026-12-26

A line whose registers change during mode 3 is now redrawn dot by dot from a
log of those writes. Other lines keep the fast renderer. Both give identical
pixels on every unchanged line sampled from the 40 local games. The replay
replaces the earlier live renderer and its separate window FIFO.

Exact Mealybug pictures went from 7/24 to **22/24** on DMG-blob and from 6/20 to
**18/20** on CPU CGB D. The four that remain:

| Case | Wrong pixels | Note |
| --- | ---: | --- |
| DMG `lcdc_bg_en_change` | 4 | the suite has a different picture for DMG-CPU B |
| DMG `lcdc_win_en_change_multiple_wx` | 43 | the suite has a different picture for DMG-CPU B |
| GBC `lcdc_tile_sel_change` | 8 | data left on the bus by the previous line |
| GBC `lcdc_tile_sel_win_change` | 8 | data left on the bus by the previous line |

The window now also needs LY to have met WY while it was enabled, as hardware
does. Against SameBoy, no local game lost matching frames in 420 frames each.
Link's Awakening rose from 87.1% to 91.7% on the GBC. The other changes are
one pixel wide.

## GBC sound and VBlank timing — 2026-12-26

SameBoy used to score only 65/76 against its own SameSuite. That came from the ROM
build. RGBDS 0.7 and later stopped shortening
`ld [rXX], a` to `ldh`, so 20 source files assembled with the wrong timing.
With `ldh` written out, SameBoy scores **73/76**.

LAB moved from **61/76** to **76/76** on the corrected ROMs, and from 68/70 to
**70/70** on Mooneye acceptance. Mealybug results did not change. The work:

- raises the VBlank interrupt at dot 4 of line 144 and keeps the LYC match on
  the wrap to line 0;
- gives GBC mode its own envelope, sweep and noise counter timing. DMG mode
  keeps its existing paths;
- stops treating a zero envelope period as eight on the GBC, which had made
  held notes swell in several games.

The interrupt change moves some frames in 8 of the 40 local games. Dr. Mario
seeds its virus layout from the timer, so the same inputs give a new layout.

## Rejected experiments

- Rebuilding both 32-entry GBC packed-palette tables inside each rendered
  range caused Pokémon Crystal to fall to roughly 96 fps. The paired benchmark
  caught the regression and the experiment was removed; the final candidate
  returned to roughly 954 fps in the release matrix.
- The core was not moved wholesale into a Web Worker. That can improve UI
  isolation, but a one-file offline app needs a carefully designed audio,
  input, save, and framebuffer protocol; doing it without browser-level
  latency and determinism evidence would be a risky architectural change.

## Reproduction

The repository includes:

- `scripts/core-conformance.mjs` for Mooneye and Blargg protocols, and
  `scripts/samesuite-matrix.mjs` for revision-aware SameSuite protocols.
- `scripts/mealybug-conformance.mjs` for DMG-blob structural image comparison.
- `scripts/visual-conformance.mjs` for framebuffer/reference comparisons.
- `scripts/core-benchmark.mjs` for alternating-order tagged-core benchmarks.
- Unit coverage for CPU/APU/PPU/bus/RTC/state edge cases and a 30-second exact
  hardware-cadence AudioWorklet simulation.

The external ROM suites are not distributed in GAMEBOY LAB. The audit used
[Pan Docs](https://gbdev.io/pandocs/),
[Mooneye Test Suite](https://github.com/Gekkio/mooneye-test-suite),
[Blargg test ROMs](https://github.com/retrio/gb-test-roms),
[SameSuite](https://github.com/LIJI32/SameSuite), and
[Mealybug Tearoom Tests](https://github.com/mattcurrie/mealybug-tearoom-tests).
