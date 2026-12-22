"""Blender 4.3.2. Run from repo root, see TESTING.md."""
import bpy as b, bmesh,json,os,sys,random
from math import atan2,acos,degrees,sin,cos,pi,radians
from mathutils import Vector
import numpy as np
cfg=json.load(open(sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'bridge/spec.json'))
for k,lo,hi in [('bevel',.001,.006),('spires',3,8),('guard',.8,1.2),('steel',.4,.95),('seed',0,999999)]:
    if not lo<=cfg[k]<=hi: raise ValueError(k)
rng=random.Random(cfg['seed'])
out=os.path.abspath('public/')
tau=2*pi
def reset():
    global mats,parts,bone
    b.ops.wm.read_factory_settings(use_empty=True)
    mats={};parts={};bone=''
    for name,col,metal,rough in [
        ('Steel','647b96',cfg['steel'],.32),('Edge','d3e4ee',.77,.23),('Night','19233a',.55,.38),
        ('Brass','dfa456',.72,.29),('Hide','522838',0,.73),('Wine','98223a',0,.7),
        ('Soul','38ffe5',.16,.16),('Slate','4c5164',.07,.86),('Ash','737486',0,.76),
        ('Oak','703c2d',0,.64),('Tile','263356',.15,.43),('Light','ff922e',0,.19)]:
        m=b.data.materials.new(name);m.use_nodes=True
        p=m.node_tree.nodes.get('Principled BSDF')
        c=tuple((v/255)**2.2 for v in bytes.fromhex(col))+(1,)
        p.inputs['Base Color'].default_value=c;p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
        if name in ('Soul','Light'):
            p.inputs['Emission Color'].default_value=c;p.inputs['Emission Strength'].default_value=2
        mats[name]=m
def mesh(n,v,f,m,bev=0):
    d=b.data.meshes.new(n);d.from_pydata(v,[],f);d.update()
    bm=bmesh.new();bm.from_mesh(d)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if bev: bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bev,segments=2,affect='EDGES',clamp_overlap=True)
    bm.to_mesh(d);bm.free();d.update()
    o=b.data.objects.new(n,d);b.context.collection.objects.link(o);d.materials.append(mats[m])
    parts.setdefault(bone,[]).append(o)
    return o
def band(n,rows,m,N=12,bev=0):
    v=[(x+w*cos((i+.5)*tau/N),y+h*sin((i+.5)*tau/N),z) for x,y,z,w,h in rows for i in range(N)]
    f=[list(range(N)),list(range(len(v)-N,len(v)))]
    for a in range(0,len(v)-N,N):
        for i in range(N):
            j=a+(i+1)%N;f.append([a+i,j,j+N,a+i+N])
    return mesh(n,v,f,m,bev)
def ring(x,y,z,r,h,m,s=1,N=12):
    return band(m,[(x,y,z-h/2,r,r*s),(x,y,z+h/2,r,r*s)],m,N,min(h/6,.003))
def poly(n,pts,y,d,m,bev=0):
    N=len(pts)
    return mesh(n,[(x,y+j*d/2,z) for j in [-1,1] for x,z in pts],[list(range(N)),list(range(N,2*N))]+[[i,(i+1)%N,(i+1)%N+N,i+N] for i in range(N)],m,bev)
