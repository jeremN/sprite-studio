"""Learn single-view proportions from synthetic, paired front and depth profiles."""
import os
for k in ('OPENBLAS_NUM_THREADS','OMP_NUM_THREADS','MKL_NUM_THREADS'):
    os.environ[k]='2'
import numpy as np
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler
from pathlib import Path
import json

seed=318
rng=np.random.default_rng(seed)
def generate(n):
    def u(lo,hi):return rng.uniform(lo,hi,(n,1))
    h=u(16,90).astype(int)
    head=u(.22,.54)
    shoulder=head+u(-.02,.04)
    hip=shoulder+(.93-shoulder)*u(.33,.63)
    wrist=hip+u(-.065,.070)
    skull=np.clip(head*u(.4,.72),.10,.33)
    chest=u(.08,.185)
    arm=u(.032,.086)
    leg=chest*u(.34,.62)
    offset=leg*u(.95,1.53)
    y=(np.floor((np.arange(32)+.5)*h/32)+.5)/h
    radius=0*y
    def add(t,b,r):
        nonlocal radius
        radius=np.maximum(radius,np.where((y>=t)&(y<b),r,0))
    ears=u(0,.15)*(u(0,1)<.34)
    add(0,ears,skull*u(.73,1.13))
    add(ears,head,skull*(1-u(0,.33)*(y<ears+.065)-u(0,.23)*(y>head-.055)))
    add(head-.04,shoulder+.02,chest*.75)
    add(shoulder,hip+.05,chest)
    add(shoulder-.01,wrist,chest+arm*(u(1.7,2.4)+.15*(y<shoulder+.055)))
    add(hip,1,leg+offset)
    add(.90,1,leg*1.25+offset)
    # Silent augmentations of outline, gear and scanline aliasing.
    radius=np.round(h*2*radius)/(2*h)
    radius+=rng.normal(0,.009,size=radius.shape)
    radius+=u(.015,.102)*(u(0,1)<.27)*(y>hip-.16)*(y<hip+.09)
    head_z=skull*u(.62,1.01)
    body_z=chest*u(.56,1.02)
    return radius,np.hstack((head,shoulder,hip,wrist,skull,chest,arm,offset,head_z,body_z))
X,Y=map(np.vstack,zip(*(generate(512) for _ in range(40))))
sx=StandardScaler().fit(X)
sy=StandardScaler().fit(Y)
model=MLPRegressor(hidden_layer_sizes=(64,32),batch_size=128,random_state=seed,early_stopping=True,max_iter=180,n_iter_no_change=12)
model.fit(sx.transform(X),sy.transform(Y))
xt,yt=generate(2500)
pred=sy.inverse_transform(model.predict(sx.transform(xt)))
def mae(x):return np.round(100*np.mean(np.abs(yt-x),axis=0),3).tolist()
report=dict(seed=seed,pool=len(X),test=len(xt),errorPct=mae(pred),meanBaseline=mae(Y.mean(axis=0)))
print(report)
def arr(x):return x.round(7).tolist()
Path('front-model.json').write_text(json.dumps(dict(mean=arr(sx.mean_),scale=arr(sx.scale_),target=arr(sy.mean_),std=arr(sy.scale_),layers=[dict(w=arr(w.T),b=arr(b)) for w,b in zip(model.coefs_,model.intercepts_)],validation=report),separators=(',',':'))+'\n')
