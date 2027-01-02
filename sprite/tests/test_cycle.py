"""Compare eight source headings and sixteen exports across two builds."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

def ring(path):
    with Image.open(path) as im:
        pixels=np.array(im.convert('RGBA')).copy().view('<u4')
    w=len(pixels)//32
    return pixels.reshape(32,w,8,w).transpose(0,2,1,3)

def isolated(a,axis):
    prev=np.roll(a,1,axis)
    return (prev!=0)&(a!=0)&(prev!=a)&(prev==np.roll(a,-1,axis))

def stats(a):
    angular=isolated(a,0)
    angular[::4]=False
    temporal=isolated(a,1)
    return np.array([angular.sum(),temporal.sum(),(angular&temporal).sum()])

assert len(sys.argv)==5
for before,after in zip(sys.argv[1:3],sys.argv[3:5]):
    for name in ['Nox','Chevalier']:
        old=np.zeros(3,dtype=int)
        new=old.copy()
        for move in ['Marche','Course','Repos','Saut']:
            path=name+move+'-32x8.png'
            a,b=[ring(Path(d)/path) for d in (before,after)]
            assert np.array_equal(a[::4],b[::4]),path
            assert np.array_equal(a!=0,b!=0),path
            changed=a!=b
            for axis in (0,1):
                for step in (1,-1):
                    assert np.all(np.roll(a,step,axis)[changed]==b[changed]),path
            assert (stats(b)<=stats(a)).all(),path
            old+=stats(a)
            new+=stats(b)
        print(after,name,old,'->',new)
        assert np.all(new<old)
