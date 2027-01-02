"""Geometry acceptance for both standard test_angles.py runs."""
import json, sys
from pathlib import Path
import numpy as np
from geometry import report

baseline=json.loads(Path(__file__).with_name('geometry-baseline.json').read_text())
views,front=map(Path,sys.argv[1:])
for mode,folder in [('views',views),('front',front)]:
    result=report(folder)
    for name,rows in result.items():
        scores=np.array([v['iou'] for v in rows])
        original=baseline[mode][name]
        previous=np.array([v['iou'] for v in original])
        published=json.loads((folder/(name+'.json')).read_text())['silhouetteIoU']
        assert np.all(np.abs(scores*100-published)<=.501), (name,scores,published)
        assert scores.mean()>=.95 and scores.mean()>=previous.mean(), (name,mode)
        assert scores.min()>=previous.min()-.001, (name,mode)
        assert sum(v['missing']+v['excess'] for v in rows)<sum(v['missing']+v['excess'] for v in original)
    (folder/'geometry.json').write_text(json.dumps(result,indent=2)+'\n')
