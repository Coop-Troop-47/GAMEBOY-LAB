# GAMEBOY LAB workbench

## Code layout

| Area | Entry point | Responsibility |
| --- | --- | --- |
| Desk | `app/Emulator.jsx` | Connects the session, drawers, physical controls and display |
| Motion | `app/useMotionLock.js`, `app/lib/mover.js`, `app/lib/timeline.js` | Coordinates console actions, advances springs and samples keyframes |
| Session | `app/useSession.js`, `app/usePause.js`, `app/lib/session.js` | The running machine, its state, and why it is paused |
| Cartridge | `app/useCartridge.js`, `app/useCartridgeLoader.js`, `app/useCatalogue.js` | The cartridge's movement, inserting and ejecting, and adding a ROM |
| Adding a ROM | `app/CataloguingOverlay.jsx`, `app/LabelPress.jsx`, `app/lib/assembleCartridge.js`, `app/lib/labelPress.js`, `app/lib/shelveCartridge.js` | Building the cartridge, painting its label and shelving it |
| Console changes | `app/useConsoleChange.js`, `app/useResumeMenu.js` | Switching console or shell colour, and the resume question |
| Saves | `app/useSaveStorage.js`, `app/useSaveCenter.js`, `app/SaveDrawer.jsx` | Automatic saves, then states, `.sav` files and backups |
| Save ring | `app/SaveRing.jsx`, `app/useSaveRing.js`, `app/lib/saveRing.js`, `app/lib/ringPhysics.js` | What the ring holds, and one loop that moves the cartridge, the console and the ring |
| Emulation | `app/lib/gameboy.js` | CPU, memory, hardware events, pixels and audio samples |
| Timing | `app/lib/frameClock.js`, `app/useFrameLoop.js` | Browser timing, catch-up budgets, presentation and diagnostics |
| Boot | `app/lib/bootSequence.js` | Startup source and the first visible frame |
| Start-up firmware | `firmware/`, `app/lib/openBios.js` | Our own DMG and GBC firmware, for builds without the console's |
| Display | `app/useLcd.js`, `app/useConsoleLayout.js` | Renderer lifetime, pixel alignment, console scale and zoom |
| Pictures and clips | `app/CaptureControl.jsx`, `app/lib/capture.js` | The shutter button, clean frames, recording and the saved print |
| Interaction | `app/Handheld.jsx`, `app/GameControls.jsx`, `app/TouchDeck.jsx`, `app/useGameInput.js`, `app/lib/gamepad.js` | Physical controls, keyboard and gamepad mapping, and release |
| Menus | `app/useDrawers.js`, `app/useEscape.js`, `app/Topbar.jsx`, `app/OptionsDrawer.jsx`, `app/EmulationDrawer.jsx` | The one open drawer, menu content and reveal animations |
| Desk sounds | `app/useDeskSounds.js`, `app/lib/deskSounds.js`, `app/lib/soundRecipes.js` | Sounds for drawers, buttons, cartridges and the console |
| Library | `app/useLibrary.js`, `app/LibraryDrawer.jsx` | Browser storage, filtering, sorting and the tray |
| Built-in games | `app/lib/builtInRoms.js`, `vite.config.ts` | Games and covers built in from `SELECT_ROMS/` or the archived file |
| Made-up labels | `app/lib/labels/` | Pixel art for games without a cover |
| Build fixtures | `scripts/cartridges.mjs` | Cartridge selection for the build, tests and benchmarks |

Keep hardware time independent of presentation. Dropping a displayed frame
must still advance audio and CPU state. Only lock commands when an animation
depends on a fixed physical target. Drawer slides and selection highlights can
be interrupted.

## Start-up firmware

The start-up firmware in `app/lib/openBios.js` is our own.

Ours was written from public documentation and from measuring the real start-up.
Neither image contains Nintendo code or a copy of the logo. "Nintendo" is read
from the cartridge's header, as on the console, and checked with a hash. The GBC
wordmark is our own, drawn in `firmware/wordmark.txt`.

| | Compared with the console's firmware |
| --- | --- |
| DMG | Same picture on every frame, same sound, and the game starts on the same clock |
| GBC | Same picture outside the wordmark, same notes, frame count, fade and palettes |
| GBC, game start | Same registers and memory, but some titles start up to 0.6 ms early or late |

The GBC difference comes from looking up the title's colours. The time that
takes depends on the title. Work RAM and high RAM hold different leftovers,
which are random on a console anyway.

