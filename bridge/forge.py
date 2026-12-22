"""Blender 4.3.2. Local axes X right, -Y front, Z up. Metres.
Each connected solid gets an independent bevel. Batch by assembly and joint.
"""
import bpy as b,bmesh,random,os,sys
from math import sin,cos,pi,tau,sqrt,atan2
from mathutils import Vector,Matrix
root=os.path.abspath('public/forge')
names='sword axe knife staff helm shield chestplate wall arch roof chapel coffer bench barrel lamp rock tree sentinel'.split()
palette={'Steel':'8e9fb0','Edge':'c9d6de','Night':'253346','Brass':'c98938','Bronze':'8e482b','Hide':'592e24','Wine':'942638','Soul':'26ddff','Wood':'9a512c','Ash':'cea06a','Stone':'888592','Slate':'4b5366','Tile':'24445e','Bark':'52342a','Jade':'166e70','Moss':'596d28','Leaf':'2f8846','Granite':'716674'}
def solid(v,f,m,e=0):
 bm=bmesh.new()
 vs=[bm.verts.new(p) for p in v]
 for ids in f:bm.faces.new([vs[i] for i in ids])
 bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
 if e:
  ed=[a for a in bm.edges if a.calc_face_angle(0)>.47]
  if ed:bmesh.ops.bevel(bm,geom=ed,offset=e,segments=2 if fine else 1,affect='EDGES',clamp_overlap=True)
 bmesh.ops.triangulate(bm,faces=list(bm.faces))
 bm.normal_update()
 assert all(a.is_manifold for a in bm.edges),(part,m)
 verts,faces=groups.setdefault((part,bone),([],[]))
 bm.verts.index_update()
 off=len(verts)
 verts.extend(tuple(mat@a.co) for a in bm.verts)
 for a in bm.faces:
  if a.calc_area()<1e-13:raise ValueError((part,m,'degenerate'))
  faces.append(([off+i.index for i in a.verts],m))
 bm.free()
def loft(rows,m,e=0):
 n=len(rows[0]);k=(len(rows)-1)*n
 solid(sum(rows,[]),[list(range(n)),list(range(k,k+n))]+[[i,j,j+n,i+n] for i in range(k) for j in [i+1 if i%n!=n-1 else i+1-n]],m,e)
def lathe(x,y,rows,m,n=16,e=0):
 loft([[(x+r*cos(tau*i/n),y+(d[0] if d else r)*sin(tau*i/n),z) for i in range(n)] for z,r,*d in rows],m,e)
def poly(pts,y,d,m,e=0):
 loft([[(x,Y,z) for x,z in pts] for Y in [y-d/2,y+d/2]],m,e)
