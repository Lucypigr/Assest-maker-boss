extends SceneTree
func _initialize():
    run.call_deferred()

func run():
    var args = OS.get_cmdline_user_args()
    var outdir = args[0]
    var camera = Camera3D.new()
    root.add_child(camera)
    camera.current = true
    camera.fov = 42.0
    var env = Environment.new()
    env.background_mode = Environment.BG_COLOR
    env.background_color = Color("#272d38")
    env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color = Color(0.76,0.8,1.0)
    env.ambient_light_energy = 0.72
    camera.environment = env
    for dir in [Vector3(3,4,5),Vector3(-4,2,1),Vector3(2,3,-4)]:
        var l = DirectionalLight3D.new()
        root.add_child(l)
        l.light_energy = 2.8 if dir.x==3 else 1.6
        l.look_at(-dir)
    for arg in args.slice(1):
        var state=GLTFState.new()
        var doc=GLTFDocument.new()
        if doc.append_from_file(arg,state)!=OK:
            quit(1)
            return
        var model=doc.generate_scene(state)
        root.add_child(model)
        var bounds=AABB()
        var total=0
        for m in model.find_children("*","MeshInstance3D",true,false):
            var a=m.global_transform*m.get_aabb()
            bounds=a if total==0 else bounds.merge(a)
            for i in range(m.mesh.get_surface_count()):
                var mat=m.mesh.surface_get_material(i)
                if mat==null or not mat.albedo_texture or not mat.normal_texture:
                    print("Missing maps ",arg)
                    quit(2)
                    return
                total+=1
        var d=bounds.size
        if total==0 or d.length()<.1 or d.length()>30:
            quit(3)
            return
        print(arg.get_file()," size ",d," surfaces ",total)
        if arg.contains("sentinel"):
            var player=model.find_child("AnimationPlayer",true,false)
            var sk=model.find_child("*",true,false)
            if not player or model.find_children("*","Skeleton3D",true,false)[0].get_bone_count()!=17:
                quit(4)
                return
            for a in ["Walk","Attack","Idle"]:
                if not player.has_animation(a):
                    quit(5)
                    return
                player.play(a)
                player.advance(.3)
                print(a,player.current_animation_position)
        camera.position=bounds.get_center()+Vector3(.45,.28,1).normalized()*max(d.y,d.x+.35*d.z,d.z)*1.72
        camera.look_at(bounds.get_center())
        await process_frame
        await RenderingServer.frame_post_draw
        var image=root.get_texture().get_image()
        if image.save_png(outdir+"/"+arg.get_file().get_basename()+".png")!=OK:
            quit(6)
            return
        model.free()
    quit()
