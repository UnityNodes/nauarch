import bpy, sys, random
from mathutils import Vector

random.seed(11)
argv = sys.argv[sys.argv.index("--") + 1:]
src, out, crown_budget, wood_budget, voxel_share = argv[0], argv[1], int(argv[2]), int(argv[3]), float(argv[4])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
obj = next(o for o in bpy.context.scene.objects if o.type == "MESH")
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.separate(type="MATERIAL")
bpy.ops.object.mode_set(mode="OBJECT")


def average_colour(mat):
    for n in mat.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image and "diff" in n.image.name:
            px = list(n.image.pixels)
            r = g = b = 0.0
            count = 0
            for i in range(0, len(px), 4 * 97):
                r += px[i]; g += px[i + 1]; b += px[i + 2]; count += 1
            return (r / count, g / count, b / count, 1.0)
    return (0.16, 0.24, 0.08, 1.0)


def slim(o, budget):
    bpy.context.view_layer.objects.active = o
    tris = len(o.data.polygons)
    m = o.modifiers.new("slim", "DECIMATE")
    m.ratio = min(1.0, budget / max(tris, 1))
    bpy.ops.object.modifier_apply(modifier=m.name)
    return tris


for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
    mat = o.active_material
    name = mat.name.lower() if mat else ""
    if "leaves" in name:
        colour = average_colour(mat)
        dims = o.dimensions
        bpy.context.view_layer.objects.active = o
        r = o.modifiers.new("crown", "REMESH")
        r.mode = "VOXEL"
        r.voxel_size = max(dims) * voxel_share
        bpy.ops.object.modifier_apply(modifier=r.name)
        before = slim(o, crown_budget)
        bpy.ops.object.shade_smooth()
        zs = [v.co.z for v in o.data.vertices]
        lo, hi = min(zs), max(zs)
        centre = sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)
        reach = max((v.co - centre).length for v in o.data.vertices)
        tone = []
        for v in o.data.vertices:
            up = (v.co.z - lo) / max(hi - lo, 1e-6)
            spread = (v.co - centre).length / max(reach, 1e-6)
            tone.append(min(0.35 + 0.45 * up + 0.35 * spread + 0.12 * random.random(), 1.15))
        shade = o.data.vertex_colors.new(name="Col")
        for loop in o.data.loops:
            k = tone[loop.vertex_index]
            shade.data[loop.index].color = (k, k, k, 1.0)
        foliage = bpy.data.materials.new(mat.name)
        foliage.use_nodes = True
        p = foliage.node_tree.nodes["Principled BSDF"]
        p.inputs["Base Color"].default_value = colour
        p.inputs["Roughness"].default_value = 0.95
        o.data.materials.clear()
        o.data.materials.append(foliage)
        print("CROWN", before, "->", len(o.data.polygons), "colour", tuple(round(c, 3) for c in colour))
    elif "branches" in name:
        bpy.data.objects.remove(o, do_unlink=True)
        print("BRANCHES dropped")
    else:
        before = slim(o, wood_budget)
        print("WOOD", name, before, "->", len(o.data.polygons))

bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True)