def box(x,y,z,w,d,h,m,e=0):
 poly([(x+i*w/2,z+j*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],y,d,m,e)
def orient(at,axis,ang,fn,*args):
 global mat
 old=mat
 mat=mat@Matrix.Translation(at)@Matrix.Rotation(ang,4,axis)
 fn(*args)
 mat=old
def pin(x,y,z,r,m='Brass'):
 orient((x,y,z),'X',pi/2,lathe,0,0,[(-r*.33,r),(0,r),(r*.42,r*.82),(r*.63,r*.37)],m,10 if fine else 6)
def stud(x,y,z,r,h,m='Soul'):
 loft([[(x+u*r,y+d,z+v*h) for u,v in [(1,0),(0,1),(-1,0),(0,-1)]] for d,r,h in [(0,r,h),(-r*.32,r,h),(-r*.82,r*.36,h*.39)]],m)
def rod(a,c,r,q,m,n=10):
 v=Vector(c)-Vector(a)
 orient(a,v.to_track_quat('Z','Y').to_matrix().to_quaternion().axis,v.to_track_quat('Z','Y').angle,lathe,0,0,[(0,r),(v.length,q)],m,n)
def hoop(x,y,z,r,w,m):
 n=32 if fine else 18
 v=[(x+(r+w*cos(tau*j/8))*cos(tau*i/n),y+w*sin(tau*j/8),z+(r+w*cos(tau*j/8))*sin(tau*i/n)) for i in range(n) for j in range(8)]
 solid(v,[[i*8+j,i*8+k,h*8+k,h*8+j] for i in range(n) for h in [(i+1)%n] for j in range(8) for k in [(j+1)%8]],m)
def handle(z,h,r):
 lathe(0,0,[(z,r*.95),(z+h*.48,r*1.12),(z+h,r)],'Hide',16)
 for i in range(12 if fine else 7):
  a=z+h*i/(12 if fine else 7)
  lathe(0,0,[(a,r*1.11),(a+.004,r*1.19),(a+.007,r*1.11)],'Bronze',14)
 for a in [z,z+h]:
  lathe(0,0,[(a-.012,r*1.25),(a-.007,r*1.5),(a+.007,r*1.5),(a+.012,r*1.25)],'Brass')
def blade(short=False):
 global part
 h=.44 if short else 1.02
 w=.042 if short else .055
 part='Blade'
 section=[(-1,0),(-.68,-.72),(-.27,-1),(-.14,-.66),(.14,-.66),(.27,-1),(.68,-.72),(1,0),(.68,.72),(.27,1),(-.27,1),(-.68,.72)]
 rows=[(0,1),(.08,1.04),(.14,.79),(.22,.85),(.55,.69),(.81,.53),(.94,.26),(1,.012)]
 if short:rows=[(0,.81),(.18,.65),(.54,1.12),(.71,.94),(.86,.6),(1,.015)]
 loft([[(x*w*r,y*.013*(.03 if t==1 else 1),.093+h*t) for x,y in section] for t,r in rows],'Edge')
 for s in (-1,1):
  poly([(0,.102),(s*w*.92,.112),(s*w*.43,.095+h*.18),(0,.095+h*.23)],0,.029,'Night',.001)
  poly([(0,.131),(s*w*.58,.137),(0,.097+h*.19)],0,.032,'Brass',.001)
 part='Runes'
 # Champlevé border and short mirrored sigils on the fuller.
 if fine:
  for s in [-1,1]:
   for j in range(4):
    z=.093+h*(.29+j*.123)
    poly([(s*.004,z),(s*.011,z+.019*h),(s*.004,z+.052*h),(s*.006,z+.019*h)],-.0125,.0015,'Brass')
   rod((s*.008,-.013,.093+h*.243),(s*.004,-.013,.093+h*.848),.0016,.0007,'Bronze',5)
 for i in range(11 if fine else 6):
  a=.093+h*(.26+.042*i)
  stud(0,-.0084,a,.0042*(1 if i%2 else .69),h*.014,'Soul' if i%3==0 else 'Brass')
 part='Grip'
 handle(-.108,.182,.018)
 lathe(0,0,[(-.212,.002),(-.165,.037),(-.139,.041),(-.115,.024)],'Night',8,.002)
 lathe(0,0,[(-.171,.036),(-.164,.042),(-.154,.043),(-.149,.038)],'Brass',8)
 stud(0,-.04,-.152,.013,.024)
 for s in (-1,1):
  part='Guard'
  poly([(s*x,z) for x,z in [(0,.14),(.072,.12),(.157,.162),(.126,.092),(.058,.067),(0,.035)]],0,.042,'Brass',.005)
  poly([(s*x,z) for x,z in [(.036,.106),(.115,.128),(.093,.101),(.047,.081)]],0,.045,'Night',.001)
  part='Crest.A'
  poly([(s*x,z) for x,z in [(.077,.105),(.21,.213),(.174,.124),(.111,.082)]],0,.028,'Steel',.003)
  part='Crest.B'
  hoop(.141*s,0,.094,.036,.009,'Bronze')
  part='Guard'
  if fine:
   for j in range(4):pin(s*(.055+.016*j),-.022,.097+j*.005,.004)
 stud(0,-.019,.102,.054,.084,'Night')
 stud(0,-.051,.102,.033,.064,'Brass')
 stud(0,-.068,.102,.021,.046)
def arch():
 global part
 for s in (-1,1):
  part='Pier'
  for i in range(6):
   box(s*1.04,0,.18+.32*i,.51,.68,.316,'Stone' if i%3 else 'Slate',.024)
  for z,w,h in [(.091,.73,.182),(.225,.62,.092),(1.774,.6,.119),(1.89,.71,.107)]:
   box(s*1.04,0,z,w,w+.17,h,'Slate',.017)
  for side in [-1,1]:
   x,y=s*1.04,side*.384
   lathe(x,y,[(.268,.152),(.353,.128),(.413,.108),(1.563,.116),(1.676,.157),(1.72,.157)],'Slate',12,.009)
   for z in [.367,1.573,1.635]:
    lathe(x,y,[(z,.137),(z+.032,.137)],'Brass',12,.004)
   if fine:
    for j in range(8):
     a=tau*j/8
     rod((x+.109*cos(a),y+.109*sin(a),.424),(x+.109*cos(a),y+.109*sin(a),1.55),.014,.014,'Stone',6)
 part='Vault'
 for layer,(ri,ro,d,n,m) in enumerate([(.785,.878,.81,17,'Slate'),(.88,1.235,.695,17,'Stone'),(1.234,1.322,.812,17,'Slate')]):
  for i in range(n):
   a=pi*(i+.008)/n;c=pi*(i+.992)/n
   poly([(r*cos(t),1.94+r*sin(t)) for r,t in [(ri,a),(ro,a),(ro,c),(ri,c)]],0,d,m,.009)
   if layer==1:
    t=(a+c)/2
    part='Carving'
    orient((1.052*cos(t),-.348,1.94+1.052*sin(t)),'Y',pi/2-t,stud,0,0,0,.062,.128,'Slate')
    if fine:pin(1.052*cos(t),-.392,1.94+1.052*sin(t),.027)
    part='Vault'
 part='Keystone'
 poly([(-.17,3.312),(.17,3.312),(.097,2.876),(0,2.736),(-.097,2.876)],0,.883,'Slate',.021)
 stud(0,-.438,3.067,.116,.218,'Brass')
 stud(0,-.515,3.067,.067,.145)
 for s in (-1,1):
  part='Crest.A'
  lathe(s*1.11,0,[(1.923,.211),(2.51,.203),(2.97,.012)],'Slate',8,.005)
  part='Crest.B'
  box(s*1.11,0,2.24,.368,.55,.645,'Stone',.023)
def coffer():
 global part
 part='Staves'
 for i in range(9):
  for s in [-1,1]:box((i-4)*.126,s*.314,.245,.124,.056,.43,'Wood' if i%3 else 'Ash',.006)
 for s in [-1,1]:
  for j in range(5):box(s*.53,(j-2)*.116,.246,.065,.114,.435,'Wood',.005)
  orient((s*.54,0,0),'Z',pi/2,poly,[(.329*cos(i*pi/16),.465+.245*sin(i*pi/16)) for i in range(17)],0,.056,'Wood',.004)
  orient((s*.58,0,.28),'Z',pi/2,hoop,0,0,0,.071,.013,'Bronze')
 box(0,0,.036,1.127,.659,.068,'Night',.006)
 for j in range(11):
  a=j*pi/11;c=(j+.986)*pi/11
  loft([[(x,r*cos(t),.464+h*sin(t)) for t,r,h in [(a,.298,.225),(a,.339,.267),(c,.339,.267),(c,.298,.225)]] for x in [-.562,.562]],'Wood' if j%3 else 'Ash',.004)
 part='Bindings'
 for z,h in [(.065,.084),(.426,.061),(.482,.032)]:
  box(0,0,z,1.163,.711,h,'Night',.009)
  box(0,0,z+.32*h,1.168,.714,.009,'Brass',.002)
 for x in [-.518,-.308,.308,.518]:
  for s in [-1,1]:
   box(x,s*.353,.256,.088,.034,.456,'Night',.005)
   if fine:
    for z in [.065,.133,.348,.425]:pin(x,s*.372,z,.013)
  for i in range(16):
   a=i*pi/16;c=(i+1)*pi/16
   loft([[(X,r*cos(t),.465+h*sin(t)) for t,r,h in [(a,.307,.226),(a,.371,.29),(c,.371,.29),(c,.307,.226)]] for X in [x-.045,x+.045]],'Night',.002)
  if fine:
   for i in range(1,16,2):
    t=i*pi/16
    orient((x,-.37*cos(t),.466+.29*sin(t)),'X',-t,pin,0,0,0,.014)
 part='Lock'
 poly([(-.13,.54),(.13,.54),(.128,.301),(0,.21),(-.128,.301)],-.367,.052,'Bronze',.008)
 box(0,-.403,.497,.182,.043,.064,'Brass',.01)
 for s in (-1,1):
  for z in (.315,.505):pin(s*.102,-.398,z,.012)
  for t in (-1,1):
   x=.531*s
   box(x,t*.317,.047,.125,.124,.094,'Bronze',.01)
   box(x,t*.317,.014,.149,.145,.028,'Brass',.006)
  if fine:
   for j in range(2):
    z=.186+.111*j
    poly([(s*.344,z+.084),(s*.465,z),(s*.431,z+.093),(s*.389,z+.061)],-.344,.012,'Bronze',.003)
 part='Crest.A'
 stud(0,-.398,.353,.093,.119,'Night')
 stud(0,-.465,.353,.053,.072)
 part='Crest.B'
 hoop(0,-.413,.361,.072,.014,'Brass')
 pin(0,-.394,.378,.026,'Night')
 box(0,-.402,.35,.028,.026,.06,'Night',.003)
def guard():
 global part,bone
 bone='Spine';part='Gorget'
 for i in range(3):lathe(0,0,[(1.056+i*.061,.222+i*.017,.165+i*.014),(1.067+i*.061,.221+i*.017,.166+i*.014)],'Brass',20,.002)
 for s in [-1,1]:
  bone='Spine'
  for i in range(5):
   x=.059+.028*i
   pin(s*x,-.201,1.328+i*.012,.007)
  bone='Head'
  part='Visor'
  for j in range(3):
   x=.045+.035*j
   poly([(s*x,1.546+j*.017),(s*(x+.024),1.565+j*.017),(s*(x+.035),1.664+j*.006),(s*x,1.643+j*.006)],-.181,.018,'Night',.002)
   pin(s*(x+.014),-.192,1.624+j*.006,.005)
  part='Crest.A'
  for j in range(3):
   x=(.143+.012*j)*s
   rod((x,0,1.78+j*.033),(s*(.248+.024*j),.112+j*.038,1.886+j*.065),.034,.002,'Steel',7)
  part='Crest.B'
  pin(.163*s,-.11,1.728,.039,'Bronze')
  k='L' if s<0 else 'R'
  part='Pauldron';bone='Arm'+k
  for j in range(3):
   x=s*(.346+.034*j)
   poly([(x-s*.07,1.42+j*.04),(x+s*.04,1.38+j*.042),(x+s*.094,1.469+j*.046),(x,1.451+j*.041)],-.11,.145,'Night' if j!=1 else 'Brass',.006)
   pin(x,-.187,1.428+j*.04,.013)
  for j in range(3):
   x=s*.339;z=1.365+j*.054
   poly([(x,z+.065),(x+s*.182,z+.137),(x+s*.143,z+.062),(x+s*.191,z+.087),(x+s*.144,z+.007),(x+s*.057,z-.013)],-.07,.126,'Steel' if j==1 else 'Night',.004)
   rod((x,-.141,z+.065),(x+s*.181,-.141,z+.138),.009,.002,'Brass')
  stud(.352*s,-.194,1.48,.033,.047)
  for i in range(5):pin(s*(.338+.123*sin(i*.43-.86)),-.153*cos(i*.43-.86),1.337,.009)
  bone='Forearm'+k
  part='Cuffs'
  for i in range(4):lathe(.339*s,0,[(.89+i*.037,.102+i*.006),(.916+i*.037,.107+i*.006)],'Night',14,.003)
  stud(.339*s,-.114,.967,.032,.066,'Brass')
  for j in range(3):
   z=.892+j*.047
   poly([(s*.393,z),(s*.503,z+.101),(s*.436,z+.084),(s*.381,z+.053)],0,.057,'Bronze',.003)
  bone='Hips';part='Belt'
  for i in range(4):
   a=.33+i*.305
   pin(.219*s*sin(a),-.176*cos(a),.991,.012)
  for i in range(3):
   x=s*(.136+.027*i)
   poly([(x-s*.04,.929),(x+s*.028,.937),(x+s*.044,.732+i*.024),(x-s*.014,.679+i*.024)],-.16+i*.019,.032,'Night' if i!=1 else 'Bronze',.004)
  bone='Shin'+k;part='Greave'
  stud(.135*s,-.122,.296,.062,.127,'Night')
  stud(.135*s,-.16,.296,.019,.086,'Brass')
  if fine:
   for j in range(4):pin(.135*s+.072*s,-.091,.22+j*.036,.008)
 bone='WeaponSocket';part='Quillons'
 for s in [-1,1]:
  rod((.357,-.197,.728+s*.059),(.357,-.666,.728+s*.028),.007,.003,'Brass',6)
  rod((.339,-.19,.728),(.339,-.26,.728+s*.136),.035,.005,'Brass')
  for i in range(6):stud(.357,-.292-i*.056,.728+s*.019,.012,.006,'Brass')
 bone='Head';part='Plume'
 for i in range(7 if fine else 4):
  y=i*.038
  lathe(0,y,[(1.809-y*.71,.047,.057),(1.98-y*y*3,.031,.041),(2.04-y*y*4,.006,.012)],'Wine',10)
def shaft(staff=False):
 global part
 part='Shaft'
 bottom=-.63 if staff else -.35
 top=.994 if staff else .49
 lathe(0,0,[(bottom,.024),(-.2,.021),(0,.019),(top-.12,.029),(top,.023)],'Wood',14,.002)
 for z in [bottom,top-.085,top-.052,top-.012]:
  lathe(0,0,[(z-.017,.03),(z-.011,.035),(z+.011,.035),(z+.017,.029)],'Brass',12,.002)
 handle(-.154,.313,.023)
 lathe(0,0,[(bottom-.13,.001),(bottom-.05,.034),(bottom,.029)],'Night',8,.003)
 if staff:
  part='Orb'
  hoop(0,0,1.206,.172,.017,'Brass')
  hoop(0,0,1.206,.134,.008,'Steel')
  stud(0,.041,1.206,.086,.114)
  for s in [-1,1]:
   poly([(0,.909),(s*.166,1.095),(s*.023,1.046)],0,.062,'Night',.006)
   part='Crest.A'
   for i in range(6):
    a=s*(i+.5)*pi/6
    orient((0,0,1.206),'Y',a,stud,0,0,.187,.021,.051,'Brass')
   part='Crest.B'
   poly([(s*.123,1.109),(s*.227,1.34),(s*.198,1.119),(s*.072,.993)],0,.046,'Steel',.004)
   part='Filigree'
   for i in range(5 if fine else 3):pin(s*.172*cos(i*.32),-.016,1.206+.172*sin(i*.32),.012,'Soul')
 else:
  part='Haft'
  box(0,0,.445,.112,.081,.148,'Night',.008)
  stud(0,-.045,.445,.039,.063,'Brass')
  stud(0,-.069,.445,.021,.038)
  for s in [1,-1]:
   part='Crest.A' if s<0 else 'Head'
   poly([(s*x,z) for x,z in [(0,.375),(.105,.346),(.184,.25),(.221,.32),(.238,.434),(.21,.551),(.17,.613),(.104,.514),(0,.5)]],0,.047,'Steel',.006)
   poly([(s*x,z) for x,z in [(.184,.25),(.222,.32),(.241,.434),(.21,.555),(.17,.613),(.199,.567),(.251,.495),(.272,.408),(.248,.318),(.191,.24)]],0,.017,'Edge',.002)
   poly([(0,.411),(s*.137,.363),(s*.172,.446),(s*.123,.49),(0,.468)],0,.054,'Night',.004)
   for i in range(4 if fine else 2):pin(s*(.072+i*.026),-.028,.438,.007)
  part='Crest.B'
  poly([(0,.393),(-.099,.432),(-.227,.574),(-.102,.501),(0,.491)],0,.045,'Edge',.003)
def armour(what):
 global part
 if what=='helm':
  lathe(0,0,[(0,.124,.14),(.113,.166,.19),(.25,.164,.178),(.333,.118,.131),(.379,.046,.06),(.387,.012,.012)],'Night',24 if fine else 12,.006)
  for s in [-1,1]:
   poly([(0,.212),(.163*s,.269),(.14*s,.135),(.043*s,.012),(0,.049)],-.161,.054,'Steel',.005)
   poly([(0,.226),(.171*s,.27),(.154*s,.226),(0,.194)],-.192,.019,'Brass',.003)
   poly([(.019*s,.189),(.132*s,.223),(.096*s,.188),(.034*s,.17)],-.193,.014,'Soul',.002)
   for i in range(4):box(s*(.031+i*.023),-.19,.093+i*.015,.012,.014,.064,'Night',.003)
   pin(s*.133,-.202,.24,.011)
   part='Crest.A'
   loft([[(s*x+r*cos(i*pi/5),y+r*sin(i*pi/5),z) for i in range(10)] for x,y,z,r in [(.123,0,.173,.057),(.217,.04,.31,.067),(.228,.084,.438,.04),(.183,.104,.564,.002)]],'Bronze')
   part='Crest.B'
   for i in range(4):rod((s*.13,0,.183+i*.023),(.192*s,.27,.341+i*.049),.034,.004,'Brass',8)
   part='Mask'
  stud(0,-.205,.225,.031,.133,'Brass')
  stud(0,-.222,.245,.017,.042)
  if fine:
   for i in range(19):
    a=i*.02
    lathe(0,a-.169,[(.276+sin(a*8)*.09,.017,.013),(.305+sin(a*8)*.109,.01,.013)],'Brass',6)
 elif what=='shield':
  for i,m in enumerate(['Hide','Brass','Night','Steel']):
   poly([(x*(1-i*.084),.537+(z-.537)*(1-i*.065)) for x,z in [(0,1.172),(.38,1.019),(.351,.515),(.231,.239),(0,0),(-.231,.239),(-.351,.515),(-.38,1.019)]],-.025*i,.046,m,.008)
  for s in [-1,1]:
   rod((s*.117,.051,.431),(s*.117,.051,.795),.03,.03,'Hide')
   for i in range(7 if fine else 4):pin(s*(.343-i*.004),-.053,.97-i*.071,.014)
   part='Crest.A'
   for i in range(4):poly([(0,.772-i*.076),(.297*s,.954-i*.081),(.235*s,.832-i*.08),(0,.667-i*.087)],-.119,.037,'Brass',.005)
   part='Crest.B'
   hoop(0,-.113,.65,.199+s*.041,.016,'Bronze')
   part='Boss'
  stud(0,-.136,.648,.131,.416,'Night');stud(0,-.217,.648,.075,.182,'Brass');stud(0,-.26,.648,.046,.11)
 else:
  lathe(0,0,[(0,.218,.162),(.255,.227,.157),(.48,.338,.224),(.58,.288,.164),(.633,.18,.135)],'Night',24,.009)
  for j in range(4):
   z=.045+j*.074
   lathe(0,0,[(z,.246+j*.013,.181+j*.009),(z+.076,.234+j*.013,.17+j*.009)],'Steel',18,.005)
   lathe(0,0,[(z,.251+j*.013,.186+j*.009),(z+.014,.251+j*.013,.186+j*.009)],'Brass',18,.003)
  for s in [-1,1]:
   part='Chest'
   poly([(0,.337),(s*.247,.384),(s*.32,.571),(s*.156,.606),(0,.517)],-.168,.138,'Steel',.022)
   for j in range(4):
    poly([(0,.403+j*.039),(s*(.166+.025*j),.424+j*.038),(s*(.152+.025*j),.447+j*.038),(0,.417+j*.039)],-.238,.017,'Brass',.002)
   if fine:
    for j in range(6):pin(s*.16,-.135,.067+j*.051,.012)
   part='Crest.A'
   for i in range(3):lathe(s*.329,0,[(.415+i*.074,.139+i*.019,.19),(.516+i*.074,.108,.164),(.551+i*.074,.053,.086)],'Night' if i%2 else 'Bronze',14,.006)
  part='Crest.B'
  for j in range(4):lathe(0,0,[(.581+.032*j,.243-j*.016,.186),(.633+.032*j,.23-j*.016,.172)],'Wine',18,.007)
  part='Gorget';stud(0,-.242,.447,.083,.152,'Night');stud(0,-.297,.448,.044,.086)
def wall():
 global part
 part='Masonry'
 for j in range(10):
  z=.17+j*.34
  for x,w in [(-1.077,.846),(1.077,.846)]+([(0,1.31)] if j>=7 else []):
   n=2+j%2
   for i in range(n):
    box(x+w*((i+.5)/n-.5),0,z,w/n-.007,.42+random.uniform(-.013,.013),.334,random.choice(['Stone','Stone','Granite']),.012)
 for s in [-1,1]:
  x=s*1.318
  box(x,0,1.63,.227,.644,3.26,'Slate',.019)
  for z in [.205,2.933,3.138]:
   box(x,0,z,.316,.756,.174,'Granite',.026)
  if fine:
   for j in range(6):
    stud(x,-.325,.504+j*.387,.069,.173,'Bronze')
 for x in [-.714,.714]:
  for i in range(7):box(x,0,.17+i*.34,.222,.579,.334,'Slate',.012)
 box(0,0,2.419,1.82,.64,.214,'Slate',.021)
 for j in range(6):box((j-2.5)*.5,0,3.294,.495,.573,.206,'Slate',.01)
 part='Crest.A'
 for j in range(8):box((j-3.5)*.15,0,1.167,.147,.105,2.331,'Wood',.009)
 for z in [.29,1.94]:
  box(0,-.081,z,1.2,.072,.128,'Night',.007)
  if fine:
   for j in range(8):pin((j-3.5)*.15,-.117,z,.021)
 hoop(.238,-.122,1.08,.093,.016,'Brass')
 pin(.238,-.098,1.172,.044)
 part='Crest.B'
 for j in range(3):box(0,0,.17+j*.34,1.316,.427,.335,'Stone',.011)
 box(0,0,1.042,1.63,.656,.154,'Slate',.018)
 for j in range(5):box((j-2)*.234,0,1.684,.038,.076,1.331,'Bronze',.005)
 for j in range(3):box(0,0,1.41+j*.315,1.22,.074,.031,'Bronze',.004)
 part='Filigree'
 stud(0,-.31,2.492,.141,.267,'Brass')
 stud(0,-.407,2.492,.064,.123)
def roof():
 global part
 part='Truss'
 for y in [-1.471,1.471]:
  poly([(-1.526,0),(0,1.449),(1.526,0)],y,.128,'Wood',.012)
  for j in [-1,0,1]:box(.613*j,y,.655-.266*abs(j),.116,.215,1.365-.548*abs(j),'Night',.007)
 for s in [-1,1]:
  orient((s*.79,0,.692),'Y',s*.749,box,0,0,0,2.385,3.39,.158,'Wood',.012)
  part='Shingles'
  n=11 if fine else 7
  for i in range(n):
   for j in range(n+1):
    t=(i+.5)/n
    orient((s*(t*1.74+.029),-1.74+(j+.5)*3.48/(n+1),1.598-1.61*t),'Y',s*.65,box,0,0,0,2.64/n,3.48/(n+1)-.005,.075,'Tile' if (i+j)%4 else 'Slate',.012)
  part='Truss'
  for y in [-1.76,1.76]:
   orient((s*.866,y,.794),'Y',s*.746,box,0,0,0,2.49,.129,.196,'Bronze',.012)
 box(0,0,1.622,.197,3.77,.192,'Slate',.023)
 for s in [-1,1]:
  part='Crest.A'
  lathe(0,1.713*s,[(1.61,.123),(1.879,.066),(2.15,.008)],'Brass',8,.001)
  part='Crest.B'
  pin(0,s*1.846,1.632,.135,'Bronze')
def chapel2():
 global part
 for a in range(4):
  if a==0:orient((0,-1.5,0),'Z',0,wall)
  else:
   part='Nave'
   for j in range(10):
    for i in range(5):
     if i in (1,3) and 3<=j<=7:continue
     orient((0,0,0),'Z',a*pi/2,box,(i-2)*.6,-1.5,.17+j*.34,.594,.42,.334,'Stone' if (i+j)%3 else 'Granite',.022)
   for x in (-.6,.6):
    for z in (1.,2.73):orient((0,0,0),'Z',a*pi/2,box,x,-1.51,z,.899,.614,.157,'Slate',.021)
    for j in [-1,0,1]:
     orient((0,0,0),'Z',a*pi/2,box,x+j*.291,-1.586,1.887,.09,.302,1.633,'Bronze' if not j else 'Slate',.012)
    for j in range(3):
     orient((0,0,0),'Z',a*pi/2,box,x,-1.529,1.356+j*.465,.643,.071,.057,'Night',.009)
    orient((0,0,0),'Z',a*pi/2,stud,x,-1.819,2.746,.093,.164,'Brass')
   orient((0,0,0),'Z',a*pi/2,box,0,-1.51,1.689,.278,.692,3.317,'Slate',.022)
 for x in [-1.5,1.5]:
  for y in [-1.5,1.5]:
   part='Corner'
   box(x,y,1.7,.486,.486,3.4,'Slate',.021)
   for z in [.166,3.198]:box(x,y,z,.574,.574,.332,'Stone',.02)
 box(0,0,.035,3,3,.07,'Slate',.008)
 orient((0,0,3.4),'Z',0,roof)
def bench():
 global part
 part='Trestle'
 for x in [-.638,.638]:
  for y in [-.253,.253]:
   lathe(x,y,[(0,.093),(.067,.102),(.154,.071),(.598,.069),(.676,.106),(.75,.113)],'Wood',8,.005)
   for z in [.047,.586]:lathe(x,y,[(z,.098),(z+.042,.098)],'Night',8,.004)
  box(x,0,.233,.097,.642,.108,'Ash',.011)
  for y in [-.24,.24]:
   rod((x,0,.267),(x,y,.657),.042,.058,'Wood',6)
 box(0,0,.23,1.488,.115,.115,'Wood',.007)
 for s in [-1,1]:
  box(0,s*.277,.684,1.409,.096,.114,'Wood',.006)
 for i in range(6):
  box(0,(i-2.5)*.145,.79,1.772,.141,.102,'Ash' if i%3 else 'Wood',.007)
  if fine:
   for s in [-1,1]:orient((s*.647,(i-2.5)*.145,.841),'X',-pi/2,pin,0,0,0,.015,'Night')
 for x in [-.824,.824]:
  box(x,0,.803,.066,.891,.1,'Night',.008)
  pin(x,-.448,.806,.021)
 part='Crest.A'
 for s in [-1,1]:
  box(s*.274,0,.626,.53,.71,.196,'Wood',.01)
  box(s*.274,-.371,.627,.488,.044,.145,'Ash',.01)
  pin(s*.274,-.404,.624,.041)
 part='Crest.B'
 for j in range(3):box(0,(j-1)*.146,.322,1.25,.143,.057,'Wood',.003)
def barrel():
 global part
 part='Staves'
 n=22 if fine else 14
 levels=[(0,.295),(.152,.336),(.451,.374),(.72,.344),(.925,.297)]
 for i in range(n):
  a=i*tau/n;c=(i+.991)*tau/n
  loft([[(R*cos(t),R*sin(t),z) for t,R in [(a,r),(c,r),(c,r-.039),(a,r-.039)]] for z,r in levels],'Wood' if i%4 else 'Ash',.004)
 for i in range(7):
  x=(i-3)*.077
  box(x,0,.897,.074,2*sqrt(.281**2-x*x),.028,'Ash',.004)
 lathe(0,0,[(.011,.281),(.031,.281)],'Wood',n)
 part='Bands'
 for z,r in [(.048,.318),(.201,.352),(.454,.38),(.723,.35),(.878,.318)]:
  lathe(0,0,[(z-.031,r),(z+.031,r)],'Night',n,.006)
  if fine:
   for i in range(10):
    orient((0,0,0),'Z',i*tau/10,pin,0,-r,z,.012)
 part='Crest.A'
 pin(0,-.364,.292,.072,'Bronze')
 box(0,-.426,.272,.062,.164,.062,'Brass',.013)
 lathe(0,-.476,[(.185,.03),(.287,.028)],'Bronze',12,.003)
 rod((0,-.489,.287),(0,-.489,.367),.014,.018,'Brass')
 part='Crest.B'
 stud(0,-.371,.473,.103,.193,'Brass')
 stud(0,-.437,.473,.059,.117,'Bronze')
def lamp():
 global part
 part='Frame'
 lathe(0,0,[(0,.197),(.045,.201),(.074,.163),(.115,.18),(.134,.131)],'Night',8,.006)
 lathe(0,0,[(.118,.117),(.194,.136),(.47,.137),(.57,.093)],'Soul',8,.008)
 for i in range(8):
  a=tau*i/8;x=.155*cos(a);y=.155*sin(a)
  rod((x,y,.107),(x,y,.55),.016,.014,'Brass',8)
  if fine:
   for s in [-1,1]:
    orient((0,0,0),'Z',a,rod,(.155,0,.176),(.131,s*.063,.322),.008,.008,'Bronze',6)
 lathe(0,0,[(.521,.171),(.559,.211),(.579,.208),(.72,.062),(.754,.041)],'Night',8,.008)
 for z,r in [(.062,.179),(.122,.167),(.562,.218),(.713,.072)]:lathe(0,0,[(z,r),(z+.017,r)],'Brass',8,.003)
 part='Crest.A'
 lathe(0,0,[(.74,.047),(.819,.073),(.966,.004)],'Bronze',8,.003)
 part='Crest.B'
 hoop(0,0,.841,.106,.014,'Brass')
def boulder(x,y,z,r,h,n,m,style=0):
 rings=[]
 a0=random.random()
 aspect=[random.uniform(.74,1.14) for _ in range(n)]
 for k,(dz,radius) in enumerate([(0,.91),(.24,1),(.79,.81),(1,.54)]):
  row=[]
  for i in range(n):
   a=tau*i/n+a0
   R=r*radius*aspect[i]*random.uniform(.91,1.05)
   row.append((x+R*cos(a)+r*.22*dz,y+.82*R*sin(a)-r*.16*dz,z+h*(dz+(random.uniform(-.07,.07) if k else 0))))
  rings.append(row)
 loft(rings,m)
def rock():
 global part
 part='Strata'
 for i in range(4):
  boulder(i*.11,0,i*.307,1.22-i*.108,.51,11,'Slate' if i%2==0 else 'Stone')
 for i in range(11 if fine else 5):
  t=tau*i/11
  boulder(1.05*cos(t),.85*sin(t),0,random.uniform(.18,.42),random.uniform(.3,.88),8,'Slate')
 part='Carving'
 if fine:
  for j in range(29):
   a=j*2.398
   boulder(1.34*cos(a),1.127*sin(a),0,random.uniform(.064,.214),random.uniform(.046,.245),6,'Granite')
 part='Crest.A'
 for j in range(5):
  a=j*1.3
  orient((.58,-.62,.541),(sin(a),cos(a),0),.35,lathe,0,0,[(0,.117),(.476+j*.113,.094),(.705+j*.113,.004)],'Soul',6)
 part='Crest.B'
 boulder(.816,-.493,.468,.514,.778,9,'Stone')
def canopy(x,y,z,r):
 # Layered, folded elliptical leaf sprays around a shaded core.
 n=11 if fine else 7
 rows=[]
 for j,(radius,h) in enumerate([(.15,-.33),(.84,-.16),(1,.08),(.67,.36),(.13,.55)]):
  row=[]
  for i in range(n):
   a=i*tau/n+.135*j;R=radius*r*random.uniform(.76,1.15)
   row.append((x+R*cos(a),y+R*sin(a),z+r*(h+random.uniform(-.06,.06))))
  rows.append(row)
 loft(rows,'Jade')
 for j in range(26 if fine else 9):
  a=2.398*j
  reach=random.uniform(.46,.902)
  drop=.498-reach*.53
  length=r*random.uniform(.26,.56);w=length*.41
  pts=[(0,0,0),(.38*length,w,.052),(.79*length,w*.64,.08),(length,0,-.108),(.59*length,-w,.065)]
  coords=[(x+(dx+r*reach)*cos(a)-dy*sin(a),y+(dx+r*reach)*sin(a)+dy*cos(a),z+r*drop+dz*r) for dx,dy,dz in pts]
  loft([coords,[(a,b,c-.016) for a,b,c in coords]],['Leaf','Moss','Jade'][j%3])
def tree():
 global part
 part='Trunk'
 pts=[(0,0,0,.579),(.058,0,.438,.404),(-.151,.084,1.252,.327),(-.094,.156,1.984,.258),(.236,.072,2.744,.177),(.38,.2,3.582,.09),(.241,.318,4.258,.018)]
 n=24 if fine else 14
 loft([[(x+r*(1+.128*(-1)**j)*cos(tau*j/n+.12*i),y+r*(1+.128*(-1)**j)*sin(tau*j/n+.12*i),z) for j in range(n)] for i,(x,y,z,r) in enumerate(pts)],'Bark')
 for i in range(8):
  a=i*tau/8
  rod((.1,0,.497),(.968*cos(a),.968*sin(a),.053),.244,.048,'Bark',8)
 if fine:
  for j in range(12):
   for i in range(3):
    def pt(k):
     x,y,z,r=pts[k];a=j*pi/6+.12*k
     return (x+r*1.108*cos(a),y+r*1.108*sin(a),z+.011)
    rod(pt(i),pt(i+1),.028,.023,'Wood',6)
 for i in range(9):
  a=i*2.38
  x,y,z,_=pts[2+i//3]
  p=(x,y,z+i%3*.182)
  c=(x+cos(a)*.87,y+sin(a)*.87,z+.612)
  d=(x+cos(a)*1.27,y+sin(a)*1.27,z+1.344)
  part='Branch'
  rod(p,c,.151,.093,'Bark');rod(c,d,.101,.028,'Bark')
  for j in [-1,1]:
   e=(c[0]+.65*cos(a+j),c[1]+.65*sin(a+j),c[2]+.552)
   rod(c,e,.072,.023,'Bark',8)
   part='Crest.B'
   rod(e,(e[0]+.06,e[1]+.21,e[2]+.51),.027,.003,'Bark',6)
   part='Crest.A'
   canopy(*e,.62)
   part='Branch'
  part='Crest.A'
  canopy(*d,.831)
 canopy(.273,.196,4.311,1.032)

def emit(key,verts,faces,rig):
 part,bone=key
 mesh=b.data.meshes.new(part)
 mesh.from_pydata(verts,[],[f for f,m in faces])
 assert not mesh.validate(),part
 mats=list(dict.fromkeys(m for f,m in faces))
 for m in mats:mesh.materials.append(b.data.materials[m])
 uv=mesh.uv_layers.new(name='Tiling')
 for p,(_,m) in zip(mesh.polygons,faces):
  p.material_index=mats.index(m)
  # Dominant-axis box projection in metre space, invariant at duplicated corners.
  a=max(range(3),key=lambda i:abs(p.normal[i]))
  u,v=[(1,2),(0,2),(0,1)][a]
  for l in p.loop_indices:
   pt=mesh.vertices[mesh.loops[l].vertex_index].co
   uv.data[l].uv=(pt[u]*scale,pt[v]*scale)
 o=b.data.objects.new(part,mesh)
 b.context.collection.objects.link(o)
 if rig:
  o.vertex_groups.new(name=bone).add(list(range(len(verts))),1,'REPLACE')
  o.parent=rig
  o.modifiers.new('Armour','ARMATURE').object=rig
def build(name,quality):
 global mat,groups,part,bone,fine,scale
 fine=quality;groups={};mat=Matrix.Identity(4);bone='';part='Body'
 random.seed(187)
 scale=.85 if name in ['arch','wall','chapel','tree','roof','rock'] else 1.03 if name in ['coffer','barrel','bench'] else 2.2
 if name=='sentinel':
  b.ops.wm.open_mainfile(filepath=os.path.abspath('public/sentinel.blend'))
  rig=b.data.objects['Armature']
  for ob in list(rig.children):
   bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.triangulate(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
 else:
  b.ops.wm.read_factory_settings(use_empty=True)
  rig=None
 for m,h in palette.items():
  ma=b.data.materials.get(m) or b.data.materials.new(m)
  ma.use_nodes=True
  bs=ma.node_tree.nodes.get('Principled BSDF')
  bs.inputs['Base Color'].default_value=[(int(h[i:i+2],16)/255)**2.2 for i in range(0,6,2)]+[1]
  bs.inputs['Metallic'].default_value=.68 if m in ['Steel','Night','Edge','Brass','Bronze'] else 0
 factories[name]()
 for key,(vs,fs) in groups.items():emit(key,vs,fs,rig)
 path=root+'/'+name+('-fine' if fine else '')
 if fine:b.ops.wm.save_as_mainfile(filepath=os.path.abspath('m02/'+name+'.blend'),compress=True)
 b.ops.export_scene.gltf(filepath=path+'.glb',export_format='GLB',export_animation_mode='ACTIONS',export_force_sampling=True,export_yup=True,export_tangents=True)
 print('BUILT',path,sum(len(f) for v,f in groups.values()))
factories=dict(axe=shaft,knife=lambda:blade(True),staff=lambda:shaft(True),helm=lambda:armour('helm'),shield=lambda:armour('shield'),chestplate=lambda:armour('chestplate'),wall=wall,roof=roof,chapel=chapel2,bench=bench,barrel=barrel,lamp=lamp,rock=rock,tree=tree,sword=blade,arch=arch,coffer=coffer,sentinel=guard)
for name in sys.argv[sys.argv.index('--')+1:] or factories:
 for q in (False,True):build(name,q)
