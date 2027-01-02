"""Reconstruct the union of closed voxel solids from GLB face winding."""
from pathlib import Path
import sys
import numpy as np
from scipy.ndimage import label
from geometry import geometry

def occupancy(quads):
    # The first three vertices in each six-index face specify its winding.
    pitch=np.linalg.norm(quads[0,1]-quads[0,0])
    pitch=min(pitch,np.linalg.norm(quads[0,2]-quads[0,0]))
    origin=quads.min(axis=(0,1))
    coords=(quads-origin)/pitch
    assert np.max(np.abs(coords-np.rint(coords)))<.001
    v=np.rint(coords).astype(int)
    normal=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
    assert np.all(np.abs(normal).sum(1)==1)
    cuts=v.min(axis=1)
    masks=[]
    for axis in range(3):
        diff=np.zeros(v.max(axis=(0,1))+1,dtype=int)
        np.add.at(diff,tuple(cuts.T),-normal[:,axis])
        density=diff.cumsum(axis)
        assert not density.take(-1,axis).any() and density.min()>=0,'open volume'
        masks.append(density>0)
    assert np.array_equal(masks[0],masks[1]) and np.array_equal(masks[1],masks[2])
    return masks[0]

if __name__=='__main__':
    for folder in map(Path,sys.argv[1:]):
        for name in ['Nox','Chevalier']:
            solid=occupancy(geometry(folder/(name+'.glb')))
            ids,count=label(solid)
            print(folder,name,sorted(np.bincount(ids.ravel())[1:].tolist(),reverse=True))
            assert count==1,'detached volume'
