; Shared definitions for the GAMEBOY LAB boot firmware.

DEF rJOYP EQU $ff00
DEF rIF   EQU $ff0f
DEF rNR11 EQU $ff11
DEF rNR12 EQU $ff12
DEF rNR13 EQU $ff13
DEF rNR14 EQU $ff14
DEF rNR50 EQU $ff24
DEF rNR51 EQU $ff25
DEF rNR52 EQU $ff26
DEF rWAVE EQU $ff30
DEF rLCDC EQU $ff40
DEF rSCY  EQU $ff42
DEF rBGP  EQU $ff47
DEF rKEY0 EQU $ff4c
DEF rVBK  EQU $ff4f
DEF rBANK EQU $ff50
DEF rHDMA1 EQU $ff51
DEF rBGPI EQU $ff68
DEF rOBPI EQU $ff6a
DEF rOBPD EQU $ff6b
DEF rOPRI EQU $ff6c
DEF rSVBK EQU $ff70
DEF rIE   EQU $ffff

DEF HEADER_LOGO     EQU $0104
DEF HEADER_TITLE    EQU $0134
DEF HEADER_CGB      EQU $0143
DEF HEADER_LICENSEE EQU $0144
DEF HEADER_OLD_LICENSEE EQU $014b
DEF HEADER_CHECKSUM EQU $014d

; Spend an exact number of machine cycles. Clobbers A and the flags.
MACRO wait_cycles
    IF (\1) >= 5
        DEF WAIT_LOOPS = ((\1) - 1) / 4
        IF WAIT_LOOPS > 256
            FAIL "wait_cycles is too long"
        ENDC
        ld a, LOW(WAIT_LOOPS)
        dec a
        jr nz, @-1
        DEF WAIT_REST = (\1) - 1 - 4 * WAIT_LOOPS
    ELSE
        DEF WAIT_REST = \1
    ENDC
    REPT WAIT_REST
        nop
    ENDR
ENDM

; The same for longer waits. Clobbers A, B, C and the flags.
MACRO wait_long
    ; Each pass costs 7 cycles, the last one 6, plus 3 to load BC.
    DEF WAIT_LOOPS = ((\1) - 2) / 7
    ld bc, WAIT_LOOPS
    dec bc
    ld a, b
    or c
    jr nz, @-3
    REPT (\1) - 2 - 7 * WAIT_LOOPS
        nop
    ENDR
ENDM
