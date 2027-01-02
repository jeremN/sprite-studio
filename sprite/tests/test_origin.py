"""Check both provenance masks against the exported layers and donor views."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

for folder in map(Path,sys.argv[1:]):
    for name,n in [('Nox',48),('Chevalier',32)]:
        def load(tag):
            with Image.open(folder/(name+tag+'.png')) as im:
                return np.array(im.convert('RGBA')).copy().view('<u4').reshape(-1,n,8,n)
        for tags in [('Visible','Full','Origin'),('Outfit','Dressed','DressOrigin')]:
            visible,full,mask=map(load,tags)
            assert visible.shape==full.shape==mask.shape
            assert np.array_equal(mask!=0,(full!=0)&(visible==0))
            direct=mask==0xffc2de6b
            inferred=mask==0xffb16aff
            assert np.array_equal(mask!=0,direct|inferred)
            print(folder,name,tags[2],direct.sum(),inferred.sum())
            assert direct.any() and inferred.any()
            if tags[2]=='Origin':
                for i in range(len(visible)):
                    for d in range(8):
                        donors=np.delete(visible[i],d,axis=1)
                        values=full[i,:,d][direct[i,:,d]]
                        assert np.isin(values,donors).all(),(name,i,d)
