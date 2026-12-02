#!/usr/bin/env python3
"""Generate the offline, editable object illustrations used in EasyLab Next.

Each object is assembled from shared SVG primitives so its material, camera,
edge weight and contact shadow stay consistent across all ten workspaces.
Run from any directory: python3 generate.py
"""

from __future__ import annotations

import html
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "web" / "public" / "workspace-art"

INK = "#536d65"
INK_DARK = "#344f48"
WHITE = "#fffdf7"
MINT = "#b6d7c8"
MINT_LIGHT = "#dcebe1"
MINT_MID = "#8abca6"
TEAL = "#4a9786"
TEAL_DARK = "#317569"
AMBER = "#d9a64e"
AMBER_DARK = "#aa7132"
BLUE = "#75a9d8"
BLUE_DARK = "#3f6f9c"
VIOLET = "#8b7bab"
VIOLET_DARK = "#655779"
CORAL = "#d88d74"
PAPER = "#fffdf4"
LINE = 'stroke="#536d65" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"'
LINE_FINE = 'stroke="#536d65" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"'


def p(points: str, fill: str, stroke: str = INK, width: float = 2) -> str:
    return f'<polygon points="{points}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round"/>'


def path(d: str, fill: str = "none", stroke: str = INK, width: float = 2, extra: str = "") -> str:
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'


def ell(cx: float, cy: float, rx: float, ry: float, fill: str, stroke: str = "none", width: float = 1) -> str:
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def rect(x: float, y: float, w: float, h: float, fill: str, rx: float = 0, stroke: str = INK, width: float = 2) -> str:
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def box(x: float, y: float, w: float, d: float, h: float, top: str = MINT_LIGHT,
        front: str = MINT, side: str = MINT_MID, outline: str = INK,
        open_top: bool = False) -> str:
    """Isometric box. x/y mark the back top vertex; positive y goes down."""
    left = (x, y + d / 2)
    back = (x + w / 2, y)
    right = (x + w, y + d / 2)
    front_v = (x + w / 2, y + d)
    bottom = (front_v[0], front_v[1] + h)
    down_left = (left[0], left[1] + h)
    down_right = (right[0], right[1] + h)
    s = []
    if open_top:
        s += [p(f'{left[0]},{left[1]} {front_v[0]},{front_v[1]} {bottom[0]},{bottom[1]} {down_left[0]},{down_left[1]}', front, outline),
              p(f'{right[0]},{right[1]} {front_v[0]},{front_v[1]} {bottom[0]},{bottom[1]} {down_right[0]},{down_right[1]}', side, outline),
              p(f'{left[0]},{left[1]} {back[0]},{back[1]} {right[0]},{right[1]} {front_v[0]},{front_v[1]}', top, outline)]
        inner = (x + w * .18, y + d * .48)
        inner_w, inner_d = w * .64, d * .38
        s += [p(f'{inner[0]},{inner[1]} {inner[0]+inner_w/2},{inner[1]-inner_d/2} {inner[0]+inner_w},{inner[1]} {inner[0]+inner_w/2},{inner[1]+inner_d/2}', MINT_LIGHT, "none", 0)]
    else:
        s += [p(f'{left[0]},{left[1]} {back[0]},{back[1]} {right[0]},{right[1]} {front_v[0]},{front_v[1]}', top, outline),
              p(f'{left[0]},{left[1]} {front_v[0]},{front_v[1]} {bottom[0]},{bottom[1]} {down_left[0]},{down_left[1]}', front, outline),
              p(f'{right[0]},{right[1]} {front_v[0]},{front_v[1]} {bottom[0]},{bottom[1]} {down_right[0]},{down_right[1]}', side, outline)]
    return ''.join(s)


def bottle(x: float, y: float, w: float = 24, h: float = 47, body: str = "url(#amber)",
           cap: str = TEAL, liquid: str = "", label: bool = True, detail: bool = True) -> str:
    neck = w * .43
    cap_h = h * .18
    body_y = y + cap_h + h * .1
    body_h = h - cap_h - h * .1
    s = [f'<g {LINE}>',
         rect(x + (w-neck)/2, y + cap_h, neck, h*.14, body, 2),
         rect(x + w*.13, body_y, w*.74, body_h*.82, body, w*.16),
         ell(x+w/2, body_y+body_h*.82, w*.37, w*.12, body, INK, 1.8),
         rect(x + w*.22, y, w*.56, cap_h*1.12, cap, 3)]
    if detail:
        s += [path(f'M{x+w*.29} {y+cap_h*.24}h{w*.42}', 'none', '#ecdfbb', 1.2),
              path(f'M{x+w*.2} {body_y+body_h*.19}v{body_h*.42}', 'none', '#fff7da', 1.6, 'opacity=".64"')]
    if liquid:
        ly = body_y + body_h * .57
        s += [path(f'M{x+w*.17} {ly}q{w*.33} {w*.1} {w*.66} 0v{body_h*.25}q0 {body_h*.1} -{w*.66} 0z', liquid, 'none', 0)]
    if label:
        s += [rect(x+w*.23, body_y+body_h*.3, w*.54, body_h*.27, PAPER, 2, '#c8c0aa', 1)]
    s += ['</g>']
    return ''.join(s)


