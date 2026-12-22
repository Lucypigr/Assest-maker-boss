"""Cycles selected-to-active, tangent detail for the chased metal finish."""
import bpy as b, os
from math import sin,cos,pi,tau
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
s.cycles.device='CPU'
s.cycles.samples=2
b.ops.mesh.primitive_plane_add(size=2)
low=b.context.object
low.name='Chased.low'
m=b.data.materials.new('Chased')
m.use_nodes=True
low.data.materials.append(m)
tex=m.node_tree.nodes.new('ShaderNodeTexImage')
im=tex.image=b.data.images.new('Relief',512,512,alpha=False)
im.colorspace_settings.name='Non-Color'
m.node_tree.nodes.active=tex
b.ops.mesh.primitive_grid_add(x_subdivisions=320,y_subdivisions=320,size=2)
high=b.context.object
high.name='Chased.high'
for v in high.data.vertices:
 x,y,_=v.co
 v.co.z=.014+.006*(sin(pi*(x+y))**24+sin(pi*(x-y))**24)+.0012*cos(14*pi*x)*cos(12*pi*y)+.003*(cos(2*pi*x)*cos(2*pi*y))**9
for p in high.data.polygons:p.use_smooth=True
low.select_set(True)
b.context.view_layer.objects.active=low
b.ops.object.bake(type='NORMAL',normal_space='TANGENT',use_selected_to_active=True,cage_extrusion=.05,max_ray_distance=.1,margin=0)
im.filepath_raw=os.path.abspath('public/forge/relief.png')
im.file_format='PNG'
im.save()
b.ops.wm.save_as_mainfile(filepath=os.path.abspath('m02/relief.blend'),compress=True)
