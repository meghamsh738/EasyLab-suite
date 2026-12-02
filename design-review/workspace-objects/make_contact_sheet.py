#!/usr/bin/env python3
"""Render the full illustration set into a labeled size-comparison sheet.

Uses macOS Quick Look for SVG raster previews and Pillow for layout. This is a
review helper only; the distributed assets remain the standalone SVG files.
"""

from __future__ import annotations

import subprocess
import shutil
import tempfile
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


HERE = Path(__file__).resolve().parent
SUITE = HERE.parents[1]
ART = SUITE / "web" / "public" / "workspace-art"
PREVIEW = Path(tempfile.mkdtemp(prefix="easylab-workspace-art-"))
OUTPUT = HERE / "workspace-objects-contact-sheet.png"

IDS = [
    "chemicals", "supplies", "surgery-cart", "freezer", "room", "folder", "shelf", "clipboard",
    "imager", "lane-ruler", "pointer", "notebook", "calendar", "photo-sleeve", "recipe", "tube-rack",
    "worksheet", "plate", "mix-tube", "instrument-file", "well-map", "plot", "plate-reader", "standards",
    "curve", "roster", "group-trays", "lock-sheet", "breeder-cards", "pedigree", "paired-cards", "maze",
]


def load_font(size: int) -> ImageFont.ImageFont:
    options = (
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Supplemental/Helvetica.ttf",
        "/Library/Fonts/Arial.ttf",
    )
    for candidate in options:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def remove_matte(image: Image.Image) -> Image.Image:
    """Remove only white matte pixels connected to the preview's outer edge."""
    rgba = image.convert("RGBA")
    pixels = rgba.load()
    width, height = rgba.size
    visited = bytearray(width * height)
    queue = deque()

    def is_matte(x: int, y: int) -> bool:
        r, g, b, _ = pixels[x, y]
        return min(r, g, b) >= 238 and max(r, g, b) - min(r, g, b) <= 18

    for x in range(width):
        queue.append((x, 0))
        queue.append((x, height - 1))
    for y in range(height):
        queue.append((0, y))
        queue.append((width - 1, y))

    while queue:
        x, y = queue.popleft()
        index = y * width + x
        if visited[index] or not is_matte(x, y):
            continue
        visited[index] = 1
        pixels[x, y] = (255, 255, 255, 0)
        if x:
            queue.append((x - 1, y))
        if x + 1 < width:
            queue.append((x + 1, y))
        if y:
            queue.append((x, y - 1))
        if y + 1 < height:
            queue.append((x, y + 1))

    return rgba


def main() -> None:
    assets = [ART / f"{item}{small}.svg" for item in IDS for small in ("", "-small")]
    missing = [path for path in assets if not path.is_file()]
    if missing:
        raise FileNotFoundError("Missing illustration(s): " + ", ".join(path.name for path in missing))

    command = ["qlmanage", "-t", "-s", "320", "-o", str(PREVIEW), *map(str, assets)]
    subprocess.run(command, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)

    cols, rows = 4, 8
    card_w, card_h = 360, 168
    sheet = Image.new("RGB", (cols * card_w + 28, rows * card_h + 82), "#e9eee9")
    draw = ImageDraw.Draw(sheet)
    title_font, label_font, size_font = load_font(24), load_font(15), load_font(11)
    draw.text((24, 18), "EasyLab Next · workspace object illustrations", font=title_font, fill="#233c35")
    draw.text((24, 50), "Rendered at live desktop sizes: home art 120 px  /  compact shortcut 32 px; home scales to 86 px on mobile", font=size_font, fill="#5b7167")

    for index, item in enumerate(IDS):
        col, row = index % cols, index // cols
        x, y = 16 + col * card_w, 75 + row * card_h
        draw.rounded_rectangle((x, y, x + card_w - 8, y + card_h - 8), radius=12, fill="#fffdf7", outline="#d9e2d9", width=1)
        draw.text((x + 12, y + 8), item, font=label_font, fill="#324e45")
        for variant, target, box in (
            ("home 120 px", ART / f"{item}.svg", (x + 22, y + 21, 120, 120)),
            ("compact 32 px", ART / f"{item}-small.svg", (x + 177, y + 77, 32, 32)),
        ):
            thumbnail = remove_matte(Image.open(PREVIEW / f"{target.name}.png"))
            thumbnail.thumbnail((box[2], box[3]), Image.Resampling.LANCZOS)
            tx = box[0] + (box[2] - thumbnail.width) // 2
            ty = box[1] + (box[3] - thumbnail.height) // 2
            sheet.paste(thumbnail, (tx, ty), thumbnail)
            draw.text((box[0], y + 145), variant, font=size_font, fill="#8b9b8e")

    sheet.save(OUTPUT, optimize=True)
    shutil.rmtree(PREVIEW, ignore_errors=True)
    print(OUTPUT)


if __name__ == "__main__":
    main()
