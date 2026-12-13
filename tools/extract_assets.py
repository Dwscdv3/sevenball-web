"""Extract unscaled SevenBall v1.0 art and VCL control properties."""
from io import BytesIO
import json
from pathlib import Path
from PIL import Image
from read_form import FormReader

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'web' / 'src' / 'assets'
# The identifiers are the author's Delphi names, not display color names.
ROWS = ('red', 'yellow', 'qing', 'orgen', 'green', 'black', 'blue', 'deltree')


def read_image(data):
    with Image.open(BytesIO(data)) as image:
        return image.convert('RGB')


def export():
    ASSETS.mkdir(parents=True, exist_ok=True)
    parser = FormReader((ROOT / 'work' / 'Form1.dfm').read_bytes())
    form = parser.parse()
    assets = parser.assets
    parts = {control['name']: control for control in form['children']}

    # Every sprite includes its own wood tile. Preserve the individual palettes.
    atlas = Image.new('RGB', (11 * 48, 9 * 48))
    for row, name in enumerate(ROWS):
        frames = parts[name]['Items']
        assert len(frames) == 11
        for column, frame in enumerate(frames):
            dib = assets[frame['Picture.Data']['asset']]
            assert dib.startswith(b'\x04TDIB') and not frame['Transparent']
            sprite = read_image(dib[5:])
            assert sprite.size == (48, 48)
            atlas.paste(sprite, (48 * column, 48 * row))
    atlas.paste(read_image(assets['DXDIB1.DIB.Data']), (0, 384))
    atlas.save(ASSETS / 'tiles.png', optimize=True)
    # The modern renderer only samples the resting poses and grain, not the animation.
    atlas.crop((0, 0, 48, 432)).save(ASSETS / 'rest.png', optimize=True)

    podiums = Image.new('RGB', (160, 32))
    for col, key in enumerate(('Image2', 'Image4')):
        raw = assets[f'{key}.Picture.Data']
        assert raw[:8] == b'\x07TBitmap' and raw[12:14] == b'BM'
        icon = read_image(raw[12:])
        assert icon.size == (80, 32) and icon.getpixel((0, 31)) == (0, 0, 0)
        podiums.paste(icon, (col * 80, 0))
    podiums.save(ASSETS / 'podiums.png', transparency=(0, 0, 0), optimize=True)
    checks = [assets[f'BitBtn{i}.Glyph.Data'] for i in range(1, 5)]
    assert len(set(checks)) == 1
    check = read_image(checks[0][4:])
    check.save(ASSETS / 'check.png', transparency=check.getpixel((0, 15)), optimize=True)
    with Image.open(BytesIO(assets['Form1.Icon.Data'])) as icon:
        icon.convert('RGBA').save(ASSETS / 'icon.png', optimize=True)

    # Save the complete property tree as analysis, and pack just what the UI uses.
    (ROOT / 'work' / 'form.json').write_text(
        json.dumps(form, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    controls = {}
    def add(control):
        name = control['name']
        if 'Left' in control and 'Width' in control:
            controls[name] = [control[k] for k in ('Left', 'Top', 'Width', 'Height')]
        for child in control.get('children', []):
            add(child)

    for element in form['children']:
        add(element)
    menus = parts['MainMenu1']['children']
    result = {
        'title': form['Caption'],
        'width': form['ClientWidth'],
        'height': form['ClientHeight'],
        'tick': parts['DXTimer1']['Interval'],
        'menu': [[item['Caption'], *[c['Caption'] for c in item['children']]] for item in menus],
        'bounds': controls,
        'captions': {c['name']: c['Caption'] for c in
                     [parts['Label1'], *parts['inputname']['children'], *parts['Panel1']['children']]
                     if 'Caption' in c},
        'namePrompt': parts['inputname']['children'][1]['EditLabel.Caption'],
        'maxLength': parts['inputname']['children'][1]['MaxLength'],
        'rules': parts['Panel3']['children'][0]['Lines.Strings'],
        'about': parts['Panel2']['children'][0]['Lines.Strings'],
    }
    (ASSETS / 'form.json').write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print('Exported 88 animation frames, empty tile, two podiums, icon, button and form properties.')


if __name__ == '__main__':
    export()