def paper(x: float, y: float, w: float, h: float, fill: str = PAPER, angle: int = 0,
          accent: str = MINT, ruled: bool = True, detail: bool = True) -> str:
    s = [f'<g transform="rotate({angle} {x+w/2} {y+h/2})">',
         path(f'M{x+3} {y+2}h{w-8}l5 5v{h-8}q0 3-3 3h-{w-2}q-3 0-3-3V{y+5}q0-3 4-3z', '#263c35', 'none', 0, 'opacity=".10"'),
         rect(x, y, w, h, fill, 3, '#7b8b7e', 1.4),
         p(f'{x+w-7},{y} {x+w},{y+7} {x+w-7},{y+7}', '#e9e5d8', '#b6b09e', 0.8)]
    if detail:
        s += [path(f'M{x+6} {y+11}h{w*.4}', 'none', accent, 2)]
    if ruled and detail:
        for i in range(3):
            yy = y + 18 + i * min(8, h*.13)
            s.append(path(f'M{x+6} {yy}h{w-12}', 'none', '#bbc7bc', 1))
    s += ['</g>']
    return ''.join(s)


def tube(x: float, y: float, w: float = 15, h: float = 38, fill: str = "url(#glass)", cap: str = BLUE,
         liquid: str = "", detail: bool = True) -> str:
    cone = h * .2
    s = [f'<g {LINE_FINE}>',
         path(f'M{x+1} {y+9}h{w-2}v{h-cone-9}l-{w/2-1} {cone}l-{w/2-1}-{cone}z', fill, INK, 1.5),
         rect(x-1, y, w+2, 10, cap, 2, INK, 1.5)]
    if liquid:
        s += [path(f'M{x+2} {y+h*.58}q{w*.45} 2 {w-4} 0v{h*.22}l-{w/2-2} {h*.17}l-{w/2-2}-{h*.17}z', liquid, 'none', 0)]
    if detail:
        s += [path(f'M{x+w*.3} {y+13}v{h*.48}', 'none', '#fff', 1.2, 'opacity=".8"')]
    s += ['</g>']
    return ''.join(s)


def wheel(cx: float, cy: float) -> str:
    return f'<g><circle cx="{cx}" cy="{cy}" r="5" fill="#66766e" stroke="{INK_DARK}" stroke-width="2"/><circle cx="{cx}" cy="{cy}" r="1.5" fill="#d9ddd3"/></g>'


def magnifier(x: float, y: float, r: float = 8) -> str:
    return f'<g><circle cx="{x}" cy="{y}" r="{r}" fill="none" stroke="{VIOLET_DARK}" stroke-width="3"/><path d="M{x+r*.7} {y+r*.7}l{r*.75} {r*.75}" stroke="{VIOLET_DARK}" stroke-width="3.2" stroke-linecap="round"/></g>'


def common_defs() -> str:
    return '''<defs>
      <linearGradient id="teal" x1=".1" y1=".05" x2=".95" y2=".95"><stop stop-color="#dcebe1"/><stop offset="1" stop-color="#4a9786"/></linearGradient>
      <linearGradient id="glass" x1="0" y1="0" x2="1" y2=".7"><stop stop-color="#f9fcf3" stop-opacity=".92"/><stop offset=".55" stop-color="#b5ded2" stop-opacity=".88"/><stop offset="1" stop-color="#73ad9d" stop-opacity=".92"/></linearGradient>
      <linearGradient id="amber" x1="0" y1="0" x2="1" y2=".7"><stop stop-color="#efd28b"/><stop offset=".5" stop-color="#d9a64e"/><stop offset="1" stop-color="#a96e31"/></linearGradient>
      <linearGradient id="paper" x1="0" y1="0" x2=".9" y2="1"><stop stop-color="#fffef9"/><stop offset="1" stop-color="#eee9d9"/></linearGradient>
      <linearGradient id="steel" x1="0" y1="0" x2="1" y2=".9"><stop stop-color="#faf9f0"/><stop offset=".48" stop-color="#d8e1d8"/><stop offset="1" stop-color="#8fa89b"/></linearGradient>
      <linearGradient id="blue" x1="0" y1="0" x2=".9" y2="1"><stop stop-color="#afceeb"/><stop offset="1" stop-color="#5e8fbd"/></linearGradient>
      <linearGradient id="violet" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d4c7e5"/><stop offset="1" stop-color="#8673a8"/></linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f3d996"/><stop offset="1" stop-color="#c99543"/></linearGradient>
      <linearGradient id="rose" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#eac1ae"/><stop offset="1" stop-color="#c67968"/></linearGradient>
    </defs>'''


OBJECTS = [
    "chemicals", "supplies", "surgery-cart", "freezer", "room", "folder", "shelf", "clipboard",
    "imager", "lane-ruler", "pointer", "notebook", "calendar", "photo-sleeve", "recipe", "tube-rack",
    "worksheet", "plate", "mix-tube", "instrument-file", "well-map", "plot", "plate-reader", "standards",
    "curve", "roster", "group-trays", "lock-sheet", "breeder-cards", "pedigree", "paired-cards", "maze",
]


