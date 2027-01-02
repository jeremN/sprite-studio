"""Measure silhouette overlap against reserved reference views, allowing translation."""
from pathlib import Path
import sys
from PIL import Image

examples=Path(__file__).resolve().parents[1]/'exemples'
def pixels(path):
    return Image.open(path).convert('RGBA')

def mask(img):
    points={(x,y) for y in range(img.height) for x in range(img.width) if img.getpixel((x,y))[3]>=110}
    left=min(x for x,y in points)
    top=min(y for x,y in points)
    return {(x-left,y-top) for x,y in points}

def overlap(a,b):
    # Allow two pixels of residual registration error per axis.
    best=max(len(a & {(x+dx,y+dy) for x,y in b}) for dx in range(-2,3) for dy in range(-2,3))
    return best/(len(a)+len(b)-best)

for name in ['Nox','Chevalier']:
    front=pixels(examples/(name+'.png'))
    ref=pixels(examples/(name+'-directions.png'))
    sheet=pixels(Path(sys.argv[1])/(name+'-directions.png'))
    w=front.width
    assert sheet.size==ref.size==(w*8,w)
    def frame(im,d):
        return im.crop((d*w,0,(d+1)*w,w))
    assert frame(sheet,0).tobytes()==front.tobytes()
    assert {c for _,c in sheet.getcolors(65536)}<={c for _,c in front.getcolors(65536)}
    assert len({frame(sheet,d).tobytes() for d in range(8)})==8
    scores=[overlap(mask(frame(sheet,d)),mask(frame(ref,d))) for d in range(1,8)]
    print(name, 'IoU SE E NE N NO O SO', [round(s,3) for s in scores], 'mean', round(sum(scores)/7,3), 'profile mean', round((scores[1]+scores[5])/2,3))
    # Seven generated views only. Keep both the mean and the weak angles
    # above the previous release, without averaging the two actors together.
    minimum={'Nox':[.822,.766,.594,.838,.826,.760,.735],
             'Chevalier':[.889,.875,.862,1,.839,.891,.814]}[name]
    assert all(v>=m-.001 for v,m in zip(scores,minimum)),(name,scores)
    assert sum(scores)/7>={'Nox':.79,'Chevalier':.89}[name]
