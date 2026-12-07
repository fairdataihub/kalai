"""Maps U+2011 (non-breaking hyphen) to each font's hyphen glyph.

The OG image route keeps terms such as AI-READI on one line by writing their
hyphens as U+2011 (see keepTermsTogether in lib/textLayout.ts). The fonts in
assets/ do not ship that character, and without it @vercel/og fetches a
fallback font that draws it in the wrong face. Run this again whenever a font
in assets/ is replaced or added. It is safe to run more than once.

Usage (needs fontTools: pip install fonttools):
    python scripts/add-nonbreaking-hyphen.py assets/*.woff
"""

import sys

from fontTools.ttLib import TTFont

for path in sys.argv[1:]:
    font = TTFont(path)
    hyphen = font.getBestCmap()[0x2D]
    for table in font["cmap"].tables:
        if table.isUnicode() and 0x2D in table.cmap:
            table.cmap[0x2011] = hyphen
    font.save(path)
    print(f"{path}: U+2011 -> {hyphen}")
