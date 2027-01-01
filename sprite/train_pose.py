"""Generate paired silhouette profiles and rig landmarks, fit a compact local MLP."""
import os
for name in ['OPENBLAS_NUM_THREADS','OMP_NUM_THREADS','MKL_NUM_THREADS']:
    os.environ[name]='2'
import json
from pathlib import Path
import numpy as np
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler

rng=np.random.default_rng(116)
def batch(N):
    def rand(a,b):return rng.uniform(a,b,(N,1))
    height=rand(17,65).astype(int)
    head=rand(.235,.535)
    shoulder=head+rand(.0,.055)
    hip=shoulder+(.94-shoulder)*rand(.36,.60)
    wrist=hip+rand(-.045,.085)
    elbow=shoulder+(wrist-shoulder)*rand(.42,.61)
    knee=hip+(.95-hip)*rand(.39,.60)
    headX=head*rand(.39,.72)
    headZ=headX*rand(.72,1.14)
    width=rand(.085,.20)
    depth=width*rand(.57,1.08)
    arm=rand(.037,.087)
    ax=width+arm*rand(.66,1.26)
    leg=rand(.035,.075)
    lx=leg*rand(.94,1.68)
    back=rand(.05,.23)*(rng.random((N,1))<.32)
    ears=rand(0,.15)*(rng.random((N,1))<.32)
    # Row positions from top. Each synthetic section projects into one or more intervals.
    row=(np.floor((np.arange(24)+.5)*height/24)+.5)/height
    spread=rand(.0,.08)
    y0=rand(.065,.19)
    y1=rand(.78,.93)
    tail=rand(.13,.33)*(rng.random((N,1))<.2)
    features=[]
    for angle in [0,45,90]:
        c,s=np.cos(np.deg2rad(angle)),np.sin(np.deg2rad(angle))
        size=0*row
        def slab(top,bottom,x,z,rx,rz):
            nonlocal size
            span=rx*c+rz*s
            half=abs(x)*c+abs(z)*s+span
            size=np.maximum(size,np.where((row>=top)&(row<bottom),half,0))
        cap=(1-.23*(row<y0)*rng.random((N,1)))
        slab(ears,head,0,0,headX*cap,headZ*cap)
        slab(0,ears,0,0,.81*headX,.56*headZ)
        slab(head-.02,shoulder,0,0,width*.56,depth*.62)
        slab(shoulder,hip+.05,0,0,width,depth)
        slab(shoulder+.02,hip,0,-back,width*.86,depth*.81)
        slab(shoulder-.01,wrist,ax,0,arm*(1+.25*(row<shoulder+.07)),arm)
        slab(wrist-.04,wrist+.017,ax,0,arm*1.03,arm*1.16)
        slab(hip-.01,1,lx,0,leg*(1+.25*(row>=y1)),leg*1.1)
        slab(.90,1,lx,.033,leg*1.15,leg*1.47)
        slab(hip-.1,hip+.05,tail,-tail,.05,.05)
        size=np.round(2*size*height)/(2*height)
        features.append(np.maximum(0,size+rng.normal(0,.01,size.shape)))
    return np.hstack(features),np.hstack([shoulder,elbow,wrist,hip,knee,ax,lx])
x,y=map(np.vstack,zip(*(batch(500) for _ in range(32))))
sx=StandardScaler().fit(x);sy=StandardScaler().fit(y)
net=MLPRegressor(hidden_layer_sizes=(64,32),batch_size=128,random_state=8,early_stopping=True,max_iter=150,n_iter_no_change=10)
net.fit(sx.transform(x),sy.transform(y))
test,target=batch(2000)
pred=sy.inverse_transform(net.predict(sx.transform(test)))
def mae(x):return np.round(100*np.mean(np.abs(target-x),axis=0),3).tolist()
report=dict(trainingPool=len(y),test=len(target),seed=116,maePercentHeight=mae(pred),meanBaseline=mae(y.mean(axis=0)))
print(report)
def arr(a):return a.round(7).tolist()
data=dict(x=arr(sx.mean_),xs=arr(sx.scale_),y=arr(sy.mean_),ys=arr(sy.scale_),layers=[dict(w=arr(w.T),b=arr(b)) for w,b in zip(net.coefs_,net.intercepts_)],validation=report)
Path('pose-model.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
