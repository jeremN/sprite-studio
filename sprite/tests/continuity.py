"""Measure changes in the 32-angle ring, including the wrap to the front."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label

for folder in sys.argv[1:]:
    print(folder)
    for name in ['Nox','Chevalier']:
        angles=[]
        fragments=0
        flashes=0
        for move in ['Marche','Course','Repos','Saut']:
            im=np.array(Image.open(Path(folder)/(name+move+'-32x8.png')).convert('RGBA'))
            w=im.shape[1]//8
            ring=im.reshape(32,w,8,w,4).transpose(0,2,1,3,4)
            adjacent=np.roll(ring,1,axis=0)
            following=np.roll(ring,-1,axis=0)
            # Interior colors that flip for exactly one intermediate heading.
            occupied=(ring[...,3]>0)&(adjacent[...,3]>0)
            blink=occupied&np.all(adjacent==following,axis=-1)&np.any(ring!=adjacent,axis=-1)
            flashes+=int(blink[np.arange(32)%4!=0].sum())
            changed=np.any(ring!=adjacent,axis=-1).sum(axis=(2,3))
            union=np.maximum(ring[...,3],adjacent[...,3]).astype(bool).sum(axis=(2,3))
            angles.extend((changed/union).ravel())
            for mask in ring[...,3].reshape(-1,w,w):
                _,count=label(mask,np.ones((3,3)))
                fragments+=int(count>1)
        print(name,'95th / max angular pixel change (%)',np.round(np.percentile(angles,[95,100])*100,2), 'mean',round(100*np.mean(angles),2),'multi-component frames',fragments,'isolated color changes',flashes)
        assert fragments == 0, (name, fragments)
