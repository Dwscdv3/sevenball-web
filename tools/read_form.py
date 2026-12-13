"""Reader for the binary Delphi form records used by sevenball.exe."""
from io import BytesIO
from pathlib import Path
import struct
import json


class FormReader:
    def __init__(self, data):
        self.reader = BytesIO(data)
        self.assets = {}

    def read(self, n):
        data = self.reader.read(n)
        if len(data) != n:
            raise EOFError(self.reader.tell())
        return data

    def byte(self):
        return self.read(1)[0]

    def integer(self, n, signed=False):
        return int.from_bytes(self.read(n), 'little', signed=signed)

    def name(self):
        return self.read(self.byte()).decode('gbk')

    def properties(self, path):
        result = {}
        while key := self.name():
            result[key] = self.value(path + '.' + key, self.byte())
        return result

    def value(self, path, tag):
        if tag == 1:
            items = []
            while kind := self.byte():
                items.append(self.value(f'{path}.{len(items)}', kind))
            return items
        if tag in (2, 3, 4, 19):
            return self.integer({2: 1, 3: 2, 4: 4, 19: 8}[tag], signed=True)
        if tag in (6, 7):
            return self.name()
        if tag in (8, 9):
            return tag == 9
        if tag == 10:
            size = self.integer(4)
            offset = self.reader.tell()
            data = self.read(size)
            self.assets[path] = data
            return {'asset': path, 'size': size, 'offset': offset}
        if tag == 11:
            names = []
            while entry := self.name():
                names.append(entry)
            return names
        if tag in (12, 18, 20):
            length = self.integer(4)
            return self.read(length * (2 if tag == 18 else 1)).decode(
                {12: 'gbk', 18: 'utf-16le', 20: 'utf-8'}[tag])
        if tag == 13:
            return None
        if tag == 14:
            items = []
            while value_type := self.byte():
                if value_type != 1:
                    raise ValueError((path, value_type))
                items.append(self.properties(f'{path}.{len(items)}'))
            return items
        if tag == 15:
            return struct.unpack('<f', self.read(4))[0]
        raise ValueError((path, tag, self.reader.tell()))

    def component(self):
        kind, name = self.name(), self.name()
        obj = {'class': kind, 'name': name, **self.properties(name)}
        children = []
        while self.byte():
            self.reader.seek(-1, 1)
            children.append(self.component())
        if children:
            obj['children'] = children
        return obj

    def parse(self):
        if self.read(4) != b'TPF0':
            raise ValueError('Missing TPF0 signature')
        form = self.component()
        if self.reader.read():
            raise ValueError('Trailing form data')
        return form


if __name__ == '__main__':
    folder = Path(__file__).resolve().parents[1] / 'work'
    parser = FormReader((folder / 'Form1.dfm').read_bytes())
    data = parser.parse()
    (folder / 'form.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    for k, d in parser.assets.items():
        print(k, len(d), d[:16])
