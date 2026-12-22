"""Post-process vow.blend using Cycles CPU. Preserve source, save a LOD and turntable."""
import bpy as b, math,os
from mathutils import Vector
root=os.path.abspath("public")
scene=b.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.cycles.use_denoising=False
scene.cycles.device='CPU'
scene.render.resolution_percentage=100
scene.render.resolution_x=scene.render.resolution_y=400
scene.render.film_transparent=True
obs=list(scene.objects)
for obj in obs:
    b.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    b.context.view_layer.objects.active=obj
    tex=b.data.images.new(obj.name+'Roughness',512,512)
    tex.colorspace_settings.name='Non-Color'
    for m in obj.data.materials:
        nodes=m.node_tree.nodes;links=m.node_tree.links
        bs=nodes.get('Principled BSDF')
        detail=nodes.new('ShaderNodeTexNoise')
        detail.inputs['Scale'].default_value=128
        detail.inputs['Detail'].default_value=5
        mult=nodes.new('ShaderNodeMath');mult.operation='MULTIPLY';mult.inputs[1].default_value=bs.inputs['Roughness'].default_value*1.8
        links.new(detail.outputs['Fac'],mult.inputs[0]);links.new(mult.outputs[0],bs.inputs['Roughness'])
        node=nodes.new('ShaderNodeTexImage');node.image=tex;nodes.active=node
    b.ops.object.bake(type='ROUGHNESS',margin=2)
    tex.filepath_raw=root+'/'+tex.name+'.png';tex.file_format='PNG';tex.save()
for obj in obs:
    mod=obj.modifiers.new('LOD1','DECIMATE');mod.ratio=.55
b.ops.export_scene.gltf(filepath=root+'/vow-lod1.glb',export_apply=True)
for obj in obs:obj.modifiers.clear()
for x,y,z,e in [(1,-2,2,140),(-1,1,2,175),(-1,-1,.1,65)]:
    b.ops.object.light_add(type='AREA',location=(x,y,z))
    o=b.context.object;o.data.energy=e;o.data.size=2
    o.rotation_euler=(Vector((0,0,.5))-o.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add()
cam=scene.camera=b.context.object
cam.data.type='ORTHO';cam.data.ortho_scale=1.64
for i in range(8):
    a=i*math.pi/4
    cam.location=(3*math.sin(a),-3*math.cos(a),.64)
    cam.rotation_euler=(Vector((0,0,.48))-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=root+'/turn/vow%02d.png'%i
    b.ops.render.render(write_still=True)