def paint(asset: str, small: bool = False) -> str:
    d = not small
    s: list[str] = ['<ellipse cx="80" cy="119" rx="43" ry="7" fill="#294139" opacity=".14"/>',
                    '<g transform="translate(80 70) scale(1.14 1.05) translate(-80 -70)" stroke-linejoin="round" stroke-linecap="round">']

    if asset == "chemicals":
        s += [bottle(47, 42, 28, 68), bottle(83, 54, 25, 55), bottle(103, 70, 18, 38, body="url(#amber)", detail=d)]

    elif asset == "supplies":
        s += [box(37, 63, 86, 28, 26, MINT_LIGHT, MINT, MINT_MID, open_top=True)]
        s += [tube(52, 48, 12, 30, "url(#paper)", TEAL, detail=d), tube(72, 43, 13, 35, "url(#paper)", AMBER, detail=d), tube(95, 51, 12, 27, "url(#paper)", BLUE, detail=d)]
        if d:
            s += [rect(45, 80, 22, 5, "#fffdf4", 2, "#9eac9f", 1), rect(73, 82, 20, 4, "#d6c6ab", 2, "#9eac9f", 1), path("M102 78l9-4v9l-9 4z", CORAL, "none", 0)]

    elif asset == "surgery-cart":
        s += [path("M43 69h72l10 5v4H43zM49 73v37m67-35v36M53 109l-4 5m65-5 5 5M48 80h66v3H48z", "none", INK_DARK, 3),
              path("M42 67h68l9 5H51z", "url(#steel)", INK, 2),
              path("M49 94h66l7 4h-67z", MINT_LIGHT, INK, 1.5)]
        s += [wheel(49, 114), wheel(118, 114), box(54, 88, 52, 14, 8, "#e8e8d9", "#99bdae", "#729c89"), bottle(91, 48, 19, 42, "url(#glass)", TEAL, liquid="#b5ded2", detail=d)]
        if d: s += [path("M59 66q13-8 26 0l-2 5H60z", WHITE, "#b0b4a7", 1), path("M62 65q12-8 22 0", "none", "#d5a28a", 2)]

    elif asset == "freezer":
        s += [box(45, 20, 73, 34, 72, "#e7f0e9", "#c5dcd0", "#92b7a4", INK_DARK),
              rect(61, 43, 42, 46, "url(#steel)", 5, INK, 1.7), rect(66, 49, 32, 29, "#d4e5e2", 3, "#82988d", 1.3),
              path("M91 53v5m0 7v7m-17-20v17m5-15v16m5-18v19", "none", "#9cb9ae", 1.5)]
        s += [rect(103, 48, 5, 28, "#64877b", 2, "none", 0), rect(53, 26, 22, 8, "#e8f0e9", 2, "#aec9ba", 1)]
        if d: s += [rect(75, 91, 13, 3, "#819b8e", 1, "none", 0), ell(108, 38, 2.2, 2.2, TEAL)]

    elif asset == "room":
        s += [p("39,49 81,27 124,49 81,71", "#f6f1df", "#78958a", 2),
              p("39,49 81,71 81,111 39,90", "#dce9de", "#78958a", 2),
              p("81,71 124,49 124,89 81,111", "#c7ddd1", "#78958a", 2),
              path("M48 58v25l20 10V68z", "url(#steel)", INK, 1.6),
              path("M90 73h22v15L90 99z", "#f1ecda", INK, 1.5),
              path("M88 58l27-14M88 63l27-14", "none", "#7aa596", 2)]
        if d: s += [rect(45, 46, 11, 6, "#f4cb82", 2, "#b38b51", 1), ell(106, 57, 6, 3, "#f6e8ae", "#b9a875", 1)]

    elif asset == "folder":
        s += [path("M44 50q0-5 5-5h22l9 9h30q5 0 5 5v41q0 5-5 5H49q-5 0-5-5z", "url(#gold)", INK, 2),
              path("M44 63l36-5h39l-7 42q-1 5-6 5H50q-6 0-5-6z", "#e1ba69", INK, 2)]
        s += [paper(60, 44, 44, 57, "url(#paper)", -9, BLUE, detail=d)]
        if d: s += [path("M54 68l51-7", "none", "#f3d895", 2)]

    elif asset == "shelf":
        s += [path("M43 37v71m70-71v71M44 41h70v5H44zM42 72h73v6H42zM40 104h77v6H40z", "none", INK_DARK, 3),
              p("42,43 114,43 108,48 37,48", MINT_LIGHT, INK, 1.5), p("40,74 115,74 109,80 34,80", MINT_MID, INK, 1.5),
              p("40,106 117,106 111,112 34,112", "#93b7a5", INK, 1.5)]
        s += [bottle(53, 22, 16, 20, "url(#amber)", TEAL, label=False, detail=d), bottle(76, 26, 15, 17, "url(#glass)", VIOLET, liquid="#b5ded2", label=False, detail=d),
              bottle(97, 21, 14, 21, "url(#amber)", TEAL, label=False, detail=d), bottle(64, 53, 15, 18, "url(#amber)", CORAL, label=False, detail=d),
              bottle(90, 51, 17, 21, "url(#glass)", TEAL, liquid="#a9d5bd", label=False, detail=d)]

    elif asset == "clipboard":
        s += [path("M52 34l57 7v65l-57-7z", "#344c45", "none", 0, 'opacity=".13"'),
              path("M49 29l57 7v69l-57-7z", "#d4ddd0", INK, 2),
              path("M54 34l47 6v57l-47-6z", "url(#paper)", "#b7bbaa", 1.2),
              path("M69 30l17 2v10l-17-2z", "#738e82", INK, 1.5)]
        if d: s += [path("M60 51l14 2m-14 8l33 4m-33 8l34 4m-34 8l24 3", "none", "#8fb3a1", 1.5),
                   path("M78 53l17 4v13l-17-4z", "#eef2dc", "#aab5a5", 1)]

    elif asset == "imager":
        s += [box(41, 58, 79, 30, 25, "#778ca0", "#344a58", "#263b47", INK_DARK),
              p("47,64 101,54 115,61 62,72", "#536d7b", INK_DARK, 1.5),
              p("54,65 98,57 107,62 64,70", "#182d39", "#8da5a2", 1.2),
              p("61,65 98,59 100,68 63,74", "#273c44", "none", 0)]
        if d: s += [path("M70 66v7m6-8v7m7-8v7m7-9v7", "none", "#d6e5d6", 1.2, 'opacity=".6"'),
                   ell(110, 82, 2, 1.4, "#e1be73"), path("M53 92h49", "none", "#b9d1c4", 1)]

    elif asset == "lane-ruler":
        s += [path("M62 110l-2-2 15-83q2-5 7-4l8 2q4 1 3 6l-15 80z", "url(#gold)", INK_DARK, 2),
              path("M68 97l10-2m-7-8 12-1m-10-10 10-1m-7-10 12-1m-9-9 12-1m-8-10 12-1m-8-9 12-1", "none", "#725d44", 1.5)]
        if d: s += [path("M78 29l9 2", "none", "#fff1c8", 2), path("M62 105l14 2", "none", "#fff0c1", 1.4)]

    elif asset == "pointer":
        s += [path("M52 37l65 57-29-1-12 27z", "url(#violet)", INK_DARK, 2.5),
              path("M57 45l45 44-16-3-11 20z", "#faf7ed", "#9283aa", 1.5),
              path("M52 37l65 57-29-1-12 27z", "none", INK_DARK, 2.5)]
        if d: s += [path("M52 37l6 49", "none", "#fff", 1.3, 'opacity=".7"')]

    elif asset == "notebook":
        s += [path("M45 37l58 6v64l-58-7z", "#376f61", INK_DARK, 2),
              path("M52 40l44 5v57l-44-5z", "url(#paper)", "#bac2b6", 1.4),
              path("M47 39l7 1v60l-7-1z", "#76a58f", INK_DARK, 1.5)]
        if d:
            for yy in (49, 58, 67, 76, 85): s.append(path(f'M59 {yy}l29 3', 'none', '#afc5b8', 1))
            s += [path("M52 91l7 1v11l-7-1z", CORAL, "#9e735e", 1)]

    elif asset == "calendar":
        s += [p("51,50 99,44 115,52 67,60", "#e9dfc9", INK, 1.7),
              p("51,50 67,60 67,105 51,96", "#d8c6a9", INK, 1.7),
              p("67,60 115,52 115,98 67,105", "url(#paper)", INK, 1.7),
              p("51,50 99,44 115,52 67,60", "#d8a266", INK, 1.5),
              path("M72 65l38-6", "none", "#a8875c", 1.1)]
        # Date marks survive in the small rendition so the calendar remains
        # distinct from a blank card. They are decorative and carry no dates.
        for row, yy in enumerate((73, 84, 95)):
            if small and row == 2:
                continue
            for col, xx in enumerate((78, 90, 102)):
                if small and col == 2:
                    continue
                cy = yy - ((xx - 78) * .1)
                highlight = (row == 1 and col == 1)
                radius = 3.2 if small else 2.4
                color = (AMBER if highlight else (TEAL if (row + col) % 2 == 0 else "#89a991"))
                s.append(ell(xx, cy, radius, radius, color, "#fffaf0", .65))
        if d: s += [path("M78 51l4 4m12-6 4 4", "none", "#faf5e7", 2)]

    elif asset == "photo-sleeve":
        s += [path("M48 44l55 7-6 56-55-8z", "#abc9b7", "#57766b", 2),
              path("M55 49l42 6-5 42-42-6z", "#273d49", "#4f6c63", 1.5),
              p("53,98 95,104 94,108 52,102", "#dae7d8", "#83998d", 1.2)]
        for i, xx in enumerate((62, 70, 78, 86)):
            s.append(path(f'M{xx} 62l-1 21', 'none', ("#cbe8ce" if i % 2 == 0 else "#89bcae"), 2.5))
        if d: s += [path("M50 46l48 7", "none", "#f6ffef", 2, 'opacity=".85"'), ell(100, 54, 1.8, 1.8, WHITE)]

    elif asset == "recipe":
        s += [paper(44, 34, 59, 71, "url(#paper)", -7, CORAL, detail=d),
              path("M105 64l10-26q1-3 4-2t2 4l-9 27", "url(#steel)", INK, 1.5),
              path("M102 68q10-3 20 2l-4 15q-6 8-14 0z", "url(#glass)", INK, 1.5),
              path("M104 79q8 2 15 0v5q-7 6-13 0z", "#91c7b1", "none", 0)]
        if d: s += [path("M110 41l8 4", "none", WHITE, 1.2)]

    elif asset == "tube-rack":
        s += [box(38, 68, 84, 26, 15, "#dcebe1", "#9bc7b2", "#79a994", INK),
              path("M45 71l35-17 42 17-37 18z", "#eaf1e4", INK, 1.5),
              path("M48 73l35 16m3-18 25-2", "none", "#a2b9ab", 1.5)]
        for x, y, c in ((54,39,TEAL),(70,33,BLUE),(86,38,CORAL),(102,35,VIOLET)):
            s.append(tube(x, y, 13, 37, "url(#glass)", c, liquid=("#bfddd1" if x in (70, 102) else ""), detail=d))

    elif asset == "worksheet":
        s += [paper(49, 30, 55, 74, "url(#paper)", -9, BLUE, detail=d),
              path("M105 54l28 3-26 48-7-2z", "url(#gold)", INK_DARK, 1.6),
              path("M104 101l3 5-6 2z", "#465851", INK_DARK, 1)]
        if d:
            for yy in (55, 64, 73, 82, 91): s.append(path(f'M58 {yy}l22 4', 'none', '#b8c5bb', 1))
            s += [rect(84, 54, 12, 9, "#dfece4", 1, "#a8b7aa", 1)]

    elif asset == "plate":
        s += [box(34, 46, 93, 35, 18, "url(#blue)", "#4e8bb7", "#316d99", INK_DARK),
              p("39,50 80,32 123,48 81,67", "url(#blue)", "#3f6f9c", 1.8)]
        for row in range(4):
            for col in range(6):
                cx = 49 + col*11.8 + row*2.7
                cy = 48 + row*4.6
                s.append(ell(cx, cy, 2.6, 1.75, ("#f0f4e3" if (row+col)%3 else "#c2ddce"), "#6e9db5", .7))
        if d: s += [path("M42 52l37 16", "none", "#d7e8f3", 1, 'opacity=".8"')]

    elif asset == "mix-tube":
        s += [tube(61, 28, 34, 76, "url(#glass)", VIOLET, "#89c8b3", detail=d),
              path("M60 40h36", "none", "#8e80ad", 1.5)]
        if d: s += [path("M68 49v24", "none", WHITE, 2, 'opacity=".7"'), ell(79, 95, 3, 1.3, "#c5e4d6")]

    elif asset == "instrument-file":
        s += [path("M45 46q0-5 5-5h17l8 8h32q5 0 5 5v50q0 5-5 5H50q-5 0-5-5z", "url(#blue)", INK_DARK, 2),
              path("M54 57h48v38H54z", "url(#paper)", "#93a79d", 1.5),
              path("M60 86l8-6 7 3 8-15 7 7 8-13", "none", VIOLET, 2.5)]
        if d: s += [path("M60 91h34m-34-26h34", "none", "#bbc7be", 1), ell(98, 62, 2, 2, CORAL)]

    elif asset == "well-map":
        s += [box(38, 51, 83, 31, 14, "#edf1e8", "#b7c8bd", "#90ab9c", INK),
              p("42,55 78,39 117,54 80,70", "#faf9f0", "#7f998d", 1.5)]
        for row in range(4):
            for col in range(6):
                cx = 51 + col*9.5 + row*2.4
                cy = 53 + row*4.1
                fill = ("#79a8d1" if (row+col)%5==0 else "#e5e7dd")
                s.append(ell(cx, cy, 2.1, 1.4, fill, "#a2b2a5", .65))
        if d: s += [path("M48 56l32 14", "none", "#fff", 1, 'opacity=".8"')]

    elif asset == "plot":
        s += [path("M49 35l57 7v64l-57-7z", "url(#paper)", INK, 2),
              path("M60 86l34 4m-32-37v38", "none", "#8ca297", 1.5),
              path("M63 81l9-10 8 4 10-19 8 7", "none", "#75668f", 2.5)]
        if d:
            for xx, yy in ((72,71),(80,75),(90,56),(98,63)): s.append(ell(xx, yy, 1.8, 1.8, CORAL, "#fffaf0", .6))
            s += [path("M61 52h34m-34 10h34", "none", "#d9ded5", .7)]

    elif asset == "plate-reader":
        s += [box(37, 54, 89, 34, 25, "#e8efe7", "#c3d6c9", "#93b4a1", INK_DARK),
              p("45,59 80,43 120,58 83,74", "#fcfaf2", INK, 1.7),
              path("M55 63l27-12 29 11-27 12z", "#617b80", "#485f60", 1.4),
              p("56,64 83,75 111,63 111,70 83,82 56,72", "#aecdc0", INK, 1.4),
              box(69, 72, 35, 10, 4, "url(#blue)", "#7ba8ca", "#5584aa", INK, True)]
        if d: s += [ell(113, 81, 2.2, 2.2, TEAL), rect(46, 88, 7, 2, "#839d8f", 1, "none", 0)]

    elif asset == "standards":
        for x, y, level, clr in ((43,53,.34,AMBER),(64,44,.53,TEAL),(86,36,.69,BLUE),(108,29,.84,VIOLET)):
            s.append(tube(x, y, 17, 54, "url(#glass)", clr, "#9dc8b6", detail=d))
            if d:
                s.append(path(f'M{x+3} {y+54-54*level}h11', 'none', '#fdfbf4', .9, 'opacity=".7"'))
        s += [path("M42 112h84", "none", "#93a89a", 1.5)]

    elif asset == "curve":
        s += [path("M47 41l59 8v55l-59-8z", "url(#paper)", INK, 2),
              path("M59 88l34 5m-32-1V55", "none", "#81988d", 1.4),
              path("M60 82q8-2 13-9t9-17 12-6", "none", BLUE_DARK, 2.7)]
        if d:
            for x, y in ((62,81),(73,72),(83,58),(95,50)): s.append(ell(x, y, 2.4, 2.2, CORAL, WHITE, 1))
            s += [path("M61 58h33m-33 11h33", "none", "#d7ddd4", .75)]

    elif asset == "roster":
        s += [path("M47 40l57 6v66l-57-6z", "#66816e", INK_DARK, 2),
              path("M54 46l42 5v54l-42-5z", "url(#paper)", "#aeb9aa", 1.5),
              path("M54 61h41m-41 14h41m-41 14h41", "none", "#bac5b9", 1.2)]
        for cy in (58,72,86):
            s += [ell(63, cy, 4, 4, "#e9e7da", "#748d7e", 1),
                  path(f'M61 {cy+1}q2-3 4 0v2h-4z', TEAL, "none", 0)]
        if d: s += [path("M73 56h17m-17 14h17m-17 14h17", "none", "#86a08f", 1.2)]

    elif asset == "group-trays":
        s += [box(35, 67, 90, 24, 21, "#dfeae0", "#a4c5b2", "#7f9f8c", INK),
              p("41,69 78,53 120,69 82,86", "#eff1e5", INK, 1.5),
              path("M54 67l24-11 16 6-24 12zM80 76l24-10 15 6-24 12z", "#faf8ed", "#91a695", 1.2)]
        if d:
            s += [path("M60 70q5-7 11 0l-1 5h-9zM88 78q5-7 11 0l-1 5h-9zM99 68q5-6 10 0l-1 5h-8z", "#d9a68c", "#a97d66", 1.1),
                  ell(64, 68, 2.3, 2.4, "#d9a68c"), ell(92, 76, 2.3, 2.4, "#d9a68c"), ell(103, 66, 2.2, 2.2, "#d9a68c")]

    elif asset == "lock-sheet":
        s += [paper(48, 30, 58, 76, "url(#paper)", -5, VIOLET, detail=d),
              path("M90 72v-7q0-11 10-11t10 11v7", "none", VIOLET_DARK, 4),
              rect(84, 69, 32, 25, "url(#gold)", 4, INK_DARK, 2),
              ell(100, 80, 2.5, 2.5, INK_DARK), path("M100 82v5", "none", INK_DARK, 2.5)]
        if d: s += [path("M56 49h17m-17 9h21", "none", "#bac8bd", 1)]

    elif asset == "breeder-cards":
        s += [paper(41, 48, 42, 56, "#f9f4e6", -10, CORAL, detail=d),
              paper(78, 38, 44, 58, "#f4f3e7", 7, TEAL, detail=d),
              ell(62, 68, 10, 9, "#e6bca5", "#9b7967", 1.2),
              ell(55, 60, 3.8, 4, "#d4937c", "#9b7967", 1), ell(68, 60, 3.8, 4, "#d4937c", "#9b7967", 1),
              path("M58 70q4-6 9 0v5h-9z", "#8f746b", "none", 0),
              ell(100, 62, 10, 9, "#dce8df", "#718678", 1.2), ell(93, 54, 3.8, 4, "#98b39e", "#718678", 1), ell(107, 54, 3.8, 4, "#98b39e", "#718678", 1),
              path("M96 64q4-6 9 0v5h-9z", TEAL, "none", 0)]
        if d: s += [path("M49 91h20m35-2h10", "none", "#b9c3b6", 1)]

    elif asset == "pedigree":
        s += [path("M80 39v19m-27 1h54m-54 0v22m27-22v22m27-22v22", "none", VIOLET_DARK, 2),
              ell(80, 34, 10, 9, "#e7d9bb", "#796f80", 1.5),
              ell(53, 65, 9, 8, "#d8e6db", "#678575", 1.5), ell(80, 65, 9, 8, "#eed7d0", "#a17570", 1.5), ell(107, 65, 9, 8, "#d8e6db", "#678575", 1.5),
              ell(45, 99, 8, 7, "#f1ead9", "#9a8b70", 1.5), ell(65, 99, 8, 7, "#f1ead9", "#9a8b70", 1.5),
              ell(95, 99, 8, 7, "#f1ead9", "#9a8b70", 1.5), ell(115, 99, 8, 7, "#f1ead9", "#9a8b70", 1.5)]
        if d: s += [path("M40 109h80", "none", "#a2b6aa", 1)]

    elif asset == "paired-cards":
        s += [paper(32, 47, 39, 58, "#fbf5e8", -8, CORAL, detail=d),
              paper(90, 39, 39, 58, "#f4f5ea", 8, TEAL, detail=d),
              ell(51, 70, 8.5, 7.7, "#e6bca5", "#947b69", 1.2), ell(45, 64, 3.2, 3.6, "#d4937c", "#947b69", 1), ell(57, 64, 3.2, 3.6, "#d4937c", "#947b69", 1),
              ell(109, 63, 8.5, 7.7, "#dce8df", "#718678", 1.2), ell(103, 57, 3.2, 3.6, "#98b39e", "#718678", 1), ell(115, 57, 3.2, 3.6, "#98b39e", "#718678", 1)]
        # A chain link bridges the two separate profile cards in both sizes.
        s += ['<g transform="rotate(-28 80 94)">',
              f'<rect x="64" y="87" width="24" height="14" rx="7" fill="#eff5f0" stroke="{BLUE_DARK}" stroke-width="3.5"/>',
              f'<rect x="76" y="87" width="24" height="14" rx="7" fill="none" stroke="{BLUE}" stroke-width="3.5"/>',
              path("M76 94h12", "none", INK_DARK, 2.5), '</g>']

    elif asset == "maze":
        # A true three-arm Y layout: three equal arms meet at one open hub.
        # The outer stroke gives the raised rim; the pale inner stroke is its
        # walking surface. No trial path, subject, result or route is depicted.
        y_path = "M80 71L46 38M80 71L114 38M80 71L80 117"
        s += [path(y_path, "none", "#78917f", 31, 'transform="translate(0 7)"'),
              path(y_path, "none", INK_DARK, 28),
              path(y_path, "none", "#cbd7c9", 23),
              path(y_path, "none", "#f4f0df", 18),
              ell(80, 71, 8.2, 7.6, "#f7f2e4", INK_DARK, 1.8),
              ell(46, 38, 3.8, 3.8, "#f7f2e4", INK_DARK, 1.5),
              ell(114, 38, 3.8, 3.8, "#f7f2e4", INK_DARK, 1.5),
              ell(80, 117, 3.8, 3.8, "#f7f2e4", INK_DARK, 1.5)]
        if d: s += [path("M78 66l-26-26m32 26 26-26m-27 40v31", "none", "#d7e2d2", 1.2)]

    else:
        raise KeyError(asset)

    s.append('</g>')
    # Keep generous bounds for the home artwork. A few compact objects use
    # tailored crops to keep their defining marks readable in a short rail.
    view = view_box(asset, small)
    title = html.escape(asset.replace('-', ' ').title())
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="160" height="140" viewBox="{view}" fill="none" role="img" aria-labelledby="title">'
            f'<title id="title">{title} illustration</title>{common_defs()}'+''.join(s)+'</svg>')


