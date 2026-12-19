"""Reads parts of large GeoTIFFs over the internet without saving them.

Handles what the Global Wind Atlas 4 files use: tiled, ZSTD, one float32 band,
with smaller copies ("levels") of the same map. Level 0 is the full detail and
each level after it halves the detail by averaging.
"""
import struct
import threading
import time

import numcodecs
import numpy as np
import requests

TILE = 512
# Tag types: numpy code and size in bytes.
TYPES = {1: ('u1', 1), 2: ('S1', 1), 3: ('<u2', 2), 4: ('<u4', 4), 11: ('<f4', 4), 12: ('<f8', 8), 16: ('<u8', 8)}
WIDTH, HEIGHT, COMPRESSION, PREDICTOR, TILE_W, TILE_H, OFFSETS, COUNTS = 256, 257, 259, 317, 322, 323, 324, 325
SCALE, ORIGIN, NODATA = 33550, 33922, 42113
ZSTD, FLOAT_PREDICTOR = 50000, 3


# Neighbouring tiles are read together, up to about this many bytes at once.
REQUEST = 8_000_000
# Unwanted bytes worth reading to save a request.
GAP = 300_000


class Remote:
    """Byte ranges of a file."""

    def __init__(self, url):
        self.url, self.bytes, self.lock = url, 0, threading.Lock()
        self.session = requests.Session()

    def read(self, start, size):
        problem = None
        for wait in (0, 2, 5, 15, 40, 90):
            time.sleep(wait)
            try:
                r = self.session.get(self.url, headers={'Range': f'bytes={start}-{start + size - 1}'}, timeout=120)
                if r.status_code == 206 and len(r.content) == size:
                    with self.lock:
                        self.bytes += size
                    return r.content
                problem = f'status {r.status_code}'
            except requests.RequestException as e:
                problem = type(e).__name__
        raise RuntimeError(f'Could not read {self.url}: {problem}')


class Cog:
    def __init__(self, url):
        self.remote = Remote(url)
        self.head = self.remote.read(0, 1 << 16)
        order, version = struct.unpack_from('<2sH', self.head)
        assert order == b'II', 'only little-endian files'
        self.big = version == 43
        at = struct.unpack_from('<Q' if self.big else '<I', self.head, 8 if self.big else 4)[0]
        self.levels = []
        while at:
            tags, at = self._tags(at)
            assert tags[COMPRESSION][0] == ZSTD and tags[TILE_W][0] == tags[TILE_H][0] == TILE
            assert PREDICTOR not in tags or tags[PREDICTOR][0] in (1, FLOAT_PREDICTOR)
            self.levels.append(tags)
        first = self.levels[0]
        self.pixel = float(first[SCALE][0])
        self.west, self.north = (float(v) for v in first[ORIGIN][3:5])
        text = b''.join(first[NODATA].tolist()) if NODATA in first else b'nan'
        self.nodata = float(text.split(b'\0')[0])

    def _bytes(self, at, size):
        return self.head[at:at + size] if at + size <= len(self.head) else self.remote.read(at, size)

    def _tags(self, at):
        count_code, count_size, entry, inline = ('<Q', 8, 20, 8) if self.big else ('<H', 2, 12, 4)
        pointer = '<Q' if self.big else '<I'
        n = struct.unpack(count_code, self._bytes(at, count_size))[0]
        block = self._bytes(at + count_size, n * entry + inline)
        tags = {}
        for i in range(n):
            e = block[i * entry:(i + 1) * entry]
            tag, kind = struct.unpack_from('<HH', e)
            count = struct.unpack_from(pointer, e, 4)[0]
            if kind not in TYPES:
                continue
            code, size = TYPES[kind]
            raw = e[-inline:]
            if count * size > inline:
                raw = self._bytes(struct.unpack(pointer, raw)[0], count * size)
            tags[tag] = np.frombuffer(raw[:count * size], code)
        return tags, struct.unpack_from(pointer, block, n * entry)[0]

    def shape(self, level):
        return int(self.levels[level][HEIGHT][0]), int(self.levels[level][WIDTH][0])

    def step(self, level):
        """Degrees per pixel."""
        return self.pixel * self.shape(0)[1] / self.shape(level)[1]

    def tiles(self, level, wanted, pool):
        """{(row, col): values} for several tiles, with NaN for no data."""
        tags, across = self.levels[level], -(-self.shape(level)[1] // TILE)
        places = {(r, c): (int(tags[OFFSETS][r * across + c]), int(tags[COUNTS][r * across + c])) for r, c in wanted}
        groups = []
        for (at, size), tile in sorted((place, tile) for tile, place in places.items() if place[1]):
            if groups and 0 <= at - groups[-1][1] <= GAP and at + size - groups[-1][0] <= REQUEST:
                groups[-1][1] = at + size
                groups[-1][2].append(tile)
            else:
                groups.append([at, at + size, [tile]])

        def fetch(group):
            start, end, tiles = group
            data = self.remote.read(start, end - start)
            return {t: self._decode(level, data[places[t][0] - start:][:places[t][1]]) for t in tiles}
        out = {t: np.full((TILE, TILE), np.nan, np.float32) for t, (_, size) in places.items() if not size}
        for part in pool.map(fetch, groups):
            out.update(part)
        return out

    def _decode(self, level, data):
        tags = self.levels[level]
        data = np.frombuffer(numcodecs.Zstd().decode(data), 'u1')
        if PREDICTOR in tags and tags[PREDICTOR][0] == FLOAT_PREDICTOR:
            # Rows hold all first bytes, then all second bytes, as differences.
            planes = np.cumsum(data.reshape(TILE, TILE * 4), axis=1, dtype='u1').reshape(TILE, 4, TILE)
            data = planes[:, ::-1].transpose(0, 2, 1).copy()
        values = np.frombuffer(data.tobytes(), '<f4').reshape(TILE, TILE).copy()
        values[values == np.float32(self.nodata)] = np.nan
        return values
