"""Count opaque A-B-A color changes at a fixed heading over the eight poses."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

def count(path):
    with Image.open(path) as image:
        a=np.array(image.convert('RGBA')).copy().view('<u4')
    w=a.shape[1]//8
    ring=a.reshape(32,w,8,w).transpose(0,2,1,3)
    left,right=np.roll(ring,1,axis=1),np.roll(ring,-1,axis=1)
    return int(((ring!=0)&(left!=0)&(left==right)&(left!=ring)).sum())

for folder in sys.argv[1:]:
    for name in ['Nox','Chevalier']:
        totals={move:count(Path(folder)/(name+move+'-32x8.png'))
                for move in ['Marche','Course','Repos','Saut']}
        print(folder,name,totals,sum(totals.values()))
