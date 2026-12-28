import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

DIGITS = "0123456789"
ADVANCE_BY_WEIGHT = {400: 672, 500: 676, 600: 682, 700: 690}
FAMILY = "Be Vietnam Pro Tabular Digits"
FAMILY_NAME_IDS = (1, 4, 16)
NAMES_KEPT = [0, 1, 2, 4, 13, 14, 16]


def digits_only(source: Path) -> TTFont:
    font = TTFont(source)
    options = subset.Options(layout_features=[], name_IDs=NAMES_KEPT, name_languages=["*"], hinting=False, notdef_outline=True)
    cutter = subset.Subsetter(options)
    cutter.populate(text=DIGITS)
    cutter.subset(font)
    return font


def give_equal_advance(font: TTFont, advance: int) -> None:
    glyphs, metrics, characters = font["glyf"], font["hmtx"], font.getBestCmap()
    for digit in DIGITS:
        name = characters[ord(digit)]
        old_advance, left_bearing = metrics[name]
        shift = round((advance - old_advance) / 2)
        glyphs[name].coordinates.translate((shift, 0))
        glyphs[name].recalcBounds(glyphs)
        metrics[name] = (advance, left_bearing + shift)


def rename(font: TTFont) -> None:
    for record in font["name"].names:
        if record.nameID in FAMILY_NAME_IDS:
            record.string = FAMILY


def main(source_folder: Path, target_folder: Path) -> None:
    for weight, advance in ADVANCE_BY_WEIGHT.items():
        font = digits_only(source_folder / f"be-vietnam-pro-latin-{weight}-normal.woff2")
        give_equal_advance(font, advance)
        rename(font)
        font.flavor = "woff2"
        font.save(target_folder / f"be-vietnam-pro-tabular-digits-{weight}.woff2")


main(Path(sys.argv[1]), Path(sys.argv[2]))
