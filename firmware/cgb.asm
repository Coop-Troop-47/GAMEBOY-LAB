; GAMEBOY LAB start-up firmware for the Game Boy Color.
;
; Written from public hardware documentation and from measuring what the
; console shows, plays and leaves behind. It holds no Nintendo code, logo or
; start-up artwork: the wordmark is original, and the small logo under it comes
; from the inserted cartridge.
;
; The whole sequence runs on a count of video frames, kept in D. All times
; below are in frames from the moment the screen turns on.

INCLUDE "common.inc"

DEF LOGO_HASH     EQU $0a91     ; hash of the logo's top half, all the GBC checks
DEF FRAME_LOGO    EQU 25        ; the cartridge's logo appears
DEF FRAME_SWEEP   EQU 44        ; colour starts to cross the wordmark
DEF SWEEP_FRAMES  EQU 60
DEF FRAME_NOTE_1  EQU 82
DEF FRAME_NOTE_2  EQU 86
DEF FRAME_FADE    EQU 136       ; earliest start of the fade to white
DEF CHOICE_FRAMES EQU 61        ; a palette choice stays up at least this long
DEF FADE_FRAMES   EQU 38

; Fixed waits, tuned so that each step lands on the same clock as the console.
DEF WAIT_LICENSED EQU 9
DEF WAIT_LCD      EQU 26887
DEF WAIT_NOTE     EQU 676
DEF WAIT_GAME_CGB EQU 7
DEF WAIT_GAME_DMG EQU 178

DEF VRAM_WORDMARK EQU $8080     ; tile 8 onwards, second bank
DEF WORDMARK_COLUMNS EQU 16
DEF MAP_WORDMARK  EQU $98c2     ; row 6, column 2
DEF MAP_LOGO      EQU $99a7     ; row 13, column 7

SECTION "Work RAM", WRAMX[$d000], BANK[2]
wZeros:     ds $800
wPalettes:  ds 64

SECTION "High RAM", HRAM[$ff80]
hLogo:      ds 48
hTitleSum:  ds 1                ; what the game receives in B
hPalette:   ds 1                ; automatic choice, bit 7 asks for the logo map
hChoice:    ds 1                ; player's choice, or $ff
hButtons:   ds 1                ; buttons held at the last look
hFadeFrame: ds 1

SECTION "Firmware", ROM0[$0000]
Start:
    ld sp, $fffe
    ld a, 2
    ldh [rSVBK], a
    ld a, $fc
    ldh [rBGP], a

    ld a, $80
    ldh [rNR52], a
    ldh [rNR11], a
    ld a, $f3
    ldh [rNR12], a
    ldh [rNR51], a
    ld a, $77
    ldh [rNR50], a

    ld hl, rWAVE                ; $00, $ff, $00, $ff...
    xor a
.wave
    ld [hl+], a
    cpl
    bit 6, l
    jr z, .wave

    ld hl, wZeros
.clearWork
    ld [hl+], a
    bit 3, h
    jr z, .clearWork
    call ClearVRAM

; Keep the cartridge's logo in high RAM, and check that copy later.
    ld hl, HEADER_LOGO
    ld c, LOW(hLogo)
.copyLogo
    ld a, [hl+]
    ldh [c], a
    inc c
    ld a, l
    cp LOW(HEADER_TITLE)
    jr nz, .copyLogo

; Games written for the DMG expect to find its enlarged logo in video memory.
    ld de, hLogo
    ld hl, $8010
.enlarge
    ld a, [de]
    inc de
    call DrawNibble
    call DrawNibble
    ld a, e
    cp LOW(hLogo) + 48
    jr nz, .enlarge
    call DrawRegistered

; The wordmark's tiles, numbered along each row.
    ld hl, MAP_WORDMARK
    ld a, LOW(VRAM_WORDMARK >> 4)
.mapRow
    ld b, WORDMARK_COLUMNS
