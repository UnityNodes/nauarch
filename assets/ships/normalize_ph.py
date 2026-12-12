import bpy, sys, math
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

def bounds(objs):
    lo = Vector((1e9, 1e9, 1e9)); hi = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
    return lo, hi

def role(o):
    n = (o.name + " " + " ".join(m.name for m in o.data.materials if m)).lower()
    if "sail" in n: return "sails"
    if "hull" in n: return "hull"
    return "rig"

hulls = [o for o in meshes if role(o) == "hull"]
lo, hi = bounds(meshes)
hlo, hhi = bounds(hulls)
size = hi - lo
axis = 0 if size.x >= size.y else 1
fore = (hi[axis] - hhi[axis]) - (hlo[axis] - lo[axis])
turn = {(0, True): 0, (0, False): math.pi, (1, True): -math.pi / 2, (1, False): math.pi / 2}[(axis, fore > 0)]
for o in meshes:
    o.data.transform(o.matrix_world)
    o.matrix_world = Matrix.Identity(4)
    o.data.transform(Matrix.Rotation(turn, 4, "Z"))
bpy.context.view_layer.update()
hlo, hhi = bounds(hulls)
shift = Vector(((hlo.x + hhi.x) / 2, (hlo.y + hhi.y) / 2, hlo.z))
for o in meshes:
    o.data.transform(Matrix.Translation(-shift))
bpy.context.view_layer.update()

for o in meshes:
    r = role(o)
    for m in o.data.materials:
        if m and r == "hull" and "paint" not in m.name:
            m.name = m.name + "_paint"
        if m and r == "sails" and "sail" not in m.name:
            m.name = m.name + "_sail"

def join(objs, name):
    if not objs: return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active
    j.name = name; j.data.name = name
    return j

hull = join([o for o in meshes if role(o) == "hull"], "hull")
sails = join([o for o in meshes if role(o) == "sails"], "sails")
rig = join([o for o in bpy.context.scene.objects if o.type == "MESH" and o.name not in ("hull", "sails")], "rigging")

top = max(((sails.matrix_world @ v.co) for v in sails.data.vertices), key=lambda p: p.z) if sails else Vector((0, 0, 10))
mast = max(((rig.matrix_world @ v.co) for v in rig.data.vertices), key=lambda p: p.z) if rig else top
hl, hh = bounds([hull])
fs = (hh.x - hl.x) * 0.07
bpy.ops.mesh.primitive_plane_add(size=1, location=(mast.x - fs * 0.75, mast.y, mast.z - fs * 0.45))
flag = bpy.context.active_object
flag.name = "flag"; flag.data.name = "flag"
flag.scale = (fs * 1.5, 1, fs * 0.9)
flag.rotation_euler = (math.pi / 2, 0, 0)
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
fm = bpy.data.materials.new("flag")
fm.use_nodes = True
fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.2, 0.15, 1)
fm.use_backface_culling = False
flag.data.materials.append(fm)

print("AXIS", axis, [round(x,1) for x in size], "fore", round(fore,2))
print("NORMALIZED", out, "turn", round(turn, 2), "hull len", round(hh.x - hl.x, 2), "height", round(top.z, 2))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True)
