<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/hero-dark.png">
  <img src="docs/images/readme/hero-light.png" alt="A Game Boy console on the GAMEBOY LAB desk, beside the open cartridge library">
</picture>

# GAMEBOY LAB

**The most accurate web-based Game Boy emulator\***

### [Download](https://github.com/Coop-Troop-47/GAMEBOY-LAB/releases/latest)

<sub>\* Best overall of the ten web emulators we tested in December 2026. [See the results](docs/web-emulator-comparison.md).</sub>

</div>

GAMEBOY LAB is a Game Boy and Game Boy Color emulator built around the hardware itself.
Your games are cartridges on a shelf, and you play them by picking one up and putting it
in the console. The whole app is a single HTML file that runs in your browser, with or
without an internet connection.

![Dragging a cartridge from the library into the console](docs/images/readme/cartridge.gif)

## The library

Every ROM you add becomes a physical cartridge. A pair of robotic arms fits the circuit
board, screws the shell together and sends it off to have its label painted. Cover art is
looked up online, and anything without a cover gets an original pixel art label instead.

![Robotic arms building a cartridge, which is painted and dropped into the library](docs/images/readme/add-game.gif)

Finished cartridges live in a tray that slides out from the side of the desk. You can drag
one across to the console yourself, or click it and let it make its own way there.

![The library tray being pulled out and pushed back](docs/images/readme/library-tray.gif)

## The consoles

Both the original Game Boy and the Game Boy Color are here, and you can swap between them
whenever you like. Color-only games bring out the right console automatically, although you
can switch that off to see how they behave on the older one.

![The DMG leaving the desk and the GBC landing in its place](docs/images/readme/console-swap.gif)

Between them they come in 41 finishes. Fifteen are standard colours, and the other 26 are
special editions, many with artwork inspired by the originals. The translucent shells show the
circuit board underneath.

![A Game Boy Color flipping through four different cases](docs/images/readme/shell-colours.gif)

Going full screen is a bigger job than usual. The arms open the case, disconnect the ribbon
cable and lift the display out so it can fill your screen, then reassemble everything when
you're done. The parts inside are drawn from photos of real boards.

![Two robotic arms taking a Game Boy apart](docs/images/readme/take-apart.gif)

## Save states

Click the cartridge while it's in the console and your save states swing out around it in a
ring, each one a cartridge with a picture of the moment it holds. Spin through them and pick
one to load. There's room for ten per game, and if you simply stop playing, you can carry on
from the same spot next time.

![A ring of cartridges turning, each with a picture of a saved moment on its back](docs/images/readme/save-states.gif)

In-game saves are kept automatically in your browser. To move them to another browser or
device, use **Download saves** and **Restore backup** under **Options → System**. Restoring
replaces the saves already there. You can also import and export standard `.sav` files to use
with other emulators.

## On your phone

The controls are laid out for touch in either direction, and turning your phone sideways
gives you a wide console with the screen in the middle.

![The wide console on a sideways phone](docs/images/readme/phone.png)

## Getting started

Download `gbc-lab.html` from the
[latest release](https://github.com/Coop-Troop-47/GAMEBOY-LAB/releases/latest) and open it in
your browser. The library starts out empty, so press **Add ROM** and choose a `.gb` or `.gbc`
file. [Homebrew Hub](https://hh.gbdev.io/) has a large collection of free games if you'd like
something new to play.

The application is built predominantly for Chromium browsers, such as Chrome and Edge. Some
things may look or behave differently in others, including Safari on iPhone.

| Game Boy | Keyboard | Gamepad |
| --- | --- | --- |
| D-pad | Arrow keys | D-pad or left stick |
| A | `X` | Right or top button |
| B | `Z` | Bottom or left button |
| Start | `Enter` | Right centre button |
| Select | Left `Shift` | Left centre button |

Keyboard controls can be changed under **Options → Controls**. The camera button in the top
bar saves a screenshot, and holding it records a clip with sound.

Cartridges with unusual hardware aren't supported yet, which rules out a handful of titles
such as Kirby Tilt 'n' Tumble and the Game Boy Camera. The app will let you know if you add
one.

---

<sub>

[Release notes](release/v4.0.0.md) · [Accuracy](docs/accuracy-scorecard.md) · [For developers](docs/workbench.md) · [Licence](LICENSE.md) · [Third-party notices](docs/third-party-notices.md)

GAMEBOY LAB is a fan project by Cooper Matthews and is not affiliated with Nintendo. Games,
names and artwork shown in the pictures belong to their owners.

</sub>