.mapTile
    ld [hl+], a
    inc a
    dec b
    jr nz, .mapTile
    ld de, 32 - WORDMARK_COLUMNS
    add hl, de
    cp LOW(VRAM_WORDMARK >> 4) + 3 * WORDMARK_COLUMNS
    jr nz, .mapRow

    ld a, 1
    ldh [rVBK], a
    call ClearVRAM

    ld hl, VRAM_WORDMARK
    ld de, Wordmark
.wordmarkTile
    ld a, [de]
    inc de
    ld c, a                     ; a set bit repeats the line above
    ld b, 8
    xor a
.wordmarkLine
    sla c
    jr c, .repeat
    ld a, [de]
    inc de
.repeat
    ld [hl+], a
    inc hl                      ; colour 1 only
    dec b
    jr nz, .wordmarkLine
    ld a, h
    cp HIGH(VRAM_WORDMARK + 3 * 16 * 16)
    jr nz, .wordmarkTile
    bit 7, l
    jr z, .wordmarkTile
    jp Prepare

; Widen the top nibble of A to a full row and write it twice. Returns with the
; other nibble on top.
DrawNibble:
    ld b, 4
.pixel
    rlca
    rl c
    rrca
    rl c
    rlca
    dec b
    jr nz, .pixel
    ld b, a
    ld a, c
    ld [hl+], a
    inc hl
    ld [hl+], a
    inc hl
    ld a, b
    ret

ClearVRAM:
    ld hl, $8000
    xor a
.loop
    ld [hl+], a
    bit 5, h
    jr z, .loop
    ret

; Wait for the next VBlank and count it.
NextFrame:
    ldh a, [rIF]
    and $fe                     ; keep any other request for the game
    ldh [rIF], a
    halt
    nop
    inc d
    ret

; Copy the working palettes to the background palettes.
LoadPalettes:
    ld hl, wPalettes
    ld a, $80
    ldh [rBGPI], a
    ld bc, 64 << 8 | LOW(rBGPI + 1)
.loop
    ld a, [hl+]
    ldh [c], a
    dec b
    jr nz, .loop
    ret

DrawRegistered:
    ld de, Registered
.loop
    ld a, [de]
    inc de
    ld [hl+], a
    inc hl
    ld a, e
    cp LOW(Registered.end)
    jr nz, .loop
    ret

; Start a VRAM transfer from the five bytes at HL.
CopyBlocks:
    ld bc, 5 << 8 | LOW(rHDMA1)
.loop
    ld a, [hl+]
    ldh [c], a
    inc c
    dec b
    jr nz, .loop
    ret

SECTION "Finish", ROM0[$00fe]
Finish:
    ldh [rBANK], a              ; the cartridge takes over at $0100

SECTION "Firmware 2", ROM0[$0200]

INCLUDE "palettes.inc"

Wordmark:
    INCLUDE "wordmark.inc"
.end

Registered:
    INCLUDE "registered.inc"
.end

; The first colour painted across the wordmark is palette 5, the last one 1.
SweepColours:
    dw $7fff, $7c00, $03e0, $7c1f, $001f, $03ff, $0000, $0000
.end

ClearMaps:                      ; source, destination, blocks - 1
    db HIGH(wZeros), 0, $98, $a0, 18
ClearTiles:
    db HIGH(wZeros), 0, $80, $00, 64

Prepare:
; The cartridge's logo at its real size, as six tiles. HL is at tile $38.
    ld de, hLogo
.smallTile
    call DrawHalfTile
    ld a, e
    add 24 - 4
    ld e, a
    call DrawHalfTile
    ld a, e
    sub 24
    ld e, a
    cp LOW(hLogo) + 24
    jr nz, .smallTile
    inc hl
    call DrawRegistered

; Rows 6 to 13 take their tiles from the second bank, in palette 0.
    ld hl, MAP_WORDMARK
    ld c, 8
.attributeRow
    ld b, WORDMARK_COLUMNS
    ld a, 8
