"""Seed 187 reference regression. Compare production payloads independently of UI thumbnails."""
import os, hashlib, json, pathlib, zipfile
from PIL import Image
from io import BytesIO
import numpy as np
def compare(path):
    result={}
    with zipfile.ZipFile(path) as b, zipfile.ZipFile('evidence/'+path.name) as a:
        assert not b.testzip()
        old=json.loads(a.read('asset.json'))
        new=json.loads(b.read('asset.json'))
        assert old['params']==new['params'] and new['seed']==187
        for key in ['triangles','materials','bones','clips','grid','start','exit','solid','tiles','directions','actions','frameMs','columns','cell','frameSizes','pivot','blend']:
            if key in old: assert new.get(key)==old[key],(path,key)
        assert set(old['bytes'])==set(new['bytes'])
        for name in old['bytes']:
            raw=b.read(name);ref=a.read(name)
            assert len(raw)==new['bytes'][name]
            if name in ['preview.png','front.png','side.png','back.png']:
                im=Image.open(BytesIO(raw));im.load()
                assert im.getbbox()
                if name!='preview.png':assert im.width>=584 and im.height>=426
                continue
            if raw==ref:result[name]=hashlib.sha256(raw).hexdigest()
            else:
                assert name.endswith('.png'),(path,name)
                x=np.array(Image.open(BytesIO(raw)).convert('RGBA'),dtype=float)
                y=np.array(Image.open(BytesIO(ref)).convert('RGBA'),dtype=float)
                assert x.shape==y.shape
                delta=np.abs(x-y)
                assert delta.max()==0,(path,name,delta.max())
                result[name]='decoded RGBA identical'
    return result
out=sorted(pathlib.Path(os.environ.get("RESULT_DIR","m01/generated")).glob('R0*.zip'))
assert len(out)==18,len(out)
report={p.stem:compare(p) for p in out}
pathlib.Path(os.environ.get("QUALITY","m01/quality.json")).write_text(json.dumps(report,indent=2))
print(len(report),'bundles,',sum(len(x) for x in report.values()),'payloads')
