; GAMEBOY LAB start-up firmware for the Game Boy (DMG).
;
; Written from public hardware documentation and from measuring what the
; console shows, plays and leaves behind. It holds no Nintendo code and no copy
; of the Nintendo logo: the logo on screen comes from the inserted cartridge.

INCLUDE "common.inc"

DEF SCROLL_START EQU 100
DEF LOGO_HASH    EQU $80ed

; Fixed waits, tuned so that each step lands on the same clock as the console.
DEF WAIT_LCD    EQU 1971
DEF WAIT_NOTE   EQU 108
DEF WAIT_CHECK  EQU 230

SECTION "Firmware", ROM0[$0000]
Start:
    ld sp, $fffe
    ld hl, $8000
    xor a
.clear
    ld [hl+], a
    bit 5, h
    jr z, .clear
    inc a
    ldh [rIE], a                ; only VBlank wakes the CPU, IME stays off

    ld a, $80
    ldh [rNR52], a
    ldh [rNR11], a
    ld a, $f3
    ldh [rNR12], a
    ldh [rNR51], a
    ld a, $77
    ldh [rNR50], a
    ld a, $fc
    ldh [rBGP], a

; Enlarge the cartridge's logo. Each header nibble is one row of four pixels,
; and every pixel becomes a 2x2 block.
    ld de, HEADER_LOGO
    ld hl, $8010
.logo
    ld a, [de]
    inc de
    call DrawNibble
    call DrawNibble
    ld a, e
    cp LOW(HEADER_TITLE)
    jr nz, .logo

    ld de, Registered
.registered
    ld a, [de]
    inc de
    ld [hl+], a
    inc hl
    ld a, e
    cp LOW(Registered.end)
    jr nz, .registered

; Tiles 1-12 and 13-24 on two rows, with the (R) after the top row.
    ld hl, $9904
    ld a, 1
.map
    ld [hl+], a
    inc a
    cp 13
    jr nz, .sameRow
    ld [hl], 25
    ld l, $24
.sameRow
    cp 25
    jr nz, .map

    wait_long WAIT_LCD
    ld a, SCROLL_START
    ldh [rSCY], a
    ld d, a
    ld a, $91
    ldh [rLCDC], a

; The logo drops one line at a time, after three frames and then two.
    ld e, 132                   ; steps left
.step
    ld b, 2
    bit 0, e
    jr nz, .frames
    inc b
.frames
    ldh a, [rIF]
    and $fe                     ; keep any other request for the game
    ldh [rIF], a
    halt
    nop
    dec b
    jr nz, .frames

    ld a, d
    and a
    jr z, .landed
    dec d
    ld b, $83
    ld a, d
    cp 2
    jr z, .note
    ld b, $c1
    and a
    jr nz, .scroll
    jr @+2                      ; 5 cycles, to keep both notes on the clock
    nop
    nop
.note
    wait_cycles WAIT_NOTE
    ld a, b
    ldh [rNR13], a
    ld a, $87
    ldh [rNR14], a
.scroll
    ld a, d
    ldh [rSCY], a
.landed
    dec e
    jr nz, .step

; Lock up unless the header holds the logo and a matching checksum. The logo is
; recognised by a hash, so the firmware does not need its own copy.
    wait_cycles WAIT_CHECK
    ld hl, HEADER_LOGO
    ld c, b                     ; B, D and E are zero here
.hash
    ld a, b
    rlca
    xor [hl]
    ld b, a
    add c
    ld c, a
    inc l
    ld a, l
    cp LOW(HEADER_TITLE)
    jr nz, .hash
    ld a, b
    cp HIGH(LOGO_HASH)
.badLogo
    jr nz, .badLogo
    ld a, c
    cp LOW(LOGO_HASH)
    jr nz, .badLogo

    ld a, 25                    ; the checksum's own bias, and the byte count
    ld b, a
.sum
    add [hl]
    inc l
    dec b
    jr nz, .sum
    ld c, $13
    ld e, $d8
    add [hl]                    ; leaves the flags a game finds at start-up
.badChecksum
    jr nz, .badChecksum
    ld a, d
    ldh [rIE], a
    ld a, 1
    jr Finish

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

Registered:
    INCLUDE "registered.inc"
.end

SECTION "Finish", ROM0[$00fe]
Finish:
    ldh [rBANK], a              ; the cartridge takes over at $0100