.attribute
    ld [hl+], a
    dec b
    jr nz, .attribute
    ld de, 32 - WORDMARK_COLUMNS
    add hl, de
    dec c
    jr nz, .attributeRow
    xor a
    ldh [rVBK], a

; Each palette is white, a colour for the wordmark, one for the cartridge's
; logo, and black.
    ld hl, wPalettes
    ld de, SweepColours
.palette
    ld a, $ff
    ld [hl+], a
    ld a, $7f
    ld [hl+], a
    ld a, [de]
    inc de
    ld [hl+], a
    ld a, [de]
    inc de
    ld [hl+], a
    xor a
    ld b, 4
.black
    ld [hl+], a
    dec b
    jr nz, .black
    ld a, e
    cp LOW(SweepColours.end)
    jr nz, .palette

    ld a, $80                   ; the console clears this one byte and no more
    ldh [rOBPI], a
    xor a
    ldh [rOBPD], a
    ldh [hButtons], a
    ld d, a                     ; frame 0
    dec a
    ldh [hChoice], a
    ld a, FRAME_FADE
    ldh [hFadeFrame], a
    ld a, 1
    ldh [rIE], a                ; only VBlank wakes the CPU, IME stays off
    call LoadPalettes
    call ChoosePalette

    wait_long WAIT_LCD
    ld a, $91
    ldh [rLCDC], a

Animate:
    call NextFrame
    bit 0, d
    jr z, .even
    call LoadPalettes
    ld a, d
    cp FRAME_LOGO
    call z, ShowLogo
    ld a, [HEADER_CGB]
    bit 7, a
    call z, ReadButtons
    jr .next
.firstNote                      ; a detour that keeps both notes on the clock
    jr .note
.even
    ld a, d
    ld b, $83
    cp FRAME_NOTE_1
    jr z, .firstNote
    ld b, $c1
    cp FRAME_NOTE_2
    jr nz, .sweep
.note
    wait_cycles WAIT_NOTE
    ld a, b
    ldh [rNR13], a
    ld a, $87
    ldh [rNR14], a
.sweep
    ld a, d
    sub FRAME_SWEEP
    cp SWEEP_FRAMES
    call c, SweepColour
.next
    ldh a, [hFadeFrame]
    cp d
    jr nz, Animate

    call CheckCartridge
    ld b, FADE_FRAMES
.fade
    push bc
    call FadePalettes
    call NextFrame
    call LoadPalettes
    pop bc
    dec b
    jr nz, .fade

; Leave video memory with only the enlarged logo's tiles in it.
    call NextFrame
    ld a, 1
    ldh [rVBK], a
    ld hl, ClearMaps
    call CopyBlocks
    call CopyBlocks             ; ClearTiles
    xor a
    ldh [rVBK], a
    ld hl, ClearMaps
    call CopyBlocks

    ld a, [HEADER_CGB]
    bit 7, a
    jr z, StartMonochrome
    ld de, $fe56                ; NextFrame makes this $ff56
    ld hl, $000d
    ld b, 0
    call NextFrame
    ld a, [HEADER_CGB]
    ldh [rKEY0], a
    wait_cycles WAIT_GAME_CGB
    jr StartGame

StartMonochrome:
    call NextFrame
    ld a, 4
    ldh [rKEY0], a
    ld a, 1
    ldh [rOPRI], a
    ldh a, [hPalette]
    bit 7, a
    push af
    call nz, MapLargeLogo
    ldh a, [hChoice]
    ld e, a
    inc a
    jr nz, .chosen
    pop af
    push af
    and $7f
    ld e, a
    add a
    add e
    ld e, a
.chosen
    ld d, HIGH(Combinations)
    ld a, e
    add LOW(Combinations)
    ld e, a
    jr nc, .samePage
    inc d
.samePage
    ld a, $80
    ldh [rOBPI], a
    ld c, LOW(rOBPD)
    call LoadColours
    call LoadColours
    ld a, $80
    ldh [rBGPI], a
    ld c, LOW(rBGPI + 1)
    call LoadColours
    wait_cycles WAIT_GAME_DMG
    ldh a, [hTitleSum]
    ld b, a
    ld de, $0008
    pop af
    ld hl, $007c
    jr z, StartGame
    ld hl, $991a