def view_box(asset: str, small: bool = False) -> str:
    compact_views = {"calendar": "37 28 93 101", "paired-cards": "23 30 114 101", "maze": "17 21 126 111"}
    return compact_views.get(asset, '20 11 123 121') if small else '16 8 132 126'


def write_catalog() -> None:
    # Action mapping is deliberately separate from UI copy so a host can reuse
    # one subject in a pinned shortcut, a home object and a compact work rail.
    actions = {
        "chemicals": ("Inventory", "Browse and edit reagent stock; export the stock table."),
        "supplies": ("Inventory", "Browse lab consumables and track remaining stock."),
        "surgery-cart": ("Inventory", "Open supplies stored in the surgery room, including chemicals."),
        "freezer": ("Inventory", "Browse cold-storage locations and their contents."),
        "room": ("Inventory", "Browse all supplies assigned to a lab room."),
        "folder": ("Shared", "Open a saved file, report or export."),
        "shelf": ("Inventory", "Browse supplies arranged on a shelf or storage zone."),
        "clipboard": ("Shared", "Review or enter a short checklist."),
        "imager": ("Gel Labeler", "Open an image to place gel lanes and band labels."),
        "lane-ruler": ("Gel Labeler", "Align the lane guide to a gel image."),
        "pointer": ("Gel Labeler", "Switch back to selecting and moving labels."),
        "notebook": ("Lab Notebook", "Open a dated experiment entry."),
        "calendar": ("Shared", "Choose a date or browse scheduled work."),
        "photo-sleeve": ("Lab Notebook", "Attach or review a saved image in an entry."),
        "recipe": ("cDNA Calculator", "Open a reaction recipe and review the mix."),
        "tube-rack": ("cDNA Calculator / qPCR Planner", "Review or enter sample tubes."),
        "worksheet": ("cDNA Calculator", "Open a calculation worksheet."),
        "plate": ("qPCR Planner", "Set up a plate layout."),
        "mix-tube": ("qPCR Planner", "Review a calculated master-mix volume."),
        "instrument-file": ("qPCR Analysis", "Open an instrument export for review."),
        "well-map": ("qPCR Analysis", "Review a plate map alongside instrument results."),
        "plot": ("qPCR Analysis", "Open a results plot."),
        "plate-reader": ("ELISA Analysis", "Load or review an ELISA plate-reader export."),
        "standards": ("ELISA Analysis", "Review standards selected for the curve."),
        "curve": ("ELISA Analysis", "Review a standard curve."),
        "roster": ("Animal Pairing", "Open the current animal cohort roster."),
        "group-trays": ("Animal Pairing", "Compare available group or housing trays."),
        "lock-sheet": ("Animal Pairing / Y-Maze", "Review a protected or locked record."),
        "breeder-cards": ("Breeding Pair Selector", "Compare eligible breeder cards."),
        "pedigree": ("Breeding Pair Selector", "Review a pedigree overview."),
        "paired-cards": ("Breeding Pair Selector", "Compare a selected pair side by side."),
        "maze": ("Y-Maze Randomizer", "Open a maze schedule or trial assignment."),
    }
    lines = ["# EasyLab Next workspace object art", "", "All artwork is local, static, self-contained SVG. The illustrations are visual shortcuts only; plots, curves, plates, lanes, animals and records are generic decorative motifs, not generated experimental data.", "",
             "## Files", "", "Use `{id}.svg` for a home screen or expanded shortcut and `{id}-small.svg` for a compact navigation rail. Each transparent SVG is self-contained with no fonts, external references, scripts, filters, or network requests. The editable vector generator is in `design-review/workspace-objects/generate.py`.", "",
             "## Catalog", "", "| ID | Suggested object/action | Workspace | Suggested action |", "|---|---|---|---|"]
    labels = {
        "chemicals":"Amber reagent bottles", "supplies":"Consumables tote", "surgery-cart":"Surgery-room cart",
        "freezer":"Freezer", "room":"Room corner", "folder":"File folder", "shelf":"Reagent shelf",
        "clipboard":"Clipboard", "imager":"Gel imager", "lane-ruler":"Lane guide ruler", "pointer":"Selection pointer",
        "notebook":"Lab notebook", "calendar":"Desk calendar", "photo-sleeve":"Gel photo sleeve", "recipe":"Reaction recipe",
        "tube-rack":"Sample tube rack", "worksheet":"Calculation worksheet", "plate":"96-well plate", "mix-tube":"Mix tube",
        "instrument-file":"Instrument file", "well-map":"Well map", "plot":"Results plot", "plate-reader":"Plate reader",
        "standards":"Standard tubes", "curve":"Standard curve", "roster":"Animal roster", "group-trays":"Group trays",
        "lock-sheet":"Locked record", "breeder-cards":"Breeder cards", "pedigree":"Pedigree", "paired-cards":"Pair cards", "maze":"Y-maze",
    }
    for asset in OBJECTS:
        module, action = actions[asset]
        lines.append(f"| `{asset}` | {labels[asset]} | {module} | {action} |")
    lines += ["", "## Art direction", "",
              "The set follows the angled bench's cool celadon and sage surfaces, dark green edges, warm paper/wood notes, and two-sided studio lighting. The Blender reference (`../interactive-bench/bench-scene.blend`) uses a high-angle orthographic camera, a broad warm key light, a broad cool fill, and ambient occlusion. SVG cannot reproduce the full rendered occlusion, so the object masters approximate it with a shared shallow three-quarter view, restrained gradients, hand placed highlights, and a low-contrast contact shadow.", "",
              "Plots, wells, lanes, pedigrees, and maze endpoints are blank generic motifs for navigation; no experimental measurements, subject identities, or trial paths were created. Compact files crop empty margin and omit secondary marks. At present, the product uses the large version at 68 px in the full bookmark tile and the compact version at 26 px in the navigation rail.", "",
              "## Rebuild", "", "Run `python3 design-review/workspace-objects/generate.py` to regenerate the complete self-contained SVG set and its catalog.", ""]
    (OUT / "README.md").write_text('\n'.join(lines), encoding="utf-8")
    manifest = {
        "schemaVersion": 1,
        "assets": [
            {
                "id": asset,
                "label": labels[asset],
                "workspace": actions[asset][0],
                "action": actions[asset][1],
                "large": f"{asset}.svg",
                "small": f"{asset}-small.svg",
            }
            for asset in OBJECTS
        ],
    }
    (OUT / "catalog.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for asset in OBJECTS:
        for small in (False, True):
            suffix = "-small" if small else ""
            (OUT / f"{asset}{suffix}.svg").write_text(paint(asset, small), encoding="utf-8")
    write_catalog()
    print(f"Wrote {len(OBJECTS) * 2} illustrations and catalog to {OUT}")


if __name__ == "__main__":
    main()
