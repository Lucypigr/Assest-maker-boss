"""Run after opening sentinel.blend to sample shoes, wrist and socket in metres."""
import bpy as b
from mathutils import Vector
rig=b.data.objects['Armature']
for clip in ['Idle','Walk','Attack']:
    rig.animation_data.action=b.data.actions[clip]
    bottoms=[];socket=[];cycle=[]
    for f in range(0,int(rig.animation_data.action.frame_range[1])+1):
        b.context.scene.frame_set(f)
        bones=rig.pose.bones
        xyz=lambda k,p:bones[k].matrix@bones[k].bone.matrix_local.inverted()@Vector(p)
        soles=[min(xyz('Foot'+s,(x,y,.002)).z for y in (-.19,.07)) for x,s in ((-.135,'L'),(.135,'R'))]
        bottoms.append(min(soles))
        socket.append((xyz('HandR',(.339,0,.728))-bones['WeaponSocket'].head).length)
        cycle.append([p.matrix.copy() for p in bones])
    seam=max(abs(a[i][j]-z[i][j]) for a,z in zip(cycle[0],cycle[-1]) for i in range(4) for j in range(4))
    print(clip,'sole range',round(min(bottoms),4),round(max(bottoms),4),'socket offset',max(socket),'loop delta',seam)
    assert max(socket)<.00001 and seam<.00001
