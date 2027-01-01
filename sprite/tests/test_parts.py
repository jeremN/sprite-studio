"""Validate partition, visibility, color provenance and hidden coverage."""
import sys
import numpy as np
from pathlib import Path
from PIL import Image
folder=Path(sys.argv[1])
def pixels(path):
    return np.asarray(Image.open(path).convert('RGBA')).copy().view('<u4')[...,0]
for name in ['Nox','Chevalier']:
    n=48 if name=='Nox' else 32
    count=11 if name=='Nox' else 10
    vis,full=[pixels(folder/(name+tag+'.png')).reshape(count,n,n*8) for tag in ('Visible','Full')]
    assert ((vis!=0).sum(axis=0)<=1).all()
    assert np.all(full[vis!=0]==vis[vis!=0])
    assert np.all(np.isin(full,np.unique(vis)))
    assert np.all((full!=0).sum(axis=(1,2))>0)
    ring=pixels(folder/(name+'Turn.png'))
    w=ring.shape[1]//8
    for i in range(8):
        tile=ring[i//2*w:(i//2+1)*w,i%2*4*w:(i%2*4+1)*w]
        def trim(a):
            y,x=np.where(a!=0)
            return a[y.min():y.max()+1,x.min():x.max()+1]
        assert np.array_equal(trim(tile),trim(vis[:,:,i*n:(i+1)*n].max(axis=0)))
    added=((full!=0)&(vis==0)).sum(axis=(1,2))
    print(name,'visible',np.count_nonzero(vis),'added',added.sum(),'per part',added)
    assert added[0]>0
