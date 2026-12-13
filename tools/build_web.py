"""Pack both standalone editions. No external requests or npm runtime."""
import argparse
import base64
import io
import json
import subprocess
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'web' / 'src'
ASSETS = SRC / 'assets'
OUTPUT = ROOT / 'web' / '七色彩珠-忠实复刻版.html'
MODERN = ROOT / 'web' / '七色彩珠-现代重制版.html'


def inline(filename, mime='image/png'):
    return f'data:{mime};base64,' + base64.b64encode((ASSETS / filename).read_bytes()).decode('ascii')


def webp(name):
    from PIL import Image
    with Image.open(ASSETS / name) as im:
        buf = io.BytesIO()
        rgba = im.convert('RGBA')
        rgba.save(buf, 'WEBP', lossless=True, method=6, exact=True)
        with Image.open(buf) as decoded:
            assert decoded.convert('RGBA').tobytes() == rgba.tobytes()
        if len(buf.getvalue()) >= (ASSETS / name).stat().st_size:
            return inline(name)
        return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()


def compact(html):
    header, rest = html.split('<style>', 1)
    css, rest = rest.split('</style>', 1)
    _, body = rest.split('<body>', 1)
    markup, code = body.rsplit('<script>', 1)
    code = code.rsplit('</script>', 1)[0]
    if css.lstrip().startswith('/*!'):
        notice, css = css.split('*/', 1)
        header += '<style>' + notice + '*/</style>\n'
    raw = json.dumps([css, markup, code], ensure_ascii=False).encode()
    payload = base64.b64encode(zlib.compress(raw, 9)).decode()
    assert zlib.decompress(base64.b64decode(payload)) == raw
    return header + """</head><body><noscript>请启用 JavaScript。</noscript>
<script>
(async()=>{
 const stream=new Blob([Uint8Array.from(atob('""" + payload + """'),c=>c.charCodeAt(0))])
   .stream().pipeThrough(new DecompressionStream('deflate'));
 const [css,html,js]=await new Response(stream).json();
 const style=document.createElement('style');
 style.textContent=css;
 document.head.append(style);
 document.body.innerHTML=html;
 const script=document.createElement('script');
 script.textContent=js;
 document.body.append(script);
})().catch(e=>{document.body.textContent='无法解压，请改用标准版。';console.error(e)});
</script></body></html>"""


def modern_page(tiles):
    icon = base64.b64encode((SRC / 'modern/icon.svg').read_bytes()).decode()
    modern = join('modern/index.html').replace('__ICON__', 'data:image/svg+xml;base64,' + icon)
    modern = modern.replace('__CSS__', join('modern/style.css'))
    scripts = join('lines.js', 'modern/game.js', 'modern/art.js', 'modern/view.js', 'modern/app.js')
    return modern.replace('__CODE__', scripts).replace('__ASSETS__', json.dumps({'tiles': tiles}))


def join(*files):
    return '\n'.join((SRC / f).read_text(encoding='utf-8-sig').rstrip() for f in files)


def build(release=False):
    images = {name: inline(name + '.png') for name in ('icon', 'tiles', 'podiums', 'check')}
    assets = {
        **images, 'labelsImage': inline('labels.png'), 'ding': inline('ding.wav', 'audio/wav'),
        'labels': json.loads((ASSETS / 'labels.json').read_text(encoding='utf-8')),
        'form': json.loads((ASSETS / 'form.json').read_text(encoding='utf-8')),
    }
    html = join('index.html').replace('__ICON__', images['icon'])
    html = html.replace('__CSS__', join('shell.css', 'game.css'))
    js = join('path.js', 'lines.js', 'core.js', 'shell.js', 'view.js', 'panels.js', 'app.js')
    data = json.dumps(assets, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    html = html.replace('__CODE__', js)
    pages = {OUTPUT: html.replace('__ASSETS__', data), MODERN: modern_page(inline('rest.png'))}
    if release:
        for key, name in [('tiles','tiles'), ('podiums','podiums'), ('labelsImage','labels')]:
            assets[key] = webp(name + '.png')
        flac = subprocess.check_output(['ffmpeg','-v','error','-i',str(ASSETS/'ding.wav'),
                                        '-compression_level','12','-metadata_header_padding','0',
                                        '-f','flac','pipe:1'])
        assets['ding'] = 'data:audio/flac;base64,' + base64.b64encode(flac).decode()
        packed = json.dumps(assets, ensure_ascii=False, separators=(',', ':'))
        pages[OUTPUT.with_suffix('.min.html')] = compact(html.replace('__ASSETS__', packed))
        pages[MODERN.with_suffix('.min.html')] = compact(modern_page(webp('rest.png')))
    notice = '<!--\n' + (ROOT / 'LICENSE').read_text(encoding='utf-8') + '\n-->\n'
    for path, page in pages.items():
        path.write_text(page.replace('<body>', '<body>\n' + notice, 1) + '\n', encoding='utf-8', newline='\n')
        print(f'{path.name}  {path.stat().st_size:,} bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--release', action='store_true', help='Also build lossless .min.html files')
    build(parser.parse_args().release)
