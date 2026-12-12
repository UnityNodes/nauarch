import bpy, bmesh, math, sys
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index("--") + 1:]
src, cannon_src, out = argv[0], argv[1], argv[2]
rows = [tuple(float(x) for x in r.split(":")) for r in argv[3].split(",")] if len(argv) > 3 and argv[3] else []
span = tuple(float(x) for x in argv[4].split(":")) if len(argv) > 4 else (-0.3, 0.3)
gauge = float(argv[5]) if len(argv) > 5 else 1.0
gild = len(argv) > 6 and argv[6] == "gild"

OUTWARD = 0.55
DECIMATE = 0.12
REACH = 50.0

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
hull = bpy.data.objects["hull"]
ship_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]

bm = bmesh.new()
bm.from_mesh(hull.data)
bm.transform(hull.matrix_world)
tree = BVHTree.FromBMesh(bm)
xs = [v.co.x for v in bm.verts]
zs = [v.co.z for v in bm.verts]
x_lo, x_hi, z_hi = min(xs), max(xs), max(zs)
length = x_hi - x_lo

before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=cannon_src)
imported = [o for o in bpy.data.objects if o not in before]
barrel = next(o for o in imported if o.name.startswith("cannon_01_barrel"))
barrel.parent = None
barrel.data.transform(barrel.matrix_world)
barrel.matrix_world = Matrix.Identity(4)
for o in imported:
    if o is not barrel:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.objects.active = barrel
dec = barrel.modifiers.new("dec", "DECIMATE")
dec.ratio = DECIMATE
bpy.ops.object.modifier_apply(modifier="dec")
ys = [v.co.y for v in barrel.data.vertices]
bz = [v.co.z for v in barrel.data.vertices]
barrel.data.transform(Matrix.Translation(Vector((0, 0, -(min(bz) + max(bz)) / 2))))
muzzle, breech = min(ys), max(ys)
barrel_len = breech - muzzle
scale = gauge * length / 30.0

if gild:
    gold = bpy.data.materials.new("gilt_guns")
    gold.use_nodes = True
    b = gold.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.78, 0.56, 0.18, 1)
    b.inputs["Metallic"].default_value = 0.9
    b.inputs["Roughness"].default_value = 0.35
    barrel.data.materials.clear()
    barrel.data.materials.append(gold)

guns = []
for frac_z, count in rows:
    z = frac_z * z_hi
    n = int(count)
    for i in range(n):
        t = 0.5 if n == 1 else i / (n - 1)
        x = x_lo + length * (0.5 + span[0] + (span[1] - span[0]) * t)
        for side in (1, -1):
            hit, normal, _, _ = tree.ray_cast(Vector((x, side * REACH, z)), Vector((0, -side, 0)))
            if hit is None:
                continue
            g = barrel.copy()
            g.data = barrel.data
            bpy.context.scene.collection.objects.link(g)
            turn = Matrix.Rotation(math.pi, 4, "Z") if side > 0 else Matrix.Identity(4)
            g.matrix_world = Matrix.Translation(Vector((x, hit.y + side * (barrel_len * OUTWARD + muzzle) * scale, z))) @ turn @ Matrix.Scale(scale, 4)
            guns.append(g)
bpy.data.objects.remove(barrel, do_unlink=True)

if guns:
    bpy.ops.object.select_all(action="DESELECT")
    for g in guns:
        g.select_set(True)
    bpy.context.view_layer.objects.active = guns[0]
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(guns) > 1:
        bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active
    j.name = "guns"
    j.data.name = "guns"

print("GUNS", out, len(guns), "length", round(length, 1), "height", round(z_hi, 1))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True)
