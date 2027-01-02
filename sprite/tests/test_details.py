"""Measure missing shared colors on the three angles between each drawing."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

def ring(path):
    with Image.open(path) as im:
        data=np.array(im.convert('RGBA')).copy().view('<u4')
    w=len(data)//32
    return data.reshape(32,w,8,w).transpose(0,2,1,3)

def gaps(images):
    missing=0
    for frame in range(8):
        colors=[set(np.unique(row[frame]))-{0} for row in images]
        for d in range(0,32,4):
            common=colors[d]&colors[(d+4)%32]
            missing+=sum(len(common-colors[j]) for j in range(d+1,d+4))
    return missing

assert len(sys.argv)==5
for before,after in zip(sys.argv[1:3],sys.argv[3:5]):
    for name in ['Nox','Chevalier']:
        old=new=0
        for move in ['Marche','Course','Repos','Saut']:
            path=name+move+'-32x8.png'
            a,b=[ring(Path(d)/path) for d in (before,after)]
            assert np.array_equal(a[::4],b[::4]),path
            assert np.array_equal(a!=0,b!=0),path
            old+=gaps(a)
            new+=gaps(b)
        print(after,name,old,'->',new)
        assert new<=old