StartGame:
    xor a
    ld c, a
    ldh [rIE], a
    ldh [rSVBK], a
    ld a, $11
    jp Finish

; Copy one four-colour palette to the port in C. DE points to its offset.
LoadColours:
    ld a, [de]
    inc de
    ld hl, Colours
    add l
    ld l, a
    jr nc, .samePage
    inc h
.samePage
    ld b, 8
.loop
    ld a, [hl+]
    ldh [c], a
    dec b
    jr nz, .loop
    ret

ShowLogo:
    ld hl, MAP_LOGO
    ld a, LOW(VRAM_WORDMARK >> 4) + 3 * WORDMARK_COLUMNS
    ld b, 7
.loop
    ld [hl+], a
    inc a
    dec b
    jr nz, .loop
    ret

; Colour front E starts on the left and moves one column right every two
; frames. Each of the five colours follows three columns behind the last.
SweepColour:
    rrca
    ld e, a
    ld a, 1
    ldh [rVBK], a
    ld c, 8 + 5
.colour
    ld a, e
    sub 2
    cp WORDMARK_COLUMNS
    jr nc, .outside
    add LOW(MAP_WORDMARK)
    ld l, a
    ld h, HIGH(MAP_WORDMARK)
    ld [hl], c
    set 5, l
    ld [hl], c
    ld a, l
    add 32
    ld l, a
    jr nc, .samePage
    inc h
.samePage
    ld [hl], c
.outside
    ld a, e
    sub 3
    ld e, a
    jr c, .done
    dec c
    ld a, c
    cp 8                        ; palette 0 is not painted
    jr nz, .colour
.done
    xor a
    ldh [rVBK], a
    ret

; Let the player pick a palette by pressing a direction, alone or with A or B.
ReadButtons:
    ld c, LOW(rJOYP)
    ld a, $20
    ldh [c], a
    ldh a, [c]
    ldh a, [c]
    cpl
    and $0f
    swap a
    ld b, a
    ld a, $10
    ldh [c], a
    ldh a, [c]
    ldh a, [c]
    cpl
    and $0f
    or b
    ld b, a
    ld a, $30
    ldh [c], a

    ldh a, [hButtons]
    cpl
    and b
    ld a, b
    ldh [hButtons], a
    ret z                       ; nothing newly pressed

    ld hl, Choices
.find
    ld a, [hl+]
    and a
    ret z
    cp b
    jr z, .found
    ld a, l
    add 5
    ld l, a
    jr nc, .find
    inc h
    jr .find
.found
    ld a, [hl+]
    ldh [hChoice], a

; Tint the screen: the first colour replaces white everywhere, the second one
; replaces blue.
    ld a, [hl+]
    ld c, a
    ld a, [hl+]
    ld b, a
    push hl
    ld hl, wPalettes
    call .store
    dec hl
    dec hl
    ld a, 8
.white
    push af
    call .store
    ld a, l
    add 6
    ld l, a
    pop af
    dec a
    jr nz, .white
    ld hl, wPalettes + 2
    call .store
    pop hl
    ld a, [hl+]
    ld c, a
    ld b, [hl]
    ld hl, wPalettes + 4
    call .store
    ld hl, wPalettes + 8 + 2
    call .store

    ldh a, [hFadeFrame]
    ld b, a
    ld a, d
    add CHOICE_FRAMES
    cp b
    ret c
    ldh [hFadeFrame], a
    ret

.store
    ld a, c
    ld [hl+], a
    ld a, b
    ld [hl+], a
    ret

; Lock up unless the header holds the logo and a matching checksum. The logo is
; recognised by a hash, so the firmware does not need its own copy.
CheckCartridge:
    ld hl, hLogo
    ld bc, 0
