"""Measure the actual bind-pose GLB surface against all eight project views.

Studio's voxel faces project to axis-aligned rectangles under yaw. Evaluate
at native pixel centers, including projected pixels outside the source tile.
No pose, texture, angular filter or silhouette adjustment is applied.
"""
import base64, io, json, math, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image

def geometry(path):
    with path.open('rb') as f:
        magic,version,_,length,kind=struct.unpack('<4s4I',f.read(20))
        assert (magic,version,kind)==(b'glTF',2,0x4e4f534a)
        doc=json.loads(f.read(length))
        size,kind=struct.unpack('<II',f.read(8))
        assert kind==0x004e4942
        data=f.read(size)
    primitive=doc['meshes'][0]['primitives'][0]
    def read(index):
        a=doc['accessors'][index]
        view=doc['bufferViews'][a['bufferView']]
        off=view.get('byteOffset',0)+a.get('byteOffset',0)
        dtype={5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
        return np.frombuffer(data,dtype,a['count']*(3 if a['type']=='VEC3' else 1),off)
    vertices=read(primitive['attributes']['POSITION']).reshape(-1,3)
    indices=read(primitive['indices']).reshape(-1,6)
    assert np.all(np.isfinite(vertices))
    return vertices[indices].astype(float)

def measure(quads,url,angle):
    with Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))) as im:
        mask=np.asarray(im.convert('RGBA'))[...,3]>100
    n=len(mask)
    ys=np.nonzero(mask)[0]
    top,bottom=ys.min(),ys.max()+1
    height=bottom-top
    centers=[]
    for row in mask[top+int(.12*height):top+math.ceil(.36*height)]:
        xs=np.nonzero(row)[0]
        if len(xs): centers.append((xs[0]+xs[-1]+1)/2)
    center=sorted(centers)[len(centers)//2]
    # Pad the image so geometry outside the original canvas counts as excess.
    x,y,z=np.moveaxis(quads,-1,0)*height/1.6
    u=center+n+x*math.cos(angle)+z*math.sin(angle)
    v=bottom+n-y
    def span(coords):
        return [np.ceil(f(coords,axis=1)-.50001).astype(int) for f in (np.min,np.max)]
    l,r=span(u)
    t,b=span(v)
    assert min(l.min(),t.min())>=0 and max(r.max(),b.max())<3*n
    diff=np.zeros((3*n,3*n),dtype=int)
    for row,col,weight in [(t,l,1),(b,l,-1),(t,r,-1),(b,r,1)]:
        np.add.at(diff,(row,col),weight)
    projected=diff.cumsum(0).cumsum(1)>0
    expected=np.pad(mask,n)
    union=(expected|projected).sum()
    return dict(iou=round(float((expected&projected).sum()/union),5),
                missing=int((expected&~projected).sum()),excess=int((projected&~expected).sum()))

def report(folder):
    results={}
    for name in ['Nox','Chevalier']:
        quads=geometry(folder/(name+'.glb'))
        views=json.loads((folder/(name+'.sprite.json')).read_text())['views']
        assert len(views)==8
        values=[measure(quads,url,i*math.pi/4) for i,url in enumerate(views)]
        results[name]=values
        scores=[v['iou'] for v in values]
        print(name,round(np.mean(scores)*100,2),[round(s*100,1) for s in scores],
              'missing',sum(v['missing'] for v in values),'excess',sum(v['excess'] for v in values))
    return results

if __name__=='__main__':
    for folder in map(Path,sys.argv[1:]):
        print(folder)
        (folder/'geometry.json').write_text(json.dumps(report(folder),indent=2)+'\n')