def box(x,y,z,w,d,h,m,r=0,n=''):
    return poly(n or m,[(x+i*w/2,z+j*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],y,d,m,r)
def gem(x,y,z,w,h,m='Soul',d=.012):
    return poly('Jewel',[(x-w,z),(x,z+h),(x+w,z),(x,z-h)],y,d,m,.002)
def combine(obs,name):
    b.ops.object.select_all(action='DESELECT')
    for o in obs:o.select_set(True)
    b.context.view_layer.objects.active=obs[0]
    if len(obs)>1:b.ops.object.join()
    o=obs[0];o.name=name
    b.ops.object.transform_apply(location=True,rotation=True,scale=True)
    b.ops.object.mode_set(mode='EDIT');b.ops.mesh.select_all(action='SELECT')
    b.ops.uv.smart_project(angle_limit=1.1,island_margin=.002,margin_method='ADD')
    b.ops.object.mode_set(mode='OBJECT')
    return o
def save(name):
    b.ops.object.select_all(action='SELECT')
    b.ops.wm.save_as_mainfile(filepath=out+'/'+name+'.blend',compress=True)
    b.ops.export_scene.gltf(filepath=out+'/'+name+'.glb',export_format='GLB',export_animation_mode='ACTIONS',export_force_sampling=True,export_yup=True)
def sword(wide):
    reset()
    steps=[(.11,.055),(.18,.087),(.28,.047),(.66,.065),(.87,.081),(1.08,.001)] if wide else [(.11,.047),(.22,.054),(.28,.04),(.9,.028),(1.2,.001)]
    v=[];f=[]
    for z,w in steps:
        v.extend([(w*x,y*min(.018,w*.65),z) for x,y in [(-1,0),(-.63,-.53),(0,-1),(.63,-.53),(1,0),(.63,.53),(0,1),(-.63,.53)]])
    for i in range(len(steps)-1):
        for j in range(8):
            a=i*8+j;q=i*8+(j+1)%8;f.append((a,q,q+8,a+8))
    blade=mesh('Blade',v,f+[list(range(8)),list(range(len(v)-8,len(v)))],'Steel')
    blade.data.materials.append(mats['Edge'])
    for p in blade.data.polygons:p.material_index=int(p.index%8 in (0,3,4,7))
    gem(0,0,.503,.012,.32,'Night',.037)
    for i in range(7):gem(0,0,.26+i*.056,.006,.019,'Soul' if i%3==0 else 'Brass',.039)
    combine(parts.pop(''),'Blade')
    ring(0,0,-.012,.023,.245,'Hide')
    for i in range(13):
        ring(0,0,-.122+.018*i,.024,.006,'Brass' if i%4==0 else 'Night')
    for z in [-.142,.105]:ring(0,0,z,.036,.033,'Brass')
    gem(0,0,-.192,.043,.055,'Brass',.045);gem(0,0,-.19,.021,.031,'Soul',.049)
    for s in [-1,1]:
        for i in range(3 if wide else 2):
            t=.018*i;w=cfg['guard']*(1-i*.19)
            pts=[(0,.1+t),(.082,.074+t),(.181,.12+t),(.225,.226+t if wide else .045+t),(.135,.153+t),(.074,.139+t),(0,.19+t)]
            poly('Quillon',[(s*x*w,z) for x,z in pts],0,.045-i*.011,'Brass' if i%2==0 else 'Night',cfg['bevel'])
        gem(s*.084,0,.114,.011,.02,'Night',.048)
    for r,m,d in [(.065,'Night',.057),(.05,'Brass',.064),(.034,'Soul',.069)]:gem(0,0,.14,r,r*1.43,m,d)
    combine(parts.pop(''),'Hilt')
    save('thorn' if wide else 'vow')
if not {'CHAPEL_ONLY','RIG_ONLY'} & os.environ.keys():
    for wide in (False,True):sword(wide)
def chapel():
    reset()
    for bay in (-1,0,1):
        x=bay*2.4
        # staggered masonry with a true opening
        for row in range(10):
            z=.16+row*.32
            for side in [-1,1]:
                inner=0 if (bay and row<3) or row>=9 else (.57 if row<7 else .57-(row-6)*.16)
                ends=[inner,inner+(1.2-inner)*(.36 if row%2 else .69),1.2]
                for a,c in zip(ends,ends[1:]):
                    box(x+side*(a+c)/2,0,z,c-a-.008,rng.uniform(.38,.43),.314,rng.choice(['Slate','Slate','Ash']),.014)
        combine(parts.pop(''),'Wall'+str(bay))
        for s in (-1,1):
            poly('Arch',[(x+s*u,z) for u,z in [(.54,.96 if bay else 0),(.69,.96 if bay else 0),(.69,2.25),(.41,2.74),(0,3.07),(0,2.86),(.3,2.59),(.54,2.19)]],-.2,.24,'Ash',.019)
            for z in [1,2.2]:box(x+s*.615,-.2,z,.24,.33,.124,'Brass',.01)
        gem(x,-.34,2.96,.09,.151,'Brass',.14)
        if not bay:
            for i in range(-4,5):box(i*.124,0,1.43-abs(i)*.067,.12,.21,2.86-abs(i)*.134,'Oak',.01)
            for z in [.28,1.83,2.17]:
                box(0,-.127,z,1.12,.06,.107,'Night',.014)
                for i in range(-2,3):ring(i*.21,-.16,z,.025,.05,'Brass')
            for s in [-1,1]:gem(.137*s,-.16,1.2,.069,.15,'Brass',.14)
        else:
            for i in range(-2,3):
                h=1.86-abs(i)*.246
                box(x+i*.225,0,.96+h/2,.21,.098,h,'Light',.015)
                box(x+i*.225,-.13,.96+h/2,.044,.09,h,'Night',.007)
            for z in [1,1.57,2.16]:box(x,-.13,z,1.17,.134,.07,'Night',.009)
        combine(parts.pop(''),'Window'+str(bay) if bay else 'Door')
        for s in [-1,1]:
            for j in range(cfg['spires']):
                y=1.2+s*(1.65-(j+.5)*1.65/cfg['spires'])
                a=-s*.82
                o=box(x,y,3.31+(j+.5)*1.77/cfg['spires'],2.4,2.61/cfg['spires'],.094,'Tile' if j%2 else 'Night',.014)
                from mathutils import Matrix
                t=Matrix.Translation((x,y,3.31+(j+.5)*1.77/cfg['spires']))
                o.data.transform(t@Matrix.Rotation(a,4,'X')@t.inverted())
        box(x,1.2,5.11,2.4,.23,.17,'Brass',.024)
        box(x,-.26,3.23,2.4,.32,.18,'Oak',.019)
        box(x,2.51,1.6,2.4,.24,3.2,'Slate')
        box(x,1.14,-.094,2.4,3.62,.18,'Slate',.012)
        combine(parts.pop(''),'Roof'+str(bay))
    for i in (-3,-1,1,3):
        x=i*1.2
        for z,r,h,m in [(.24,.34,.48,'Slate'),(.51,.28,.12,'Brass'),(1.75,.207,2.45,'Ash'),(2.87,.27,.12,'Brass'),(3.09,.31,.33,'Slate')]:
            ring(x,-.23,z,r,h,m,N=8)
        band('Pinnacle',[(x,-.23,3.25,.3,.3),(x,-.23,4.15,.02,.02)],'Night',8)
        gem(x,-.23,4.18,.064,.18,'Brass',.11)
        combine(parts.pop(''),'Pillar'+str(i))
        if abs(i)==3:
            poly('Gable',[(x-.1,3.2),(x+.1,3.2),(x+.1,5),(x-.1,5)],1.2,.1,'Slate')
            o=poly('End',[(-.38,3.2),(2.78,3.2),(1.2,5.03)],-x,.18,'Slate')
            o.rotation_euler.z=pi/2
            box(x,1.28,1.6,.19,2.6,3.2,'Slate')
            combine(parts.pop(''),'End'+str(i))
    for s in [-1,1]:
        x=s*2.42
        for z,r,h,m in [(.08,.36,.16,'Slate'),(.43,.145,.6,'Night'),(.72,.23,.09,'Brass'),(.93,.17,.34,'Light'),(1.12,.27,.11,'Night')]:
            ring(x,-1.08,z,r,h,m,N=8)
        for j in range(6):ring(x+.18*cos(j*tau/6),-1.08+.18*sin(j*tau/6),.93,.02,.41,'Brass')
        band('Cap',[(x,-1.08,1.17,.25,.25),(x,-1.08,1.45,.016,.016)],'Brass',8)
        combine(parts.pop(''),'Lantern'+str(s))
    for side in [-1,1]:
        x=side*3.6
        for i in range(3):
            y=.11+i*1.16
            box(x,y,1.59,.32,.21,3.16,'Oak',.018)
            for z in [.23,2.9]:box(x,y,z,.41,.32,.36,'Ash',.018)
        for j in range(9):
            for i in range(2):
                box(x, .69+i*1.16,.185+j*.351,.245,.976,.332,rng.choice(['Slate','Slate','Ash']),.01)
        for j in range(5):
            box(x,1.2,3.28+j*.34,.26,2.94-j*.55,.311,'Oak',.012)
        combine(parts.pop(''),'Buttress'+str(side))
    for i in range(-3,4):
        for j in range(9):
            box(i*1.025,2.633,.175+j*.353,1.01,.075,.338,rng.choice(['Ash','Slate','Slate']),.009)
        box(i*1.025-.507,2.69,1.623,.102,.18,3.2,'Oak',.013)
    combine(parts.pop(''),'Rear')
    save('chapel')
if 'RIG_ONLY' not in os.environ:chapel()
def sentinel():
    global bone
    reset()
    bones={}
    def joint(name,x,z,parent='',y=0):
        global bone
        bone=name;bones[name]=((x,y,z),parent)
    joint('Hips',0,.94)
    ring(0,0,.955,.208,.22,'Night',.73)
    for i in range(3):
        z=.77+i*.072
        band('Skirt',[(0,0,z,.264-i*.018,.191-i*.012),(0,0,z+.11,.221-i*.018,.167-i*.012)],'Steel' if i==2 else 'Night',12,.006)
    ring(0,0,.993,.217,.09,'Hide',.8)
    gem(0,-.174,.99,.062,.072,'Brass',.024)
    poly('Tabard',[(-.094,.935),(.094,.935),(.08,.69),(0,.603),(-.08,.69)],-.207,.028,'Wine',.004)
    gem(0,-.225,.751,.032,.071,'Brass')
    joint('Spine',0,1.02,'Hips')
    band('Cuirass',[(0,0,1.018,.187,.135),(0,0,1.31,.29,.191),(0,0,1.43,.233,.137),(0,0,1.47,.139,.119)],'Steel',12,.008)
    for i in range(3):ring(0,0,1.049+i*.061,.209+i*.019,.051,'Night',.724)
    for s in [-1,1]:
        for i in range(3):
            poly('Feather',[(s*x,z-i*.038) for x,z in [(0,1.33),(.208-i*.032,1.406),(.142-i*.03,1.335),(.01,1.291)]],-.187,.02,'Brass',.004)
    gem(0,-.202,1.289,.065,.117,'Night',.027);gem(0,-.222,1.29,.035,.075)
    for i in range(3):ring(0,0,1.449+i*.039,.239-i*.016,.055,'Wine',.85)
    joint('Head',0,1.52,'Spine')
    band('Helm',[(0,-.028,1.5,.115,.12),(0,-.01,1.66,.181,.176),(0,0,1.798,.174,.17),(0,0,1.88,.111,.116),(0,0,1.912,.036,.04)],'Night',12,.005)
    for s in [-1,1]:
        for pts,m,y in [([(0,1.642),(.145,1.707),(.112,1.572),(.028,1.513)],'Steel',-.163), ([(0,1.72),(.151,1.775),(.135,1.744),(0,1.682)],'Brass',-.175), ([(.026,1.673),(.12,1.707),(.081,1.675),(.026,1.656)],'Soul',-.186)]:
            poly('Mask',[(s*x,z) for x,z in pts],y,.024,m,.002)
        band('Crown',[(.132*s,0,1.709,.06,.079),(.205*s,.012,1.872,.053,.058),(.221*s,.07,2.044,.004,.005)],'Brass',7)
        for i in range(3):box(s*(.048+.024*i),-.178,1.58+i*.019,.009,.014,.072,'Night')
    gem(0,-.184,1.746,.036,.173,'Brass',.03);gem(0,-.205,1.783,.018,.053)
    for s in [-1,1]:
        k='L' if s<0 else 'R';x=s*.135
        joint('Thigh'+k,x,.88,'Hips')
        ring(x,0,.686,.106,.416,'Hide',1.04)
        joint('Shin'+k,x,.494,'Thigh'+k)
        band('Boot',[(x,0,.107,.079,.09),(x,0,.365,.115,.119),(x,0,.477,.101,.114)],'Steel',10,.007)
        for z in [.175,.376,.434]:ring(x,0,z,.117 if z>.2 else .098,.032,'Brass' if z==.376 else 'Night',1.08)
        gem(x,-.113,.463,.104,.127,'Night',.071);gem(x,-.155,.47,.05,.068,'Brass')
        joint('Foot'+k,x,.119,'Shin'+k)
        box(x,-.061,.069,.194,.336,.135,'Night',.039)
        for j in range(3):box(x,-.18+.069*j,.129+.016*j,.19,.087,.063,'Steel',.014)
        x=s*.339
        joint('Arm'+k,x,1.386,'Spine')
        ring(x,0,1.218,.096,.328,'Hide')
        for i in range(3):
            z=1.236+i*.079;r=.134+i*.022
            band('Shoulder',[(x,0,z,r,r),(x,0,z+.09,r*.79,r*.84),(x,0,z+.139,.046,.048)],'Night' if i==1 else 'Steel',9,.006)
            ring(x,0,z,r+.002,.025,'Brass',1,9)
        joint('Forearm'+k,x,1.064,'Arm'+k)
        band('Vambrace',[(x,0,.799,.077,.078),(x,0,1.052,.115,.112)],'Steel',9,.006)
        for z,r in [(.817,.088),(1.032,.12)]:ring(x,0,z,r,.037,'Brass')
        joint('Hand'+k,x,.8,'Forearm'+k)
        box(x,0,.735,.158,.181,.155,'Night',.032)
        for j in range(4):box(x,-.073,.682+j*.034,.136,.07,.03,'Steel',.008)
    joint('WeaponSocket',.339,.728,'HandR')
    x=.339
    box(x,0,.728,.037,.492,.037,'Hide',.007)
    gem(x,-.178,.728,.171,.049,'Brass',.051)
    for s in [-1,1]:
        o=poly('Edge',[(0,0),(.624,0),(.496,.042*s),(.071,.063*s),(0,.042*s)],0,.031,'Edge' if s>0 else 'Steel',.005)
        o.rotation_euler.z=-pi/2;o.location=(x,-.19,.728)
    box(x,-.439,.728,.035,.462,.017,'Soul')
    joint('Shield',-.339,.751,'HandL')
    for i,m in enumerate(['Brass','Night','Steel']):
        o=poly('Kite',[(u*(1-i*.094),v*(1-i*.094)) for u,v in [(-.264,.232),(0,.369),(.264,.232),(.218,-.153),(0,-.436),(-.218,-.153)]],0,.048,m,.009)
        o.location=(-.48-i*.023,0,.76);o.rotation_euler.z=-pi/2
    for i,m in enumerate(['Brass','Soul']):
        o=gem(0,0,0,.104/(i+1),.222/(i+1),m,.039);o.location=(-.56-i*.022,0,.768);o.rotation_euler.z=-pi/2
    groups={k:combine(v,'Gear' if k=='Shield' else k+'Plate') for k,v in parts.items()}
    b.ops.object.armature_add(enter_editmode=True)
    rig=b.context.object;arm=rig.data;arm.edit_bones.remove(arm.edit_bones[0])
    for k,(p,parent) in bones.items():
        j=arm.edit_bones.new(k);j.head=p;j.tail=Vector(p)+Vector((0,0,.115))
        if parent:j.parent=arm.edit_bones[parent]
    b.ops.object.mode_set(mode='OBJECT')
    for k,o in groups.items():
        g=o.vertex_groups.new(name=k);g.add(list(range(len(o.data.vertices))),1,'REPLACE')
        mod=o.modifiers.new('Skin','ARMATURE');mod.object=rig;o.parent=rig
    combine([o for k,o in groups.items() if k!='Shield'],'Sentinel')
    rig.animation_data_create()
    for clip,duration in [('Idle',48),('Walk',24),('Attack',24)]:
        action=b.data.actions.new(clip);action.use_fake_user=True;rig.animation_data.action=action
        for frame in range(0,duration+1):
            t=frame/duration;phase=t*tau;wave=sin(phase);stride=cos(phase) if clip=='Walk' else 0
            hit=sin(pi*t)**2 if clip=='Attack' else 0
            # Each planted shoe travels 44 cm in half a second at 0.88 m/s.
            drop=(.012+.032*stride**2 if clip=='Walk' else .005+.003*wave)+.052*hit
            for p in rig.pose.bones:
                k=p.name;s=1 if k.endswith('R') else -1
                rx=ry=rz=0
                if k=='Hips':
                    p.location=(0,-drop,0)
                    p.keyframe_insert('location',frame=frame)
                if k=='Spine':rx=3+2*wave+hit*9;rz=stride*6-26*hit
                if k.startswith(('Thigh','Shin','Foot')):
                    u=(t+(.5 if s<0 else 0))%1
                    y=rise=0
                    if clip=='Walk':
                        y=.88*u-.22 if u<=.5 else .22*cos(tau*(u-.5))
                        rise=0 if u<=.5 else .083*sin(tau*u)**2
                    reach=.761-drop-rise
                    knee=acos(max(-1,min(1,(reach**2+y*y-.386**2-.375**2)/(2*.386*.375))))
                    upper=atan2(y,reach)-atan2(.375*sin(knee),.386+.375*cos(knee))
                    rx=degrees(upper if k.startswith('Thigh') else knee if k.startswith('Shin') else -upper-knee)
                if k.startswith('Arm'):rx=s*stride*21-6-(97 if s==1 else 12)*hit;ry=-s*8
                if k.startswith('Forearm'):rx=-15-3*wave-(26 if s==1 else 0)*hit
                if k=='HandR':rx=hit*(122-63*cos(pi*(t-.25)*2+pi/2))
                p.rotation_mode='XYZ';p.rotation_euler=tuple(map(radians,(rx,ry,rz)));p.keyframe_insert('rotation_euler',frame=frame)
    rig.animation_data.action=b.data.actions['Idle']
    b.context.scene.frame_set(0)
    save('sentinel')
if 'CHAPEL_ONLY' not in os.environ:sentinel()