.hash
    ld a, b
    rlca
    xor [hl]
    ld b, a
    add c
    ld c, a
    inc l
    ld a, l
    cp LOW(hLogo) + 24
    jr nz, .hash
    ld a, b
    cp HIGH(LOGO_HASH)
.locked
    jr nz, .locked
    ld a, c
    cp LOW(LOGO_HASH)
    jr nz, .locked
    ld hl, HEADER_TITLE
    ld a, 25
    ld b, a
.sum
    add [hl]
    inc l
    dec b
    jr nz, .sum
    add [hl]
    jr nz, .locked
    ret

; Move every colour one step closer to white.
FadePalettes:
    ld hl, wPalettes
.colour
    ld a, [hl+]
    ld c, a
    ld a, [hl-]
    ld b, a
    and $7c
    cp $7c
    jr z, .blueDone
    ld a, b
    add $04
    ld b, a
.blueDone
    ld a, b
    and $03
    cp $03
    ld a, c
    jr nz, .green
    cp $e0
    jr nc, .greenDone
.green
    add $20
    ld c, a
    jr nc, .greenDone
    inc b
.greenDone
    ld a, c
    and $1f
    cp $1f
    jr z, .redDone
    inc c
.redDone
    ld a, c
    ld [hl+], a
    ld a, b
    ld [hl+], a
    ld a, l
    cp LOW(wPalettes + 64)
    jr nz, .colour
    ret

; Some games animate the DMG's logo, so they need its tile map too.
MapLargeLogo:
    ld hl, $9904
    ld a, 1
.tile
    ld [hl+], a
    inc a
    cp 13
    jr nz, .sameRow
    ld [hl], 25
    ld l, $24
.sameRow
    cp 25
    jr nz, .tile
    ret

; Join two 4x4 blocks of the header's logo into the four rows of a half tile.
; DE points to the left block. Returns with DE four bytes on.
DrawHalfTile:
    call .twoRows
    inc de
    call .twoRows
    inc de
    inc de
    inc de
    ret
.twoRows
    ld a, [de]
    and $f0
    ld c, a
    inc de
    inc de
    ld a, [de]
    swap a
    and $0f
    or c
    inc hl                      ; colour 2 only
    ld [hl+], a
    ld a, [de]
    and $0f
    ld c, a
    dec de
    dec de
    ld a, [de]
    swap a
    and $f0
    or c
    inc hl                      ; colour 2 only
    ld [hl+], a
    ret

; Pick the colours for a DMG game from its title, as described in Pan Docs.
; Only Nintendo's own licensee code is looked up.
ChoosePalette:
    xor a
    ldh [hTitleSum], a
    ldh [hPalette], a
    ld a, [HEADER_OLD_LICENSEE]
    cp $33
    jr nz, .oldCode
    ld a, [HEADER_LICENSEE]
    cp '0'
    ret nz
    ld a, [HEADER_LICENSEE + 1]
    sub '0'
.checkCode
    dec a
    ret nz

    wait_cycles WAIT_LICENSED
    ld hl, HEADER_TITLE
    ld bc, 16 << 8
.sum
    ld a, [hl+]
    add c
    ld c, a
    dec b
    jr nz, .sum
    ldh [hTitleSum], a

    ld hl, TitleSums
    ld b, TitleSums.end - TitleSums
.search
    ld a, [hl+]
    cp c
    jr z, .match
.again
    nop
    dec b
    jr nz, .search
    ret

.oldCode                        ; a detour that keeps both codes on the clock
    nop
    nop
    jr .checkCode

; Sums shared by several games are told apart by the title's fourth letter.
.match
    ld a, l
    sub LOW(TitleSums.shared) + 1
    jr c, .unique
    push hl
    add LOW(FourthLetters)
    ld l, a
    ld a, [HEADER_TITLE + 3]
    cp [hl]
    pop hl
    jr nz, .again
.unique
    ld a, l
    add TitlePalettes - TitleSums - 1
    ld l, a
    ld a, [hl]
    ldh [hPalette], a
    ret

End:
    ASSERT End <= $0900
    ds $0900 - End
