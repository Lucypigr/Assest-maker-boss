"""Inspect only active mesh nodes. Check deformation after factoring out axis scales."""
import json,sys,struct
from pathlib import Path
import numpy as np

def inspect(file):
    b=file.read_bytes()
    length=struct.unpack_from('<I',b,12)[0]
    g=json.loads(b[20:20+length])
    def read(i):
        a=g['accessors'][i]
        view=g['bufferViews'][a['bufferView']]
        w={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        return np.frombuffer(b,offset=28+length+view.get('byteOffset',0)+a.get('byteOffset',0),dtype={5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],count=a['count']*w).reshape(-1,w)
    points=[]
    triangles=0
    for node in g['nodes']:
        if 'mesh' not in node:continue
        for prim in g['meshes'][node['mesh']]['primitives']:
            a=prim['attributes']
            p,n,uv,t=[read(a[k]) for k in ['POSITION','NORMAL','TEXCOORD_0','TANGENT']]
            indices=read(prim['indices']).reshape(-1,3)
            x,y,z=p[indices].transpose(1,0,2).astype(float)
            face=np.cross(y-x,z-x)
            assert np.all(np.linalg.norm(face,axis=1)>0),file
            assert np.isfinite(uv).all() and np.isfinite(p).all()
            for vec in (n,t[:,:3]):
                assert np.allclose(np.linalg.norm(vec,axis=1),1,atol=1e-4),file
            points.append(p)
            triangles+=len(indices)
    return triangles,np.concatenate(points)

for file in sorted(Path(sys.argv[1]).glob('*.glb')):
    if '-' in file.stem:continue
    tris,p=inspect(file)
    print(file.name,tris,end=' ')
    for variant in ['seed','standard','edit','repeat']:
        candidate=file.with_name(file.stem+'-'+variant+'.glb')
        if not candidate.exists():continue
        n,q=inspect(candidate)
        if variant=='repeat':
            assert np.array_equal(p,q)
        elif variant=='standard':
            assert n<tris
        else:
            residual=np.max(abs((p-p.min(0))/np.ptp(p,axis=0)-(q-q.min(0))/np.ptp(q,axis=0)))
            assert residual>1e-5,(file,variant,residual)
            print(variant,round(float(residual),5),end=' ')
    print()
