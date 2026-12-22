from PIL import Image
from zipfile import ZipFile
from io import BytesIO
import numpy as np
from pathlib import Path
import os
folder=os.environ.get('RESULT_DIR','evidence')
def read(z,f):
    return np.array(Image.open(BytesIO(z.read(f))).convert('RGBA'))
with ZipFile(folder+'/R04.zip') as z:
    for n in [64,128,192]:
        a=read(z,f'sprite{n}.png')
        cells=a.reshape(12,n,8,n,4).transpose(0,2,1,3,4)
        alpha=cells[:,:,:,:,3]
        print(n,'boundary',np.count_nonzero(alpha[:,:,[0,-1],:])+np.count_nonzero(alpha[:,:,:,[0,-1]]),'unique', [len(set(c.tobytes() for c in row)) for row in cells])
        assert (alpha.sum(axis=(2,3))>0).all()
        assert all(len(set(c.tobytes() for c in row))>=3 for row in cells)
        if n==64:assert set(np.unique(alpha))=={0,255}
for i in ['','v1','v2']:
    with ZipFile(folder+'/R06'+i+'.zip') as z:
        for name in ['BaseColor','Normal','Metallic','Roughness']:
            a=read(z,name+'.png')[:,:,:3].astype(float)
            if name=='Metallic':assert (a==(0 if i else 255)).all()
            else:assert a.std()>1
            print('R06'+i,name,'opposite edge / interior mean abs difference',[(round(abs(b[0]-b[-1]).mean(),2),round(abs(np.diff(b,axis=0)).mean(),2)) for b in [a,a.transpose(1,0,2)]])
with ZipFile(folder+'/R08.zip') as z:
    for n in [128,256]:
        a=read(z,f'icons{n}.png')
        for i,s in enumerate(['sword','armor','potion','flame','frost','storm']):
            b=read(z,f'{s}{n}.png')
            assert (b==a[i//3*n:(i//3+1)*n,i%3*n:(i%3+1)*n]).all()
            assert b[0,0,3]==0 and b[:,:,3].max()==255
with ZipFile(folder+'/R07.zip') as z:
    for s in ['flame','frost','storm']:
        a=read(z,s+'.png').reshape(4,256,4,256,4).transpose(0,2,1,3,4).reshape(16,256,256,4)
        assert len(set(x.tobytes() for x in a))==16
        assert a[-1,:,:,3].max()==0
print('PNG checks passed')