After changing `firmware/`, run `npm run build:firmware` with
[RGBDS](https://rgbds.gbdev.io) 1.0 or newer on the path, then
`node --test tests/open-bios.test.mjs`. The `WAIT_` values at the top of each
file set the timing, in machine cycles. Redrawing the wordmark changes how long it
takes to unpack, so `WAIT_LCD` in `cgb.asm` may need adjusting. The test shows
by how much.

## Interface

The grid, paper and neon colour scheme is the default. Wood is optional. The
logo, cartridge shapes, front panels, buttons and idle scene use SVG, CSS and
native pixel drawing. The cartridge covers come from the existing artwork
folder. There is no image-generation step.

When you add a game, `app/lib/artwork.js` looks for its cover online. It finds the
game's proper name in the No-Intro lists that Libretro publishes, first by the ROM's
checksum and then by its file name, and tries every release of that game in Libretro's
box art. After that come Wikipedia's Game Boy articles, Homebrew Hub, and Libretro's
title screens. Only names and titles are sent, never the ROM. The search gives up
after nine seconds. `gameTitles.js` decides when two names mean the same game: a
sequel's number has to match, and a name that fits two games equally finds neither.

A game with no cover gets a pixel art label drawn by `app/lib/labels`. Words in
its title choose the scene, and the ROM's hash settles the colours and layout, so
a game always gets the same label. A DMG label prints in four shades. The title,
the picture and the serial number each keep to their own part of the label. Add
words or scenes in `scenes.js`, and raise the design number in `label.js` when the
drawing changes, so that labels already in a library are drawn again. Labels are
112 dots square, the same grid that the cartridge painting ends on.

The shell dimensions are drawing units. On desktop the screen, controls, grille
and printing sit where they do on the real consoles. I squared up near straight-on
photographs from the [Game Boy hardware database](https://gbhwdb.gekkio.fi/consoles/)
to the case's outline and measured them, to within about 2 units. Phones keep their
own spacing: `SHELLS` in `app/useConsoleLayout.js` has a `real`, an `upright` and a
`wide` form, which is also a class on the console. The `.real` rules in
`app/hardware.css` place the page's buttons, which take the clicks, and
`app/lib/models/` places the ones you see. Move both together: a browser test checks
that they agree. `app/lib/caseShape.js` has the outlines of the two real cases and the
GBC's lens, traced from the same photographs. The shading is stylised.
The small recess below the controls on the original DMG reads PHONES.

The case colours are the ones Nintendo sold: the grey DMG and the seven of 1995,
and the GBC's grape, berry, kiwi, dandelion, teal, atomic purple and clear.
`app/lib/shells.js` lists them and the top of `app/hardware.css` holds their
plastics. A new case needs an entry in both. I matched the tones by eye to photographs from the
[Super Mario Wiki](https://www.mariowiki.com/Game_Boy_Colour) and the
[Game Boy Museum](https://www.gameboymuseum.com/single-post/game-boy-dmg-01-colour-variants).
See-through cases show the parts inside, which every console has.

The upright shell profiles use [Nintendo's dimensions](https://www.nintendo.com/it-it/Assistenza/Console-precedenti/Dati-tecnici-619585.html)
for overall depth. The profiles, controls, recesses and corner radii are visual
estimates from the [DMG left](https://assets.pawnamerica.com/ProductImages/a4e5d4d7-09a7-4b26-bebb-f9cc677e78e8.JPG),
[DMG right](https://www.geekgearstore.com/wp-content/uploads/2025/06/IMG_2597-Copy.jpg),
[Color left](https://assets.pawnamerica.com/ProductImages/baf16f24-8679-44c0-b9f3-2f249596ff01.JPG)
and [Color right](https://assets.pawnamerica.com/ProductImages/051797ef-efba-4933-84db-9b70c33ac741.JPG).
Rear artwork follows [G01085686](https://gbhwdb.gekkio.fi/consoles/dmg/G01085686.html)
and [C10405970](https://gbhwdb.gekkio.fi/consoles/cgb/C10405970.html).
The landscape phone shell is an adaptation with a shallower back.
The [cartridge cross section](https://consolemods.org/wiki/Dimensions_for_Game_Cartridges)
is scaled to the visible width of the shell inside its drawing.

The special editions copy the plastics of the real ones: case, back, buttons and finish.
`app/lib/shellPrints.js` draws what is printed on them, in the same place, size and
colours as on the real console. Plain shapes, flags and patterns are the same. The
badges and brand names on the real ones belong to other people, so each has one of our
own instead, drawn the way the real one is: its line weight, colours, slant and place.
None of them has a character, so `coal`, `hotpink`, `gold` and the rest that had only a
picture are plain. The Australian flag and map are cut from the flag's published
proportions. A print is part of what it sits on: `case` goes with the faceplate and
`lens` with the lens when the console comes apart. `badge` is the piece a sideways phone
shows above the buttons. `app/lib/shellLettering.js` holds the words as outlines, from
the fonts listed in [third-party notices](third-party-notices.md).

`app/fonts/lettering.py` draws the lettering every console has: GAME BOY, COLOR, A, B,
SELECT and START. The letters are our own, built from pen strokes and matched by eye to
the real consoles. It saves them as six small fonts beside it, so run it after a change.
`app/lib/shells.js` supplies the same edition names in every build. I matched the colours and prints to photographs from
the [Game Boy Collection](https://thegameboycollection.com), [Console
Variations](https://consolevariations.com) and [Altar of
Gaming](https://altarofgaming.com). `--back` sets a two-tone case, and `--pad`,
`--cap-a` and `--cap-b` colour the controls. The GAMEBOY LAB edition is our own:
`app/lib/labPaint.js` paints the case as a beaker of layered liquids, with rising bubbles,
glitter and a printed scale. `app/lib/shellPaint.js` runs it from one loop on a hidden
canvas, which the solid console wears, and so does the copy that drops away in a swap. Keep every liquid
dark enough for the cream lettering, at a contrast of 4.5 to 1 or more.

| Model | Shell | Outer lens | Active width | LCD aspect |
| --- | --- | --- | --- | --- |
| DMG | 397 × 652 | 338 × 255 | 215 | 160 × 144 |
| GBC | 358 × 612 | 318 × 282 | 202 | 160 × 144 |

Colours that more than one part shares are named in `app/colours.css`, and the
light and dark themes in `app/globals.css` build on them. Use the name, or add
one when a second part needs the same colour. A colour used once stays beside
the part it paints. Case plastics stay at the top of `app/hardware.css`, and
circuit board colours at `.part-board` in `app/teardown.css`.

Movement curves are named at the top of `app/globals.css`, one for each kind of
object. Share a curve or duration between parts only when no point of the
movement shifts by more than one 60 Hz frame. Keep a separate one when it does.
The D-pad snaps down and springs back. Browsers without `linear()` use the plain
curves.

Anything a hand can interrupt has one owner instead of a curve. `app/lib/mover.js`
keeps the place and speed of an object, and events only change where it is
heading. Never put a CSS transition, keyframes or a second script on the same
property of the same element: when two of them meet, it snaps. The owners are:

- `app/lib/tray.js`: the library tray, its tab and the room the console makes. It
  is pushed, knocks its stop, and keeps its speed when let go mid-pull.
- `app/lib/shelf.js`: every cartridge on the table, on `.cart-body`. The button
  around it stays still, so the pointer never slips off. When searching or sorting
  changes the list, the ones that stay glide from their old spots to their new ones.

A part that has to clear the tray's path first sets `data-tray-wait` on the
workspace, in milliseconds.

Pull the library tab to open or close the tray. A short pull snaps back.
With the slot free, tap a game or drag a cartridge to the console on desktop.
While a game is inserted, hold to replace it. Holding pushes the cartridge in and lights
eight cells on a gauge, which also says whether progress will be lost. The animation carries the selected
label behind the shell to the slot, holds for 90 ms and starts the insertion.
The desktop library handle stays accessible while another drawer is open.
Opening the drawer, changing layout, sorting or switching systems starts
a fresh reveal. Search keeps existing matches steady. Only newly visible
cartridges animate, and scrolling back to a revealed card does not replay it.
Tabletop cartridges rise in a staggered wave and settle at their resting
angles. List rows and menu content use a diagonal sweep of 8px squares,
leaving headers and search controls in place. Hints default to off. Save warnings and errors still appear.

Adding a ROM builds its cartridge while the app looks for the cover. The front
shell is thrown up from below, and the two robotic arms put it together. The left
one catches the shell face down and the right one swings the board in. They change
over for the back, then the left one holds while the right one winds the screw home.
They throw the finished cartridge up between them and catch it with its front to
you. As on a real one, the chips and the screw face the back. The board follows a
photograph of a [DMG-DECN-02](https://gbhwdb.gekkio.fi/cartridges/DMG-ZLE-0/) and
the back a [photograph of a real one](https://remysharp.com/2023/01/04/how-to-quickly-spot-a-fake-game-boy-cartridge).
The board only has the parts named in the game's header: a battery and SRAM if it saves, and
its mapper. Every hand follows the timeline of the part it holds, so the times at the
top of `assembleCartridge.js` can change without anything slipping.

A frame then clamps over the label and a head runs back and forth, turning over
small plates like a flip-dot sign. They go from 14 across, one for each Game Boy
tile, to 112, one for each of its pixels. The first two passes use four greens and
the last two use colour. Any square picture works, whether it was found or made.

A flip-dot sign hangs above it all and says one or two words at a time, such as
ARTWORK FOUND! and PRINTING, or NO ART FOUND and GENERATING. `CatalogueSign.jsx` lists
the words for each part of the scene, and `flipSign.js` turns the dots.

The tray opens and the finished cartridge drops onto its own place. Its neighbours
glide aside and close up again, and the one in the tray takes over as it touches
down. A duplicate bounces off its twin, and a file that is not a game is stamped
with a cross and thrown out. `useCatalogue.js` waits for times set in
`assembleCartridge.js` and `labelPress.js`, so change them there, and for
`shelveCartridge.js` to say that the cartridge is down. Their sounds are scheduled
from the same times.

Removing a game from the list sends one arm in to pull its cartridge out of the row and
carry it off the page (`removeCartridge.js`). Hints stay for as long as they take to read,
counted from when they can be seen, then leave in the squares they came in.

Pointing at a loose cartridge raises it and its nearest neighbours shuffle
aside. A picked-up cartridge hangs from the pointer and swings with its speed.
The slot steadies it and draws it in, and dropping it anywhere else tosses it
back to its spot. On a phone it must be let go inside the outline around the slot. On touch, swipe up to scroll, or hold or pull sideways to
pick one up. When a cartridge seats, straight lines
snap out from the slot, the console's shadow flattens and the desk gives slightly. On the empty screen, the smiling
cartridge follows the pointer and hops while you are holding a game.

Switching between DMG and GBC tips the old console off the desk and drops the
new one in with a bounce. A seated cartridge hops clear and follows with the
usual insertion. On a phone the drawer closes first so the swap is visible.
Screen-only mode switches at once. Motion always plays. There is no
reduced-motion setting, and the system preference is ignored.

Screen-only mode takes the console apart. Two robotic arms clamp on and wrench
it one way and the other, which shakes out six tri-wing screws, two of them from
under the battery door, then slam it
down hard. One hand peels the lens off while the other swings
the faceplate open like a door, which flicks the buttons off their rubber. One slides the LCD clear of its ribbon while the
other unplugs it, then tosses the LCD up. It turns over once while the hands
take turns to lift out the circuit boards and the back shell, then both catch it
and stretch it to full size. On the way back the hands throw the LCD up and
build the inside of the console before it comes down, press the LCD home, plug
the ribbon in and drop the buttons onto their rubber. Then they slam the faceplate
shut over the buttons, set the lens and wring the case tight. Loose parts tumble
over as they fly. It takes 2.9 seconds each way.

A claw carries every part except the small ones, which shake loose. Each closes
one jaw in front of the part and one behind it, with a rubber stop against the
edge. Every part has a depth of its own, and a hand works at the depth of what it
holds, so an arm working inside the console passes under the LCD in the air. The
hands take the sides of a part, or its top edge when there is no room beside it,
as on a phone. `rimAt` in `render/workshop.js` finds that edge on the plate itself,
because ports and switches stand out past it. The DMG has three boards (LCD, main and headphone jack), and the
GBC has one. The main boards turn over as they leave to show their chips. The
LCD stays live and redraws at every size and angle, but the game stands still
and silent until the cartridge is back in. It is held, not paused, so no pause
screen shows.

### Solid consoles

`app/lib/models/` describes every part of both consoles as plain data: a flat outline
with a depth, a turned profile, a bent wire or a mesh, plus any print on its faces.
`app/lib/render/` draws them. Units are those of `caseShape.js`: 4.41 to a millimetre on
the DMG, 4.59 on the GBC. z is 0 at the front face and negative behind it.

| Millimetres behind the front face | DMG | GBC |
|---|---|---|
| Case, front to back | 0 to 32 | 0 to 27.4 |
| Seam between the halves | 15 | 6.5 |
| Screen glass | 3 \* | 2.4 \* |
| Buttons, proud of the face | 2.7 \* | 2.6 \* |
| Board behind the buttons, and its thickness | 9.7 \*, 1.2 | 7.2 \*, 1.0 |
| Main board, and its thickness | 15.9, 1.0 | the same board |
| Headphone socket | 15, on the seam | 9.8 \* |
| Cartridge connector | 16.9 to 25.5 \* | 8.2 to 17.4 \* |
| Batteries | four AA, 14.5 across, 50 long | two AA, the same |

A star marks an estimate. Outside sizes, board thicknesses and batteries are published
figures, and the rest is measured from photographs in the Game Boy hardware database and
[iFixit's teardown](https://www.ifixit.com/Teardown/122657). The sideways phone cases are our own.

- Facing the player at rest, a console has to look like a flat drawing: plain colours, one
  weight of ink, no gloss. Clear plastic is a thin tint, and deep where you look along it: at
  its edges, holes and screw posts (`--deep` in `hardware.css`, `depths` in `models/art.js`). Depth shows only when something moves. `render/camera.js` leans the
  case just enough for its underside to show, and eases that off as it turns.
- Ink is drawn as lines of a fixed width on the outside of each shape, wherever its outline is
  from that angle, and on edges marked as creases. The kinds of edge are listed in
  `render/solids.js`, and the weights in `render/ink.js`. Don't draw outlines into prints.
- The groove round the DMG cuts a notch into its outline, and the ink follows it in and out.
  `onLedge` in `models/solid.js` marks the notch's two short sides for that.
- A button, its rim, its hole, its rubber and its board pad share one centre: the spot its
  layout gives it. `settled` in `consoleBoards.js` moves the pads there from where the board's
  photograph has them, up to a millimetre away. The DMG's A and B are placed from its D-pad
  by the DMGC-IPS-01 replacement board file and the front view of patent USD318884. The same
  file and the patents (USD416291 for the GBC) place the DMG's case screws, posts, power
  switch and DC socket, and the GBC's link port, IR window and cartridge connector.
- While the arms work, `stack` in `render/workshop.js` keeps loose parts apart. `ORDER` lists
  them from the desk up, and each loose part is lifted until all of it is in front of every
  earlier part it overlaps. The view has no perspective, so lifting never shows. A new part
  needs only a place in `ORDER`. `tip` in a pose tumbles a loose part.
- In the closed case the LCD is loose (`LCD_SLACK` in `consoleMoves.js`), and the case's walls
  stop it. The boards rattle by up to `SHAKE.room`, which is all the room they have. The buttons
  fill their holes, so they move with the case.
- A hand stays in front of the parts. Only its rear jaw goes behind the one it takes, once it is
  `NEAR` (`robotArms.js`), and that part is lifted to make room. The LCD slides off its ribbon
  before a hand reaches for it. The clipping tests in `arms.test.mjs` check parts and hands.
- An arm goes over or under the flying LCD only while the two are apart on the page. A grip asks
  for a side, and `sidesOf` in `robotArms.js` picks the nearest moment that is clear. Between
  the LCD and a part under it the hand swings out past the LCD's corners (`away`), so there is
  such a moment and the whole claw is on one side.
- `tests/browser/clipping.mjs` looks through every solid and lists parts that fill the same
  space. It also lists what only looks wrong: a loose button or pad that something hides, and a
  part that appears, vanishes or changes its size on the page, and an arm that jumps to the
  other side of a part it is over, or a claw with one jaw on each side of a part it doesn't hold, or that
  shuts without its part between the jaws. The arms tests use it on both
  consoles and every layout, 20 ms at a time. After any change to a path, run all three.
- Parts come and go over the edge of the page. The ribbon stays on its board. After either move
  the cartridge flies in from above the page (`ARRIVAL_MS` in `seatImpact.js`), then slides home.
- Buttons have the finest line in the console and the same as other parts once loose. A loose
  button's back rim has ink too (`loose` in `render/solids.js`), which fades as it lands.
- The case screws are M2 by 8 mm (`screw` in `models/controls.js`), from the replacement kits of
  Hand Held Legend and ZedLabz. The size of their heads isn't published, so it is a guess. Each
  post is cut to where its screw reaches both halves (`meeting`). They keep their size in the air.
- Prints are painted from SVG once, at the size they are seen. Those facing away wait until
  nothing else is going on, or until they come into view.
- Nothing is drawn unless something changes. The live LCD has its own canvas over the console,
  so playing a game never redraws it. While the console turns, the picture is on its glass.
- The page's own buttons stay in place, unseen, for clicks, touch and screen readers.
- `render/stage.js` holds all of the WebGL 2. Without it, `render/still.js` paints a still console.
- Nothing slow belongs in the first frame of a move. Shaders compile in the background from the
  moment the page starts, and shapes and art wait until they show. While the console rests, `warmUp`
  gets the rest ready in short turns: shapes, art, the ways of blending, and a spare stage for the
  next cartridge scene (`readySpare`). A shell change dresses the next shell during the turn (`expect`).
- `canvas.drawn` says what was drawn last. `tests/browser/drawing.mjs` reads it to find parts.

`app/lib/boardTraces.js` holds the copper on each board as short straight lines. The
routes come from:

- GBC, both sides: [Natalie the Nerd's scans of a bare CGB-CPU-01](https://github.com/nataliethenerd/boardscans).
- DMG main board, both sides: scans of a bare DMG-CPU-06 from the same collection. It is a
  later version of the DMG-CPU-01 drawn here, whose own routes are hidden under its parts.
- DMG screen board and headphone board: photographs of console G01085686, and [iFixit's
  guide to the jack](https://www.ifixit.com/Guide/Game+Boy+Headphone+Jack+Replacement/3375),
  which shows that board lies with its solder to the player.

They were found by following thin light or dark lines in each scan, straightening them to
the nearest 45 degrees and moving them onto the drawing by its holes and pads. No scan is
in the app. Routes no photograph shows are left out: the DMG screen board under its LCD,
and the GBC's small sound board. The sideways phone's button board is made up.

### Phones

`Emulator.jsx` marks the app shell `.phone` on small touch screens and
`.sideways` while one lies on its side. Desktop windows of the same size are not
affected. `app/touch.css` holds the styles for both.

- Sideways, the console uses the wide shells in `useConsoleLayout.js`. They keep
  the same parts and materials, so the cartridge, the model switch and the
  disassembly all work on them.
- In screen-only mode `TouchDeck.jsx` puts the controls on two offcuts of the
  case, under an upright screen or beside a sideways one. They land after the
  arms finish and drop away before the console is rebuilt. Tablets get them too.
  **On-screen controls** under Options turns them off, which gives the space back
  to the screen. The switch only appears on touch screens.
- `GameControls.jsx` treats the D-pad as one touch surface with eight directions
  and a small dead zone, so a thumb can roll without lifting.

### Save states

Click the inserted cartridge to see your saves. It lifts out of the slot, the console
drops away and a ring of cartridges opens around it. The front one is blank and holds
the moment the game stopped at. After it come the saved states, newest first, up to
ten. Drag, flick or scroll to turn the ring, or use the arrows. It stops on one
cartridge at a time, and the front one tilts with the pointer. Tap it to save the
moment or load that state.

The panel below has the rest: overwrite and eject, which you hold, then clearing a
state, and exporting or importing the cartridge's `.sav` file. Press Escape or the
space around the ring to put the cartridge back. A state is checked in a separate
machine before it replaces the game, and a failed battery write keeps the game loaded.

### Sound and pausing

The desk prepares a suspended audio context when idle so opening the audio
device does not interrupt the first insertion. Playback starts on demand.
Browsers that block preparation retry when audio is requested.

Desk sounds are chiptune, built in code from the Game Boy's pulse, wave and noise
voices. There are no recordings and no tunes. Each one is assembled like the mechanism it
stands for: bursts of noise for contacts, a few short unrelated pitches for the part that
was hit, then bounces and rattles. Repeats vary slightly in pitch and loudness. They use a separate audio context because the game's is suspended
while a drawer is open. **Options > Screen & sound** has their switch and volume,
which do not affect the game's sound. The console's own buttons have a separate switch, off
by default, and stay quiet in screen-only mode on a desktop. Each sound follows the movement it belongs
to. Drawer sounds listen for the drawer's own transition and tick at each joint it passes, the arms' motors follow
the speed and height of each hand, and console parts sound when their timeline takes them out
of place or returns them. The colour flip's whoosh follows how fast the console is turning.
Changing an animation's timing moves its sound with it.

Pause lightens a copy of the 160 × 144 frame and draws the caption on that
pixel grid. Both WebGL and the canvas fallback display it without changing
the emulator framebuffer, save previews or LCD persistence history.

### Maintenance notes

- `Emulator.jsx` holds which drawer is open, and `usePause.js` why a game is
  paused. The hooks share `session`, `cartridge`, `pause`, `storage`, `audio` and
  `display` as whole objects. Those are new on every render, so list the members
  you use as dependencies, never the object.
  `Controls.jsx` contains shared settings controls. Keep drawer styling in
  `drawers.css` and library interactions in `LibraryDrawer.jsx`.
- `useMotionLock.js` decides when the desk can accept another action and when
  the game and audio need to stand still. Fullscreen, model, shell and eject
  actions enter through `runChange`. It claims the console before the first
  asynchronous step, including any battery write. For a queued zoom it reads
  the tray spring and current layout animations. On phones it waits for the
  covering drawer to move clear before changing hardware. A cancelled, paused
  or looping drawer effect cannot hold up the queue.
- `lockUntil` tracks each group of model and shell animations until it finishes
  or is cancelled. The model swap and the shell turn use the same completion
  for cleanup. The save ring reports its return directly. Each component still
  owns its own poses and timing.
- `useCartridge.js` owns the slide into the console for new and returning
  games. Await `startInsertion()` for a newly loaded cartridge. The slide
  reports completion through its CSS animation. The duration and the
  contact cue live together in `lib/seatImpact.js`.
- The shelf holds summaries for imported games. Read the bytes with
  `getLibraryRom(id)` when needed. Use `updateShelf` after storing a game
  so the shelf refreshes that entry without scanning the entire library.
- `usePreferences.js` reads and validates stored settings before first paint.
  Add defaults and validation there. `useGameAudio.js` owns playback and
  uses the same rate-adjusted presets for the worklet and fallback.
- Built-in games and covers are plain text blocks at the end of the page. The app
  starts before the browser has read them, so wait for `listBuiltInRoms()` rather
  than reading a block directly.
- `tick()` in `gameboy.js` skips the hardware checks for `quietCycles` clocks,
  which `quietSpan()` works out. Code that changes the divider, timer, LCD, serial
  port, a transfer or the CPU speed must set `quietCycles` to 0.
- The build, library and emulator use the same ROM title and mapper data.
  Keep `gameboy.js` self-contained so the comparison tools can import a
  historical core directly from Git. Preserve the library hash format
  when changing cartridge loading because it identifies existing saves. It samples
  the ROM, so `identifyRom` compares the bytes and gives a second game with the same
  hash a longer ID.

- `app/lib/saveStore.js` owns stored saves. Snapshots and cartridge saves are JSON
  text in IndexedDB, under the same keys older builds used in localStorage. Each
  cartridge save is also written to localStorage first, because that write
  finishes even if the page is closing. On launch, a localStorage record that
  changed since the last visit is copied in, so progress made in an older build
  is kept. Without IndexedDB, everything falls back to localStorage.
- `saveArchive.js` checks a backup before confirmation and again before writing.
  An unreadable save is skipped and named, and any local copy of it stays.
  A game's records must agree on RAM size, including when the ROM is absent.
  `GameBoy.importState` checks the CPU registers, memory and clock for backups,
  resume points and slot loads before copying state into the machine.
- The save menu always holds the game. `useSaveCenter` takes `saveMoment` as it
  opens, and every state saved before it closes is that moment.
- Keep the seated cartridge, library and save ring faces in `app/Cartridge.jsx`.
- While the save ring is out, `app/lib/saveRing.js` is the only thing that moves the
  cartridge and the console. Every part in it is a position and a speed, stepped
  at least 240 times a second in steps cut to fit the frame, and an event only
  changes where a part is heading. That is
  what lets anything interrupt anything, so don't add a CSS transition or a timed
  animation to a part it owns. `app/lib/ringPhysics.js` has the bearing, its notches
  and the ring's order, without the page. The insertion path is independent.
  The cartridge leaves from where the pointer had raised it, so its place in the
  slot is measured without the hover. The cartridge holding the current moment
  is blank, with a back shell in its own colour, until it is saved.
- `app/useShelf.js` handles pointers for the loose cartridges outside React.
  `app/lib/heldCartridge.js` is the swinging copy in the hand,
  `app/lib/shelf.js` moves everything on the table and `app/lib/seatImpact.js` plays the
  landing. The insertion flight starts from the held position and angle.
- `app/lib/consoleSwap.js` copies the outgoing shell just before the model
  changes, because React replaces it in place. The copy lives beside the rig
  and is removed when the last movement ends.
- `app/lib/shellSpin.js` flips the console over when its colour changes, and
  `app/useShellColour.js` keeps the old case on until it is out of sight. The
  spin and `app/lib/volumeDial.js` share the poses, shadow, playback and cleanup in
  `app/lib/render/turn.js`. The [DMG close-up](https://i.ebayimg.com/images/g/zNAAAOSwRgBkQfL1/s-l1600.jpg)
  shows the three marks over the headphone jack and where the speaker slots
  bend.
  The shoulder of the battery door follows the rear profile and case outline
  at each height. The dial hand measures its target once in the contact pose.
  `app/useVolumeDial.js` reserves the rig through the motion lock while the
  game continues. Only the final mute choice needs a return stroke.
- `app/lib/render/workshop.js` splits the solid console into pieces and draws them and
  the arms as one scene over the page. `app/lib/consoleMoves.js` holds their movement and
  sounds in both directions, and `app/lib/consoleParts.js` adds the cartridge.
  `app/lib/robotArms.js` solves the arms from grips that follow those same
  steps, so change a part's movement and the hand holding it follows. The rear
  jaw goes right behind whatever the hand holds. The live LCD stays on the page, under
  the scene, and shows through a hole cut in it.
  `app/lib/consoleBoards.js` draws what is printed on the boards from
  photographs of real DMG and GBC hardware, linked in the file, and
  `app/teardown.css` colours it. No real console is shaped like the sideways phone
  shell, so there the contacts sit on a wider board with the real mainboard behind it.
- Keep case plastics and where the page's buttons sit in `app/hardware.css`.
- `app/lib/stateCodec.js` stores byte buffers, including zero-length RAM, and
  16-bit sprite stalls. Existing numeric-key stall records are still readable.
  The core checks required memory sizes before restoring registers.
- `app/lib/audioOutput.js` holds the worklet and fallback ring writer.
  `app/lib/screenScenes.js` draws the native LCD overlays. Test both the
  persisted JSON round trip and the in-memory state when changing the core.

## Reproduction

You need Node.js 22.13 or newer. From the project root, `npm ci` then `npm run build`
makes `dist/gbc-lab.html`, and `npm run dev` starts live development.

Loose cartridges in `SELECT_ROMS/` are used
as the complete library when present. Otherwise the builder reads literal
cartridge fields from the archived HTML without running its scripts.
The build, benchmarks and tests share the same cartridge source. The browser tests open the built file offline in Chromium.

`tests/*.test.mjs` covers the core, the storage and the other modules. `tests/browser/`
covers everything a player sees and does, with one file per part of the desk and
shared steps in `helpers.mjs`. Prefer a browser test to matching source text, so
code can move or be renamed without breaking a test. Most of these tests use tiny
made-up games from `makeCart()`, so they run on the public version too.

- `CHROME_PATH=/path/to/chrome` uses a browser you already have.
- `CPU_SLOWDOWN=6` slows the page down, to find tests or features that only work
  on a fast computer.

Run lint and both sets of tests before merging. GitHub can run them too, from the
**Run workflow** button on the Actions page (`.github/workflows/checks.yml`).

```sh
npm ci
npm run lint
npm test
npx playwright-core install chromium --only-shell
npm run test:browser
npm run compare:core -- --baseline-ref HEAD
npm run benchmark:core -- --baseline-ref HEAD --trials 5 --warmup 180 --frames 1200 \
  'SELECT_ROMS/Tetris (World) (Rev 1).gb' \
  'SELECT_ROMS/Tetris DX (World) (SGB Enhanced) (GB Compatible).gbc' \
  'SELECT_ROMS/Super Mario Land (World) (Rev 1).gb' \
  'SELECT_ROMS/Shantae (USA).gbc'
```

With the Mealybug checkout and its compiled tests in `$MEALYBUG/build`, run
the following. Replace `--embedded-boot` with `--no-boot` to skip the start-up. These
commands report failures while any reference cases still differ. The latest results are
in the [accuracy scorecard](accuracy-scorecard.md).

```sh
npm run test:mealybug -- --roms "$MEALYBUG/build" --expected "$MEALYBUG/expected/DMG-blob" --model dmg --embedded-boot
npm run test:mealybug -- --roms "$MEALYBUG/build" --expected "$MEALYBUG/expected/CPU CGB D" --model cgb --embedded-boot
```

