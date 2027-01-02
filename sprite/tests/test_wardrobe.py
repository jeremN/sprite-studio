"""Lossless neutral and moving garment layers, reassignment, and seam checks."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

def merge(stack):
    assert np.max(np.count_nonzero(stack,axis=0))==1
    return stack.max(axis=0)

for folder in map(Path,sys.argv[1:]):
    for name,n in [('Nox',48),('Chevalier',32)]:
        def load(tag):
            with Image.open(folder/(name+tag+'.png')) as im:
                return np.array(im.convert('RGBA')).copy().view('<u4')[...,0]
        def layers(tag):
            return load(tag).reshape(-1,n,n*8)
        visible=layers('Outfit')
        complete=layers('Dressed')
        assert len(visible)==len(complete)==7
        original=merge(layers('Visible'))
        assert np.array_equal(merge(visible),original)
        assert np.array_equal(merge(layers('Edited')),original)
        assert not np.array_equal(visible,layers('Edited'))
        assert np.array_equal(visible,layers('Restored'))
        assert np.all(complete[visible!=0]==visible[visible!=0])
        assert np.isin(complete,np.unique(original)).all()
        assert np.count_nonzero(complete)>np.count_nonzero(visible)
        walk=np.stack([load('Wear'+str(i)) for i in range(7)])
        assert np.array_equal(merge(walk),load('Marche-source')),name
        counts=np.count_nonzero(visible,axis=(1,2))
        overlap=json.loads((folder/(name+'.json')).read_text())['overlapVoxels']
        print(folder,name,counts,'interior voxels',overlap)
        assert overlap>0 and counts[2:6].min()>0
        assert bool(counts[1])==(name=='Chevalier')
        assert bool(counts[6])==(name=='Nox')
