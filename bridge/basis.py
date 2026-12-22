"""Repair exceptional zero MikkTSpace tangents at small bevel triangles."""
import struct,json,sys
from pathlib import Path
import numpy as np
def check(path):
 b=bytearray(Path(path).read_bytes())
 length=struct.unpack_from('<I',b,12)[0]
 g=json.loads(b[20:20+length])
 def read(i):
  a=g['accessors'][i];view=g['bufferViews'][a['bufferView']]
  w={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
  return np.frombuffer(b,offset=28+length+view.get('byteOffset',0)+a.get('byteOffset',0),dtype={5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],count=a['count']*w).reshape(-1,w)
 for m in g['meshes']:
  for prim in m['primitives']:
   a=prim['attributes']
   p,n,uv,t=[read(a[k]) for k in ['POSITION','NORMAL','TEXCOORD_0','TANGENT']]
   indices=read(prim['indices']).reshape(-1,3)
   x,y,z=p[indices].transpose(1,0,2).astype(float)
   area=np.linalg.norm(np.cross(y-x,z-x),axis=1)
   assert area.min()>0,(path,m['name'],area.min())
   mask=np.linalg.norm(t[:,:3],axis=1)<.9
   if not mask.any():continue
   print('Repaired',path,m['name'],mask.sum())
   for i,j,k in indices[mask[indices].any(axis=1)]:
    a1,b1=uv[j]-uv[i];a2,b2=uv[k]-uv[i]
    d=a1*b2-a2*b1
    for h in (i,j,k):
     if not mask[h]:continue
     v=((p[j]-p[i])*b2-(p[k]-p[i])*b1)*np.sign(d)
     v-=n[h]*np.dot(n[h],v)
     if np.linalg.norm(v)<1e-15:v=np.cross(n[h],np.eye(3)[np.argmin(abs(n[h]))])
     t[h,:3]=v/np.linalg.norm(v)
     mask[h]=False
 Path(path).write_bytes(b)
if __name__=='__main__':
 for path in sys.argv[1:]:check(path)
