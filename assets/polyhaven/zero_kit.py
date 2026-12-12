import bpy, sys

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        o.parent = None
        o.location = (0, 0, 0)
print("ZEROED", len([o for o in bpy.context.scene.objects if o.type == "MESH"]))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLTF_SEPARATE", export_yup=True)
