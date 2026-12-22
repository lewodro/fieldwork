# Godot 4 headless integration check. Pass a Grove project and its pine CSV.
extends SceneTree

func _initialize() -> void:
    verify.call_deferred()

func verify() -> void:
    var args := OS.get_cmdline_user_args()
    if args.size() != 2:
        printerr("Expected a Grove JSON and a pine CSV")
        quit(1)
        return
    var data = JSON.parse_string(FileAccess.get_file_as_string(args[0]))
    var csv := FileAccess.open(args[1], FileAccess.READ)
    if not data is Dictionary or data.get("format") != "grove-1" or data.get("heights", []).size() != 6561 or not csv:
        printerr("Invalid input files")
        quit(1)
        return
    var shape := HeightMapShape3D.new()
    shape.map_width = 81
    shape.map_depth = 81
    shape.map_data = PackedFloat32Array(data.heights)
    var collision := CollisionShape3D.new()
    collision.shape = shape
    # Keep the physics scale uniform. Heights are stored in metres.
    var samples := shape.map_data
    for i in samples.size():
        samples[i] *= 4.0
    shape.map_data = samples
    collision.scale = Vector3.ONE * 0.25
    var ground := StaticBody3D.new()
    ground.add_child(collision)
    root.add_child(ground)
    await physics_frame
    await physics_frame
    var space := ground.get_world_3d().direct_space_state
    var count := 0
    csv.get_csv_line()
    while csv.get_position() < csv.get_length():
        var row := csv.get_csv_line()
        if row.size() != 5:
            printerr("Invalid tree record")
            quit(1)
            return
        var tree := Vector3(float(row[0]), float(row[1]), float(row[2]))
        var ray := PhysicsRayQueryParameters3D.create(tree + Vector3.UP * 40, tree + Vector3.DOWN * 40)
        var hit := space.intersect_ray(ray)
        if hit.is_empty() or abs(hit.position.y - tree.y) > 0.001:
            printerr("Tree misses terrain at ", tree, " hit ", hit)
            quit(1)
            return
        count += 1
    print("Verified ", count, " pine roots against Godot terrain")
    quit(0 if count > 0 else 1)
