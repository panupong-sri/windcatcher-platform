"""Adds up what Vercel installs for the API, against its 5 GB limit.

The limit needs VERCEL_SUPPORT_LARGE_FUNCTIONS=1 in the Vercel project (see README).

    .venv/bin/python scripts/check_size.py

Reads the file lists of the Linux packages from PyPI without downloading them.
Run it after changing requirements.txt.
"""
import importlib.metadata
import io
import sys
import zipfile
from pathlib import Path

import requests
from packaging.requirements import Requirement
from packaging.tags import cpython_tags
from packaging.utils import canonicalize_name, parse_wheel_filename

LIMIT, WARN = 5000, 4500
# Vercel's default Python on x86-64 Linux.
TAGS = {t for minor in range(17, 41) for t in cpython_tags((3, 12), platforms=[f'manylinux_2_{minor}_x86_64', 'manylinux2014_x86_64'])}


class RemoteFile(io.RawIOBase):
    """Just enough of a file for zipfile to read a wheel's list of contents."""

    def __init__(self, url, size):
        self.url, self.size, self.at = url, size, 0

    def readable(self):
        return True

    seekable = readable

    def tell(self):
        return self.at

    def seek(self, offset, whence=0):
        self.at = offset + (0, self.at, self.size)[whence]
        return self.at

    def readinto(self, buffer):
        end = min(self.at + len(buffer), self.size)
        if end <= self.at:
            return 0
        r = requests.get(self.url, headers={'Range': f'bytes={self.at}-{end - 1}'}, timeout=60)
        r.raise_for_status()
        buffer[:len(r.content)] = r.content
        self.at += len(r.content)
        return len(r.content)


def needed(requirements):
    """Every package the requirements pull in, with the installed versions."""
    installed = {canonicalize_name(d.metadata['Name']): d for d in importlib.metadata.distributions()}
    found, queue = {}, [Requirement(line) for line in requirements if line.strip() and not line.startswith(('#', '-'))]
    while queue:
        name = canonicalize_name(queue.pop().name)
        if name in found or name not in installed:
            continue
        found[name] = installed[name].version
        extra = [Requirement(r) for r in installed[name].requires or []]
        queue += [r for r in extra if r.marker is None or r.marker.evaluate({'extra': '', 'sys_platform': 'linux', 'python_version': '3.12'})]
    return found


def unpacked(name, version):
    files = requests.get(f'https://pypi.org/pypi/{name}/{version}/json', timeout=30).json()['urls']
    wheels = [f for f in files if f['packagetype'] == 'bdist_wheel']
    fitting = [f for f in wheels if f['filename'].endswith('-none-any.whl') or parse_wheel_filename(f['filename'])[3] & TAGS]
    if not fitting:
        raise SystemExit(f'{name} {version} has no Linux package')
    wheel = zipfile.ZipFile(io.BufferedReader(RemoteFile(fitting[0]['url'], fitting[0]['size']), 1 << 20))
    return sum(i.file_size for i in wheel.infolist()) / 1e6


if __name__ == '__main__':
    backend = Path(__file__).resolve().parents[1]
    sizes = {n: unpacked(n, v) for n, v in needed((backend / 'requirements.txt').read_text().splitlines()).items()}
    own = sum(p.stat().st_size for p in (backend / 'app').rglob('*') if p.is_file() and '__pycache__' not in p.parts) / 1e6
    total = sum(sizes.values()) + own
    for name, size in sorted(sizes.items(), key=lambda s: -s[1])[:8]:
        print(f'{size:6.0f} MB  {name}')
    print(f'{total:6.0f} MB  total, of {LIMIT} MB allowed')
    sys.exit(total > WARN)
