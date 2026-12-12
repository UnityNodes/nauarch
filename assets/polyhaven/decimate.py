import bpy, sys

argv = sys.argv[sys.argv.index("--") + 1:]
src, out, ratio = argv[0], argv[1], float(argv[2])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
before = after = 0
for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
    before += len(o.data.polygons)
    m = o.modifiers.new("decimate", "DECIMATE")
    m.ratio = ratio
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)
    after += len(o.data.polygons)
print("DECIMATED", before, "->", after)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLTF_SEPARATE", export_yup=True)
