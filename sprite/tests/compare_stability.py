"""Compare exports of the same projects before and after angular filtering."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

def read(path):
    rgba = np.asarray(Image.open(path).convert('RGBA'))
    w = rgba.shape[1] // 8
    return rgba.reshape(32, w, 8, w, 4).transpose(0, 2, 1, 3, 4)

def flashes(ring):
    prev, following = np.roll(ring, 1, axis=0), np.roll(ring, -1, axis=0)
    opaque = (ring[..., 3] != 0) & (prev[..., 3] != 0)
    blink = opaque & (prev == following).all(-1) & (prev != ring).any(-1)
    return int(blink[np.arange(32) % 4 != 0].sum())

before, after = map(Path, sys.argv[1:])
for name in ['Nox', 'Chevalier']:
    old = new = 0
    for move in ['Marche', 'Course', 'Repos', 'Saut']:
        filename = f'{name}{move}-32x8.png'
        a, b = read(before / filename), read(after / filename)
        assert np.array_equal(a[::4], b[::4]), filename
        assert np.array_equal(a[..., 3], b[..., 3]), filename
        assert flashes(b) <= flashes(a), filename
        old += flashes(a)
        new += flashes(b)
    print(name, old, '->', new, f'({(new-old)/old:.1%})' if old else '')
