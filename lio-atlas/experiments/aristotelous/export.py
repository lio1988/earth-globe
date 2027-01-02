"""Rebuild the city with the 69 Aristotelous profiles substituted in place.

Run python export.py with numpy and these four files in the current directory:
    city.glb, triangles.csv, check-square.csv, detail.json.
detail.json holds Pass4 ENU faces and embedded procedural PNG/JPEG textures.
Output: city-aristo.glb and triangles-aristo.csv. No network or GL driver needed.
"""
from collections import Counter, defaultdict
from pathlib import Path
import base64
import csv
import json
import struct
import numpy as np


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def encode_json(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8')


def csv_rows(filename):
    with open(filename, encoding='utf-8-sig', newline='') as fp:
        return list(csv.DictReader(fp))


def read_base():
    buf = Path('city.glb').read_bytes()
    magic, version, total, n, jtag = struct.unpack_from('<4sIII4s', buf)
    require((magic, version, total, jtag) == (b'glTF', 2, len(buf), b'JSON'), 'Invalid source GLB')
    doc = json.loads(buf[20:20+n])
    size, btag = struct.unpack_from('<I4s', buf, 20+n)
    require(btag == b'BIN\0' and size == len(buf)-28-n == doc['buffers'][0]['byteLength'], 'Invalid source BIN')
    payload = memoryview(buf)[28+n:]
    require(len(doc['meshes']) == 1 and len(doc['meshes'][0]['primitives']) == 2, 'Expected city.glb from the municipal test')

    def read_accessor(ix, width, dtype, ctype):
        acc = doc['accessors'][ix]
        view = doc['bufferViews'][acc['bufferView']]
        require('byteStride' not in view and acc['componentType'] == ctype, 'Unexpected source layout')
        offset = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        return np.frombuffer(payload, dtype=dtype, count=width*acc['count'], offset=offset).reshape(-1, width)

    arrays = []
    for prim in doc['meshes'][0]['primitives']:
        pos = read_accessor(prim['attributes']['POSITION'], 3, '<f4', 5126)
        indices = read_accessor(prim['indices'], 1, '<u4', 5125).reshape(-1, 3)
        require(prim.get('mode', 4) == 4 and indices.max() < len(pos), 'Bad source mesh')
        arrays.append((pos, indices, prim['material']))
    return doc, arrays


class Output:
    def __init__(self, base):
        self.binary = bytearray()
        self.mapping = []
        self.first = 0
        self.vertices = 0
        self.meshes = [{'name': name, 'primitives': []} for name in ('Thessaloniki and Triandria', 'Aristotelous')]
        self.doc = {
            'asset': {**base['asset'], 'generator': 'World Mirror / Aristotelous 01'},
            'scene': 0, 'scenes': [{'nodes': [0, 1]}],
            'nodes': [{'name': mesh['name'], 'mesh': i} for i, mesh in enumerate(self.meshes)],
            'meshes': self.meshes, 'materials': list(base['materials']),
            'accessors': [], 'bufferViews': [], 'images': [], 'textures': [],
            'samplers': [{'wrapS': 10497, 'wrapT': 10497, 'minFilter': 9987, 'magFilter': 9729}],
            'extras': {**base['extras'],
                       'details': 'Flat ground. 27,371 original building volumes and 69 local profiles. Approximate architectural details and procedural textures. No photographic surfaces.',
                       'square': {'origin_lon_lat': [22.94091, 40.63234],
                                  'mapping': 'triangles-aristo.csv',
                                  'units': 'metres', 'profiles': 69,
                                  'credit': 'Pass4 / Lio Atlas · © OpenStreetMap contributors, ODbL 1.0'}}}
        self.base = {}

    def block(self, data, target=None):
        views = self.doc['bufferViews']
        item = {'buffer': 0, 'byteOffset': len(self.binary), 'byteLength': len(data)}
        if target:
            item['target'] = target
        views.append(item)
        self.binary.extend(data)
        self.binary.extend(b'\0' * (-len(self.binary) % 4))
        return len(views)-1

    def accessor(self, data, kind):
        scalar = kind == 'SCALAR'
        data = np.ascontiguousarray(data, dtype='<u4' if scalar else '<f4')
        require(data.size and np.isfinite(data).all(), 'Bad vertex/index data')
        acc = self.doc['accessors']
        acc.append({'bufferView': self.block(data.tobytes(), 34963 if scalar else 34962),
                    'componentType': 5125 if scalar else 5126, 'count': len(data), 'type': kind,
                    'min': np.atleast_1d(data.min(0)).tolist(), 'max': np.atleast_1d(data.max(0)).tolist()})
        return len(acc)-1

    def material(self, name, uri):
        header, encoded = uri.split(',', 1)
        require(header in ('data:image/png;base64', 'data:image/jpeg;base64'), 'Texture must be PNG or JPEG')
        mime = header[5:-7]
        data = base64.b64decode(encoded, validate=True)
        signature = b'\x89PNG\r\n\x1a\n' if mime == 'image/png' else b'\xff\xd8'
        require(data.startswith(signature), 'Incorrect texture header')
        ix = len(self.doc['images'])
        self.doc['images'].append({'bufferView': self.block(data), 'mimeType': mime, 'name': name})
        self.doc['textures'].append({'source': ix, 'sampler': 0})
        mat = {'name': name, 'doubleSided': True, 'pbrMetallicRoughness': {
            'baseColorTexture': {'index': ix}, 'metallicFactor': 0.0, 'roughnessFactor': 0.9}}
        if name in ('balusters', 'crown'):
            mat.update(alphaMode='MASK', alphaCutoff=124/255)
        self.doc['materials'].append(mat)
        return len(self.doc['materials'])-1

    def primitive(self, mesh, material, v, t):
        require(t.ndim == 2 and t.shape[1] == 3 and t.max() < len(v), 'Index out of bounds')
        require(np.min(v[:, 1]) >= 0, 'Geometry extends below its base')
        a, b, c = v[t, :3].astype('f8').transpose(1, 0, 2)
        require(np.all(np.linalg.norm(np.cross(b-a, c-a), axis=1) > 0), 'Zero-area triangle')
        attrs = {'POSITION': self.accessor(v[:, :3], 'VEC3')}
        if mesh == 1:
            attrs['TEXCOORD_0'] = self.accessor(v[:, 3:5], 'VEC2')
            attrs['COLOR_0'] = self.accessor(np.repeat(v[:, 5:6], 3, axis=1), 'VEC3')
        self.meshes[mesh]['primitives'].append({
            'material': material, 'attributes': attrs, 'indices': self.accessor(t.ravel(), 'SCALAR'), 'mode': 4})
        self.first += len(t)
        self.vertices += len(v)

    def record(self, mesh, material, uid, osm, first, n, heights):
        base = self.base.get(uid, {})
        self.mapping.append([uid, osm, base.get('city_id', ''), base.get('height_source', ''),
                             base.get('height_m', ''), mesh, len(self.meshes[mesh]['primitives']),
                             self.doc['materials'][material]['name'], first, n, self.first+first,
                             round(float(heights.min()), 5), round(float(heights.max()), 5)])

    def save(self):
        require(sum(r[9] for r in self.mapping) == self.first, 'Incorrect triangle tally')
        require(len({r[0] for r in self.mapping if r[0] != 'public'}) == 27440, 'Unexpected ID count')
        require(all(a[10]+a[9] == b[10] for a, b in zip(self.mapping, self.mapping[1:])), 'Non-contiguous mapping')
        self.doc['buffers'] = [{'byteLength': len(self.binary)}]
        payload = encode_json(self.doc)
        payload += b' ' * (-len(payload) % 4)
        head = struct.pack('<4sIII4s', b'glTF', 2, 28+len(payload)+len(self.binary), len(payload), b'JSON')
        with open('city-aristo.glb', 'wb') as fp:
            fp.write(head)
            fp.write(payload)
            fp.write(struct.pack('<I4s', len(self.binary), b'BIN\0'))
            fp.write(self.binary)
        with open('triangles-aristo.csv', 'w', encoding='utf-8', newline='') as fp:
            writer = csv.writer(fp)
            writer.writerow('id osm_id city_id eubucco_height_source eubucco_height_m mesh primitive material first_triangle triangle_count global_first_triangle min_y_m max_y_m'.split())
            writer.writerows(self.mapping)


def write_base(out, arrays, repl):
    rows = csv_rows('triangles.csv')
    out.base = {row['id']: row for row in rows}
    require(len(rows) == len(out.base) == 27440 and set(repl.values()) <= out.base.keys(), 'Unknown or duplicate EUBUCCO IDs')
    remove = set(repl.values())
    for k, (v, t, mat) in enumerate(arrays):
        group = sorted((r for r in rows if int(r['primitive']) == k), key=lambda r: int(r['first_triangle']))
        take = np.ones(len(t), dtype=bool)
        cursor = written = 0
        for r in group:
            n = int(r['triangle_count'])
            require(int(r['first_triangle']) == cursor and n > 0, 'Unexpected base triangle range')
            if r['id'] in remove:
                take[cursor:cursor+n] = False
            else:
                out.record(0, mat, r['id'], '', written, n, v[t[cursor:cursor+n], 1])
                written += n
            cursor += n
        require(cursor == len(t), 'Missing base triangle ranges')
        # Remove the orphan vertices too, rather than leaving invisible geometry in the bounds.
        kept = t[take]
        use = np.zeros(len(v), dtype=bool)
        use[kept] = True
        remap = np.cumsum(use, dtype=np.uint32)-1
        out.primitive(0, mat, v[use], remap[kept])


def clip_triangle(points):
    """Clip each source triangle to the ground plane, interpolating both UVs."""
    prev = points[-1]
    result = []
    for cur in points:
        if (prev[2] < 0) != (cur[2] < 0):
            t = prev[2] / (prev[2]-cur[2])
            p = [a + t*(b-a) for a, b in zip(prev, cur)]
            p[2] = 0.
            result.append(p)
        if cur[2] >= 0:
            result.append(cur)
        prev = cur
    for i in range(2, len(result)):
        yield result[0], result[i-1], result[i]


def unpack(face):
    pts = [list(p)+list(uv) for p, uv in zip(face['pts'], face['uv'])]
    require(len(pts) in (3, 4) and all(len(p) == 5 for p in pts), 'Bad face')
    brightness = min(1.0, max(0.0, float(face.get('light', 1)))) ** 2.2
    for i in range(2, len(pts)):
        for tri in clip_triangle((pts[0], pts[i-1], pts[i])):
            # glTF uses top-left UVs, no image or V-axis reversal.
            yield [(-7.99531246 + .99968824*x - .02206129*y, z,
                    -37.45351096 - .02206135*x - .99968824*y, u, v, brightness)
                   for x, y, z, u, v in tri]


def write_square(out, detail, repl):
    groups = defaultdict(lambda: defaultdict(list))
    for face in detail['faces']:
        key = face['owner']
        require(key == 'public' or key in repl, 'Unmatched owner ' + str(key))
        groups[face['tex']][key].extend(unpack(face))
    counts = Counter()
    for texture, owners in sorted(groups.items()):
        spans = []
        for owner, raw in sorted(owners.items()):
            if not raw:
                continue
            t = np.asarray(raw, dtype='<f4')
            a, b, c = t[:, :, :3].astype('f8').transpose(1, 0, 2)
            # Skip degenerate quads, clip endpoints, and slivers lost to float32 rounding.
            t = t[np.linalg.norm(np.cross(b-a, c-a), axis=1) > 1e-8]
            if len(t):
                spans.append((owner, t))
        if not spans:
            continue
        mat = out.material(texture, detail['textures'][texture])
        start = 0
        for owner, t in spans:
            uid = repl.get(owner, 'public')
            out.record(1, mat, uid, owner if owner != 'public' else '', start, len(t), t[:, :, 1])
            counts[owner] += len(t)
            start += len(t)
        v, inverse = np.unique(np.concatenate([t for _, t in spans]).reshape(-1, 6), axis=0, return_inverse=True)
        out.primitive(1, mat, v, inverse.reshape(-1, 3))
    require(set(repl) <= counts.keys(), 'Missing profiles: ' + str(sorted(set(repl)-counts.keys())))
    return counts


def main():
    matches = csv_rows('check-square.csv')
    repl = {m['osm_id']: m['eubucco_id'] for m in matches}
    require(len(matches) == len(repl) == len(set(repl.values())) == 69, 'Expected exactly 69 distinct pairs')
    require(min(float(m['iou']) for m in matches) >= .98, 'Weak footprint correspondence')
    detail = json.loads(Path('detail.json').read_bytes())
    base, arrays = read_base()
    out = Output(base)
    write_base(out, arrays, repl)
    basic = out.first
    counts = write_square(out, detail, repl)
    out.save()
    print(encode_json({'profiles': len(repl), 'base_triangles': basic,
                       'square_triangles': sum(counts.values()), 'total_triangles': out.first,
                       'vertices': out.vertices, 'textures': len(out.doc['textures']),
                       'olympion_triangles': counts['w26751274'], 'electra_triangles': counts['w144215746'],
                       'public_triangles': counts['public']}).decode())


if __name__ == '__main__':
    main()
