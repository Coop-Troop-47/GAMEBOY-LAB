; Turn the picture in wordmark.txt into 1-bit tiles, row by row. Each tile is a
; byte with a bit for every line that repeats the one above it (or is blank, for
; the first), then the lines that do not.
    DEF ART EQUS READFILE("wordmark.txt")
    FOR TILE_ROW, 3
        FOR TILE_COLUMN, 16
            DEF REPEATS = 0
            DEF ABOVE = 0
            FOR LINE, 8
                DEF BITS_{d:LINE} = 0
                FOR PIXEL, 8
                    DEF INDEX = (TILE_ROW * 8 + LINE) * 129 + TILE_COLUMN * 8 + PIXEL
                    DEF BITS_{d:LINE} = BITS_{d:LINE} * 2 + !STRCMP(STRSLICE(#ART, INDEX, INDEX + 1), "X")
                ENDR
                DEF REPEATS = REPEATS * 2 + (BITS_{d:LINE} == ABOVE)
                DEF ABOVE = BITS_{d:LINE}
            ENDR
            db REPEATS
            DEF ABOVE = 0
            FOR LINE, 8
                IF BITS_{d:LINE} != ABOVE
                    db BITS_{d:LINE}
                ENDC
                DEF ABOVE = BITS_{d:LINE}
            ENDR
        ENDR
    ENDR
