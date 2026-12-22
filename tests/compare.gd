extends SceneTree
# Each pair uses the same target, distance, exposure and camera matrix.
func _initialize():
    run.call_deferred()
func run():
    var args=OS.get_cmdline_user_args()
    var camera=Camera3D.new()
    root.add_child(camera)
    camera.fov=42.0
    camera.current=true
    var env=Environment.new()
    env.background_mode=Environment.BG_COLOR
    env.background_color=Color("#202735")
    env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_energy=0.55
    env.ambient_light_color=Color(0.83,0.84,1.)
    camera.environment=env
    for dir in [Vector3(3,4,5),Vector3(-4,2,1),Vector3(2,3,-4)]:
        var light=DirectionalLight3D.new()
        root.add_child(light)
        light.light_energy=1.7 if dir.x==3 else 0.92
        light.look_at(-dir)
    for key in ["sword","sentinel","chapel"]:
        var pair=[]
        var box=AABB()
        var first=true
        for file in [args[1]+"/old-"+key+".glb",args[2]+"/"+key+".glb"]:
            var state=GLTFState.new()
            var doc=GLTFDocument.new()
            if doc.append_from_file(file,state)!=OK:
                quit(1)
                return
            var model=doc.generate_scene(state)
            root.add_child(model)
            for m in model.find_children("*","MeshInstance3D",true,false):
                var a=m.global_transform*m.get_aabb()
                box=a if first else box.merge(a)
                first=false
            if key=="sentinel":
                var player=model.find_child("AnimationPlayer",true,false)
                player.play("Idle")
                player.seek(.3,true)
                player.pause()
            model.hide()
            pair.append(model)
        var d=box.size
        camera.position=box.get_center()+Vector3(.38,.22,1).normalized()*max(d.y,d.x+.33*d.z)*1.69
        camera.look_at(box.get_center())
        for i in range(2):
            pair[i].show()
            await process_frame
            await RenderingServer.frame_post_draw
            var photo=root.get_texture().get_image()
            if photo.save_png(args[0]+"/"+key+str(i)+".png")!=OK:
                quit(2)
                return
            pair[i].free()
    quit()
