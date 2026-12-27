; The colours the Game Boy Color gives to DMG games. These tables are facts about
; the hardware, documented by Pan Docs and The Cutting Room Floor. Their layout
; follows SameBoy's (Expat licence, see docs/third-party-notices.md).

; Sum of the 16 title bytes. The first three tables must share a 256-byte page.
TitleSums:
    db $00, $88, $16, $36, $d1, $db, $f2, $3c, $8c, $92, $3d, $5c
    db $58, $c9, $3e, $70, $1d, $59, $69, $19, $35, $a8, $14, $aa
    db $75, $95, $99, $34, $6f, $15, $ff, $97, $4b, $90, $17, $10
    db $39, $f7, $f6, $a2, $49, $4e, $43, $68, $e0, $8b, $f0, $ce
    db $0c, $29, $e8, $b7, $86, $9a, $52, $01, $9d, $71, $9c, $bd
    db $5d, $6d, $67, $3f, $6b
.shared
    db $b3, $46, $28, $a5, $c6, $d3, $27, $61, $18, $66, $6a, $bf
    db $0d, $f4, $b3, $46, $28, $a5, $c6, $d3, $27, $61, $18, $66
    db $6a, $bf, $0d, $f4, $b3
.end

; Fourth letter of the title for each shared sum, in the same order.
FourthLetters:
    db "BEFAARBEKEK R-URAR INAILICE R"

; Combination for each sum. Bit 7 also asks for the DMG logo's tile map.
TitlePalettes:
    db 0, 4, 5, 35, 34, 3, 31, 15, 10, 5, 19, 36
    db 7 | $80, 37, 30, 44, 21, 32, 31, 20, 5, 33, 13, 14
    db 5, 29, 5, 18, 9, 3, 2, 26, 25, 25, 41, 42
    db 26, 45, 42, 45, 36, 38, 26 | $80, 42, 30, 41, 34, 34
    db 5, 42, 6, 5, 33, 25, 42, 42, 40, 2, 16, 25
    db 42, 42, 5, 0, 39, 36, 22, 25, 6, 32, 12, 36
    db 11, 39, 18, 39, 24, 31, 50, 17, 46, 6, 27, 0
    db 47, 41, 41, 0, 0, 19, 34, 23, 18, 29
    ASSERT HIGH(TitleSums) == HIGH(@ - 1)

; Object palette 0, object palette 1 and background, as offsets into Colours.
Combinations:
    db  32,  32, 232 ; 0
    db 144, 144, 144 ; 1
    db 160, 160, 160 ; 2
    db 192, 192, 192 ; 3
    db  72,  72,  72 ; 4
    db   0,   0,   0 ; 5
    db 216, 216, 216 ; 6
    db  40,  40,  40 ; 7
    db  96,  96,  96 ; 8
    db 208, 208, 208 ; 9
    db 128,  64,  64 ; 10
    db  32, 224, 224 ; 11
    db  32,  16,  16 ; 12
    db  24,  32,  32 ; 13
    db  32, 232, 232 ; 14
    db 224,  32, 224 ; 15
    db  16, 136,  16 ; 16
    db 128, 128,  64 ; 17
    db  32,  32,  56 ; 18
    db  32,  32, 144 ; 19
    db  32,  32, 160 ; 20
    db 152, 152,  72 ; 21
    db  30,  30,  88 ; 22
    db 136, 136,  16 ; 23
    db  32,  32,  16 ; 24
    db  32,  32,  24 ; 25
    db 224, 224,   0 ; 26
    db  24,  24,   0 ; 27
    db   0,   0,   8 ; 28
    db 144, 176, 144 ; 29
    db 160, 176, 160 ; 30
    db 192, 176, 192 ; 31
    db 128, 176,  64 ; 32
    db 136,  32, 104 ; 33
    db 222,   0, 112 ; 34
    db 222,  32, 120 ; 35
    db 152, 182,  72 ; 36
    db 128, 224,  80 ; 37
    db  32, 184, 224 ; 38
    db 136, 176,  16 ; 39
    db  32,   0,  16 ; 40
    db  32, 224,  24 ; 41
    db 224,  24,   0 ; 42
    db  24, 224,  32 ; 43
    db 168, 224,  32 ; 44
    db  24, 224,   0 ; 45
    db 200,  24, 224 ; 46
    db   0, 224,  64 ; 47
    db  32,  24, 224 ; 48
    db 224,  24,  48 ; 49
    db  32, 224, 232 ; 50

Colours:
    dw $7fff, $32bf, $00d0, $0000 ; 0
    dw $639f, $4279, $15b0, $04cb ; 1
    dw $7fff, $6e31, $454a, $0000 ; 2
    dw $7fff, $1bef, $0200, $0000 ; 3
    dw $7fff, $421f, $1cf2, $0000 ; 4
    dw $7fff, $5294, $294a, $0000 ; 5
    dw $7fff, $03ff, $012f, $0000 ; 6
    dw $7fff, $03ef, $01d6, $0000 ; 7
    dw $7fff, $42b5, $3dc8, $0000 ; 8
    dw $7e74, $03ff, $0180, $0000 ; 9
    dw $67ff, $77ac, $1a13, $2d6b ; 10
    dw $7ed6, $4bff, $2175, $0000 ; 11
    dw $53ff, $4a5f, $7e52, $0000 ; 12
    dw $4fff, $7ed2, $3a4c, $1ce0 ; 13
    dw $03ed, $7fff, $255f, $0000 ; 14
    dw $036a, $021f, $03ff, $7fff ; 15
    dw $7fff, $01df, $0112, $0000 ; 16
    dw $231f, $035f, $00f2, $0009 ; 17
    dw $7fff, $03ea, $011f, $0000 ; 18
    dw $299f, $001a, $000c, $0000 ; 19
    dw $7fff, $027f, $001f, $0000 ; 20
    dw $7fff, $03e0, $0206, $0120 ; 21
    dw $7fff, $7eeb, $001f, $7c00 ; 22
    dw $7fff, $3fff, $7e00, $001f ; 23
    dw $7fff, $03ff, $001f, $0000 ; 24
    dw $03ff, $001f, $000c, $0000 ; 25
    dw $7fff, $033f, $0193, $0000 ; 26
    dw $0000, $4200, $037f, $7fff ; 27
    dw $7fff, $7e8c, $7c00, $0000 ; 28
    dw $7fff, $1bef, $6180, $0000 ; 29

; Buttons (directions in the top nibble, then Start, Select, B, A), combination,
; and the two colours that tint the screen after the choice.
Choices:
    db $10, 3 * 1
    dw $1bef, $001f ; right
    db $20, 3 * 48
    dw $7e8c, $7c00 ; left
    db $40, 3 * 5
    dw $531e, $00d0 ; up
    db $80, 3 * 8
    dw $53ff, $7c1f ; down
    db $11, 3 * 0
    dw $1bef, $7c00 ; right + A
    db $21, 3 * 40
    dw $6e31, $454a ; left + A
    db $41, 3 * 43
    dw $421f, $001c ; up + A
    db $81, 3 * 3
    dw $03ff, $001f ; down + A
    db $12, 3 * 6
    dw $0000, $03ff ; right + B
    db $22, 3 * 7
    dw $4a52, $0000 ; left + B
    db $42, 3 * 28
    dw $2a14, $194d ; up + B
    db $82, 3 * 49
    dw $1fff, $00a7 ; down + B
    db 0
