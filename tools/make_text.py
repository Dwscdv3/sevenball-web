"""Rasterize the program's fixed labels with Windows GDI, without embedding fonts.

This optional regeneration step needs MS Sans Serif, SimSun and SimHei. Once generated, the PNG can be reused across builds.
"""
import ctypes as C
from ctypes import wintypes as W
from hashlib import sha256
from pathlib import Path
import json
from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / 'web' / 'src' / 'assets'
FORM = json.loads((ASSETS / 'form.json').read_text(encoding='utf-8'))
GDI, USER = C.windll.gdi32, C.windll.user32
FACE, SKY, MAROON = 'f0f0f0', 'a6caf0', '800000'
YELLOW, CREAM, BLACK = 'ffff00', 'fffbf0', '000000'
SONG, HEI, SANS = '宋体', '黑体', 'MS Sans Serif'
REFERENCE_RGB = 'eb97b49c1253231d7eb02c4a84dff0b5e6701fbf647806b2aebed469b17a01e2'


def colorref(rgb):
    return int.from_bytes(bytes.fromhex(rgb), 'little')


def render(width, height, background, runs):
    """Draw (x, y, text, font, height, color) runs to an opaque RGB DIB."""
    src = USER.GetDC(0)
    dc = GDI.CreateCompatibleDC(src)
    bmp = GDI.CreateCompatibleBitmap(src, width, height)
    old = GDI.SelectObject(dc, bmp)
    try:
        GDI.SetBkColor(dc, colorref(background))
        GDI.ExtTextOutW(dc, 0, 0, 2, C.byref(W.RECT(0, 0, width, height)), None, 0, None)
        GDI.SetBkMode(dc, 1)
        for x, y, text, font, h, color in runs:
            handle = GDI.CreateFontW(-h, 0, 0, 0, 400, 0, 0, 0, 1, 0, 0, 0, 0, font)
            previous = GDI.SelectObject(dc, handle)
            try:
                GDI.SetTextColor(dc, colorref(color))
                if not GDI.TextOutW(dc, x, y, text, len(text)):
                    raise OSError(f'TextOutW failed for {text!r}')
            finally:
                GDI.SelectObject(dc, previous)
                GDI.DeleteObject(handle)
        GDI.SelectObject(dc, old)
        pixels = C.create_string_buffer(width * height * 4)
        header = (C.c_int32 * 12)(40, width, -height, 0x200001)
        if not GDI.GetDIBits(dc, bmp, 0, height, pixels, header, 0):
            raise OSError('GetDIBits failed')
        data = pixels.raw
        if runs[0][3] == HEI:
            # TLabel red on clBtnFace and our memory DC differ by one unit at
            # two of the seven GDI coverage levels in the blue/green channels.
            data = data.translate(bytes.maketrans(bytes([54, 135]), bytes([53, 134])))
        return Image.frombytes('RGB', (width, height), data, 'raw', 'BGRX', 0, 1)
    finally:
        GDI.SelectObject(dc, old)
        GDI.DeleteObject(bmp)
        GDI.DeleteDC(dc)
        USER.ReleaseDC(0, src)


def generate():
    captions = FORM['captions']
    parts = {}

    def label(key, value, width, fg=BLACK, bg=FACE, font=SONG):
        parts[key] = render(width, 16, bg, [(0, 0, value, font, 16, fg)])

    label('next', captions['Label1'], 80, CREAM, MAROON)
    for key, name, ink in [('best', '总分', YELLOW), ('current', '得分', CREAM)]:
        # Separate GDI character runs reproduce the native Chinese fallback and
        # 9-pixel MS Sans Serif digits. Allow space for every digit on the web.
        parts[key] = render(138, 20, BLACK, [
            (0, -3, name, SANS, 20, ink),
            (40, 0, ': 0123456789', SANS, 16, ink),
        ])
    label('ok', captions['BitBtn1'], 32)
    label('rankTitle', captions['Label5'], 144, 'ff0000', FACE, HEI)
    label('entryTitle', captions['Label4'], 128, 'ff0000', FACE, HEI)
    parts['prompt'] = render(144, 20, FACE, [
        (4, -3, FORM['namePrompt'].strip(), SANS, 20, BLACK)
    ])
    label('rankHeader', '名  次      姓  名       分 数', 240, BLACK, SKY)
    label('rankName', '杨春林', 48, BLACK, SKY)
    label('rankDigits', '0123456789', 80, BLACK, SKY)
    for n, number in enumerate('一二三'):
        label(f'rank{n}', '第' + number + '名:', 56, BLACK, SKY)
    for key, ink, bg in [('rules', MAROON, YELLOW), ('about', YELLOW, MAROON)]:
        lines = FORM[key]
        parts[key] = render(384, 16 * len(lines), bg, [
            (0, i * 16, line, SONG, 16, ink) for i, line in enumerate(lines) if line
        ])
    atlas = Image.new('RGB', (384, sum(p.height for p in parts.values())))
    coords = {}
    y = 0
    for key, part in parts.items():
        atlas.paste(part, (0, y))
        coords[key] = [y, part.width, part.height]
        y += part.height
    # The same Windows font name can yield a different raster after font
    # smoothing changes. Never replace verified glyphs with a different set.
    target = ASSETS / 'labels.png'
    if sha256(atlas.tobytes()).hexdigest() != REFERENCE_RGB:
        if target.exists():
            with Image.open(target) as old:
                if old.size == atlas.size and sha256(old.convert('RGB').tobytes()).hexdigest() == REFERENCE_RGB:
                    print('GDI smoothing differs. Retained the verified labels.png.')
                    return
        raise RuntimeError('GDI output differs from the original. Restore web/src/assets/labels.png.')
    atlas.save(target, optimize=True)
    (ASSETS / 'labels.json').write_text(json.dumps(coords, indent=2) + '\n', encoding='utf-8')
    print('Original text raster verified.')


if __name__ == '__main__':
    generate()
