"""Collect final geometry and texture facts directly from exported binary data."""
from pathlib import Path
import json,struct,hashlib,io,sys
from PIL import Image
from gallery import names,assemble
out=Path('m02')
base=Path(sys.argv[1])
samples=out/'models'
samples.mkdir(exist_ok=True)
maps=out/'textures'
maps.mkdir(exist_ok=True)
def inspect(file,res):
    b=file.read_bytes()
    l=struct.unpack_from('<I',b,12)[0]
    g=json.loads(b[20:20+l])
    primitives=[prim for node in g['nodes'] if 'mesh' in node for prim in g['meshes'][node['mesh']]['primitives']]
    attrs=[g['accessors'][p['attributes']['POSITION']] for p in primitives]
    dims=[round(max(a['max'][i] for a in attrs)-min(a['min'][i] for a in attrs),4) for i in range(3)]
    active=sorted(set(p['material'] for p in primitives))
    mats=[g['materials'][i] for i in active]
    assert all('normalTexture' in m and m['normalTexture']['index']<len(g['images']) for m in mats)
    textures=[]
    for im in g['images']:
        view=g['bufferViews'][im['bufferView']]
        offset=l+28+view['byteOffset']
        png=b[offset:offset+view['byteLength']]
        image=Image.open(io.BytesIO(png))
        assert image.size==(res,res)
        image.verify()
        textures.append(im['name'])
        if res==1024 and not (maps/im['name']).exists():
            (maps/im['name']).write_bytes(png)
    return dict(triangles=sum(g['accessors'][p['indices']]['count']//3 for p in primitives),
                size=len(b),xyz=dims,materials=[a['name'] for a in mats],maps=textures,resolution=res,
                sha256=hashlib.sha256(b).hexdigest())
data={}
table=['# M02 · Seed 187','', 'Chromium 本機產物，尺寸為公尺。三角面只計算場景中實際使用的 primitive。標準版另選組件 B 和風格化，兩版造型不同。','',
       '|高精細模型|三角面|標準變體面數|尺寸 X × Y × Z|材質區域數|PNG 張數|GLB MiB|','|---|---:|---:|---|---:|---:|---:|']
for name in names:
    src=base/(name+'.glb')
    q=inspect(src,1024)
    small=inspect(base/(name+'-standard.glb'),1024)
    check=base/(name+'-2048.glb')
    data[name]={'fine':q,'standard_alt':small}
    if check.exists():data[name]['near']=inspect(check,2048)
    (samples/src.name).write_bytes(src.read_bytes())
    table.append(f"|[{name}](models/{src.name})|{q['triangles']:,}|{small['triangles']:,}|{' × '.join(map(str,q['xyz']))}|{len(q['materials'])}|{len(q['maps'])}|{q['size']/1048576:.2f}|")
(out/'models.json').write_text(json.dumps(data,indent=2)+'\n')
(out/'MODELS.md').write_text('\n'.join(table)+'\n')
tiles=[m+'-'+t for m in ('Metal','Hide','Wood','Stone','Bark','Cloth') for t in ('BaseColor','Normal','ORM')]
assemble('m02/textures','pbr',tiles,3,310,215)
print(len(data),'models,',len(list(maps.glob('*.png'))),'distinct named channels')
