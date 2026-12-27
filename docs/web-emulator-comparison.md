# Web emulator comparison

The README calls GAMEBOY LAB "the most accurate web-based Game Boy emulator*". This page is the
asterisk. In December 2026 we ran the same public hardware tests on GAMEBOY LAB
and nine other emulators that can be played in a browser. GAMEBOY LAB passed the
most tests overall. It came first in both picture suites and tied for first with
SameBoy on timing.

| Emulator | Mooneye, timing (70) | Mealybug, DMG pictures (24) | Mealybug, GBC pictures (20) |
| --- | ---: | ---: | ---: |
| **GAMEBOY LAB** | **70** | **22** | **18** |
| SameBoy 0.16.6, the version in its web port | **70** | 19 | 12 |
| gebeh | 61 | 20 | 14 |
| Gambatte | 44 | 11 | 13 |
| binjgb | 64 | 1 | No result |
| mGBA | 61 | 1 | No result |
| SkyEmu | 32 | 1 | No result |
| WasmBoy | 27 | 0 | No result |
| Boytacean | 18 | 0 | 0 |
| GameBoy-Online | 18 | 0 | No result |

Bold marks the best score in each column. A Mealybug picture counts when its
shapes exactly match one of the suite's own reference pictures, for any DMG
revision or for GBC revision C or D. Emulators use different palettes, so each
colour is mapped one to one and the colours themselves aren't compared. Mooneye is the 70 acceptance
tests that apply to the DMG, and a pass means the final screen matches.

## What to know before quoting this

- **SameBoy ties with us** on timing. It also ties on SameSuite's sound and hardware
  tests, at 69 out of 69 with the tests for other GBC revisions left out. The
  other emulators aren't listed for SameSuite, because several lack a debug
  register that it reads.
- **gebeh is close on DMG pictures.** Its own repository adds reference pictures from a
  Game Boy Pocket. Counting those as well, it matches 23 and we match 22.
- **"No result" doesn't mean failed.** The GBC picture tests are original Game Boy
  cartridges run on a GBC. binjgb, WasmBoy and GameBoy-Online pick the console
  from the cartridge, so they run them as a DMG. mGBA and SkyEmu still gave their
  DMG pictures when we set them to a GBC, which may be down to our setup.
- **We tuned our renderer on the Mealybug pictures.** That helps our score, so it
  isn't independent evidence.
- **None was tested through its website.** SameBoy, gebeh, Gambatte, mGBA and SkyEmu
  were built from source and run directly. The others, ours included, ran
  their web code in Node.js.
- **SameBoy has a newer version than its web port.** SameBoy 1.0.3 scores 70, 15 and
  16 on the same three suites.
- **Two needed help starting.** Gambatte's GBC run used SameBoy's open boot ROM.
  GameBoy-Online has no boot ROM, so we set its starting palette by hand.
- **These are ten emulators, not all of them.** Others may score higher, and any of
  these may have improved since.
- **Our scores use the consoles' original firmware.** The public version starts with
  our own.
- **Test suites check narrow behaviours.** They don't measure how well a particular
  game plays.

## Versions tested

All were tested on 26 December 2026.

| Emulator | Version |
| --- | --- |
| [SameBoy](https://github.com/LIJI32/SameBoy) | 0.16.6 (`b5cd06a`), as reported by [its web port](https://github.com/max-m/SameBoy) at `19832ef` |
| [gebeh](https://github.com/itytophile/gebeh) | `3caa630` |
| [Gambatte](https://github.com/libretro/gambatte-libretro) | `5ab5012` |
| [binjgb](https://github.com/binji/binjgb) | `666cb0c`, its published WebAssembly |
| [mGBA](https://github.com/libretro/mgba) | `0756cfb` |
| [SkyEmu](https://github.com/skylersaleh/SkyEmu) | `c40cef7` |
| [WasmBoy](https://github.com/torch2424/wasmBoy) | 0.7.1 from npm |
| [Boytacean](https://github.com/joamag/boytacean) | 0.16.1 from npm |
| [GameBoy-Online](https://github.com/taisel/GameBoy-Online) | `47f9f63` |

Our own results in more detail are in the [accuracy scorecard](accuracy-scorecard.md).
