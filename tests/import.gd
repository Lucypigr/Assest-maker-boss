extends SceneTree
func _initialize():
    for arg in OS.get_cmdline_user_args():
        var doc = GLTFDocument.new()
        var state = GLTFState.new()
        var error = doc.append_from_file(arg, state)
        if error != OK:
            print("FAIL ", arg, " ", error)
            quit(1)
            return
        var node = doc.generate_scene(state)
        if not node or node.find_children("*","MeshInstance3D",true,false).is_empty():
            quit(2)
            return
        root.add_child(node)
        print(arg, " meshes=",node.find_children("*","MeshInstance3D",true,false).size())
        if arg.contains("sentinel"):
            var player = node.find_child("AnimationPlayer",true,false)
            if not player:
                quit(3)
                return
            for clip in ["Idle","Attack","Walk"]:
                if not player.has_animation(clip):
                    quit(4)
                    return
                player.play(clip)
                player.advance(.3)
                print(clip," ",player.current_animation_position)
        node.free()
    quit()
