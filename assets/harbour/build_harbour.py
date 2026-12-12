import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = ARGS[0] if ARGS else os.path.join(HERE, "out")
TEX = os.path.join(HERE, "..", "ships", "tex")
PH = os.path.join(HERE, "tex")
MATS = {}


def reset():
    MATS.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.8, metal=0.0, emit=None, tex=None, double=False):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = not double
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 4.0
    if tex:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        path = os.path.join(PH, tex) if os.path.exists(os.path.join(PH, tex)) else os.path.join(TEX, tex)
        t.image = bpy.data.images.load(path, check_existing=True)
        if color != (1, 1, 1):
            mix = m.node_tree.nodes.new("ShaderNodeMixRGB")
            mix.blend_type = "MULTIPLY"
            mix.inputs["Fac"].default_value = 1.0
            mix.inputs["Color2"].default_value = (*color, 1)
            m.node_tree.links.new(t.outputs["Color"], mix.inputs["Color1"])
            m.node_tree.links.new(mix.outputs["Color"], b.inputs["Base Color"])
        else:
            m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    MATS[name] = m
    return m


def M():
    return dict(
        plank=mat("plank", (1, 1, 1), 0.85, tex="brown_planks_04_diff.jpg"),
        darkwood=mat("darkwood", (1, 1, 1), 0.9, tex="hull.jpg"),
        stone=mat("stone", (1, 1, 1), 0.92, tex="old_stone_wall_diff.jpg"),
        darkstone=mat("darkstone", (1, 1, 1), 0.92, tex="dark_stone_diff.jpg"),
        roof=mat("roof", (1, 1, 1), 0.85, tex="red_slate_roof_tiles_01_diff.jpg"),
        slate=mat("slate", (1, 1, 1), 0.7, tex="slate_roof_diff.jpg"),
        thatch=mat("thatch", (1, 1, 1), 0.95, tex="thatch_roof_angled_diff.jpg"),
        white=mat("white", (1, 1, 1), 0.85, tex="plastered_stone_wall_diff.jpg"),
        paint=mat("paintwhite", (1, 1, 1), 0.8, tex="painted_plaster_wall_diff.jpg"),
        red=mat("red", (1, 1, 1), 0.75, tex="red_plaster_diff.jpg"),
        metal=mat("metal", (0.08, 0.08, 0.09), 0.45, metal=0.8),
        rope=mat("rope", (0.3, 0.22, 0.13), 0.95),
        glow=mat("lantern", (1.0, 0.8, 0.45), 0.4, emit=(1.0, 0.7, 0.3)),
        window=mat("glass", (0.9, 0.7, 0.35), 0.3, emit=(0.95, 0.62, 0.28)),
        sail=mat("sail", (0.9, 0.86, 0.76), 0.9, double=True),
        flag=mat("flag", (0.62, 0.1, 0.12), 0.8, double=True),
        hat=mat("hat", (0.78, 0.16, 0.12), 0.7),
        cream=mat("cream", (0.93, 0.88, 0.74), 0.8),
        canvas_red=mat("canvas_red", (0.72, 0.18, 0.14), 0.9, double=True),
        canvas_white=mat("canvas_white", (0.9, 0.86, 0.76), 0.9, double=True),
        black=mat("blackflag", (0.06, 0.06, 0.07), 0.8, double=True),
        moss=mat("moss", (0.32, 0.42, 0.2), 0.95),
    )


def link(name, bm, materials):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    for m in materials:
        o.data.materials.append(m)
    bpy.context.collection.objects.link(o)
    return o


UV_SCALE = 0.25


def project(bm):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        for l in f.loops:
            co = l.vert.co
            if abs(n.z) > 0.7:
                l[uv].uv = (co.x * UV_SCALE, co.y * UV_SCALE)
            elif abs(n.x) > abs(n.y):
                l[uv].uv = (co.y * UV_SCALE, co.z * UV_SCALE)
            else:
                l[uv].uv = (co.x * UV_SCALE, co.z * UV_SCALE)


def box(name, c, s, m, rz=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Matrix.Rotation(rz, 4, "Z"), verts=bm.verts)
    bm.normal_update()
    project(bm)
    return link(name, bm, [m])


def cyl(name, a, b, r, m, segs=10, r2=None):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    d = b - a
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            co = l.vert.co
            ang = math.atan2(co.y, co.x)
            l[uv].uv = ((ang / (2 * math.pi)) * 2 * math.pi * max(r, 0.1) * UV_SCALE, (co.z + d.length / 2) * UV_SCALE)
    rot = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ rot, verts=bm.verts)
    return link(name, bm, [m])


def roof(name, c, w, d, h, m, rz=0.0):
    bm = bmesh.new()
    x, y, z = c
    v = [bm.verts.new(p) for p in [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0), (-w / 2, 0, h), (w / 2, 0, h)]]
    for f in [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)]:
        bm.faces.new([v[i] for i in f])
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Matrix.Rotation(rz, 4, "Z"), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            co = l.vert.co
            l[uv].uv = (co.x * UV_SCALE, (co.y + co.z) * UV_SCALE)
    return link(name, bm, [m])


def pier(m, length=60.0, width=6.0):
    for i in range(int(length / 2.2)):
        x = i * 2.2
        box(f"plank_{i}", (x, 0, 1.6), (2.0, width, 0.22), m["plank"], rz=random.uniform(-0.015, 0.015))
    for i in range(0, int(length / 6) + 1):
        x = i * 6
        for side in (-1, 1):
            cyl(f"post_{i}_{side}", (x, side * width / 2, -6), (x, side * width / 2, 2.6), 0.32, m["darkwood"], segs=8)
    for side in (-1, 1):
        box(f"rail_{side}", (length / 2, side * width / 2, 2.4), (length, 0.18, 0.18), m["darkwood"])
    end = length - 1
    for k in range(3):
        cyl(f"barrel_{k}", (end - k * 1.4, -1.6, 1.7), (end - k * 1.4, -1.6, 3.0), 0.55, m["darkwood"], segs=12, r2=0.5)
    box("crate_a", (end - 4.5, 1.8, 2.3), (1.2, 1.2, 1.2), m["plank"])
    box("crate_b", (end - 5.8, 1.6, 2.1), (1.0, 1.0, 0.9), m["plank"])
    cyl("lamp_post", (end, 2.6, 1.7), (end, 2.6, 6.0), 0.12, m["metal"], segs=6)
    box("lantern_pier", (end, 2.6, 6.2), (0.5, 0.5, 0.7), m["glow"])


def bar(m):
    box("floor", (0, 0, 0.5), (14, 10, 1.0), m["plank"])
    for side in (-1, 1):
        box(f"wall_side_{side}", (0, side * 4.8, 3.5), (13.6, 0.4, 5.0), m["darkwood"])
    box("wall_back", (-6.8, 0, 3.5), (0.4, 9.6, 5.0), m["darkwood"])
    box("wall_front_l", (6.8, -3.2, 3.5), (0.4, 3.2, 5.0), m["darkwood"])
    box("wall_front_r", (6.8, 3.2, 3.5), (0.4, 3.2, 5.0), m["darkwood"])
    box("lintel", (6.8, 0, 5.4), (0.4, 3.2, 1.2), m["darkwood"])
    roof("roof_main", (0, 0, 6.0), 15.5, 11.5, 3.6, m["thatch"])
    for side in (-1, 1):
        for k in range(3):
            box(f"window_{side}_{k}", (-3.5 + k * 3.5, side * 5.02, 3.8), (1.4, 0.06, 1.2), m["window"])
    box("sign", (7.6, 0, 7.0), (0.15, 4.8, 1.4), m["plank"])
    box("sign_paint", (7.7, 0, 7.0), (0.04, 4.2, 0.9), m["red"])
    cyl("sign_arm", (6.9, 0, 7.8), (7.9, 0, 7.8), 0.08, m["metal"], segs=6)
    box("deck", (10.5, 0, 0.5), (7, 14, 0.6), m["plank"])
    for k in range(4):
        y = -5 + k * 3.3
        cyl(f"table_{k}", (11, y, 0.8), (11, y, 2.0), 0.9, m["darkwood"], segs=12, r2=0.9)
        cyl(f"barrel_{k}", (12.8, y + 1.1, 0.8), (12.8, y + 1.1, 2.2), 0.55, m["darkwood"], segs=10, r2=0.5)
    for side in (-1, 1):
        cyl(f"post_{side}", (13.6, side * 6.6, 0.8), (13.6, side * 6.6, 5.6), 0.12, m["darkwood"], segs=6)
        box(f"lantern_{side}", (13.6, side * 6.6, 5.9), (0.5, 0.5, 0.7), m["glow"])
    cyl("rope_line", (13.6, -6.6, 5.4), (13.6, 6.6, 5.4), 0.04, m["rope"], segs=4)
    cyl("chimney", (-5, 3, 6), (-5, 3, 10.5), 0.7, m["stone"], segs=8)
    cyl("flagpole", (-6.5, -4.2, 6), (-6.5, -4.2, 13), 0.1, m["darkwood"], segs=6)
    box("flag", (-5.4, -4.2, 12.3), (2.2, 0.05, 1.3), m["flag"])


def house(m, w=8, d=6, h=4.5, tone="roof"):
    box("walls", (0, 0, h / 2), (w, d, h), m["white"])
    box("base", (0, 0, 0.4), (w + 0.4, d + 0.4, 0.8), m["stone"])
    roof("roof", (0, 0, h), w + 1.0, d + 1.2, 2.8, m[tone])
    box("door", (w / 2 + 0.02, 0, 1.2), (0.06, 1.2, 2.2), m["darkwood"])
    for k in (-1, 1):
        box(f"window_{k}", (w / 2 + 0.03, k * d * 0.3, 2.8), (0.06, 1.0, 1.0), m["window"])
    cyl("chimney", (-w * 0.3, d * 0.2, h), (-w * 0.3, d * 0.2, h + 3.5), 0.5, m["stone"], segs=6)


def fort(m):
    cyl("tower", (0, 0, 0), (0, 0, 22), 7, m["stone"], segs=16, r2=6.2)
    cyl("tower_top", (0, 0, 22), (0, 0, 24), 7.4, m["darkstone"], segs=16)
    for k in range(12):
        a = k / 12 * math.pi * 2
        box(f"merlon_{k}", (math.cos(a) * 6.8, math.sin(a) * 6.8, 25), (1.6, 1.6, 2.0), m["darkstone"], rz=a)
    for side in (-1, 1):
        box(f"wall_{side}", (14 * side, 8, 6), (22, 3.5, 12), m["stone"], rz=side * 0.35)
    for k in range(5):
        box(f"window_{k}", (math.cos(k) * 7.05, math.sin(k) * 7.05, 8 + k * 2.6), (0.2, 1.0, 1.6), m["window"], rz=k)
    cyl("flagpole", (0, 0, 24), (0, 0, 34), 0.18, m["darkwood"], segs=6)
    box("flag", (2.2, 0, 32.6), (4.2, 0.08, 2.6), m["flag"])


def keep(m):
    cyl("keep", (0, 0, 0), (0, 0, 30), 6, m["darkstone"], segs=12, r2=4.8)
    roof_cone = cyl("roof", (0, 0, 30), (0, 0, 40), 6.2, m["slate"], segs=12, r2=0.2)
    for k in range(6):
        box(f"window_{k}", (math.cos(k * 1.1) * 5.5, math.sin(k * 1.1) * 5.5, 10 + k * 3.2), (0.3, 1.0, 1.8), m["window"], rz=k * 1.1)
    cyl("flagpole", (0, 0, 39), (0, 0, 46), 0.15, m["metal"], segs=6)
    box("flag", (1.8, 0, 45), (3.4, 0.08, 2.0), m["flag"])


def lighthouse(m):
    for k in range(6):
        z0, z1 = k * 4.5, (k + 1) * 4.5
        r0, r1 = 4.2 - k * 0.32, 4.2 - (k + 1) * 0.32
        cyl(f"band_{k}", (0, 0, z0), (0, 0, z1), r0, m["paint"] if k % 2 == 0 else m["red"], segs=24, r2=r1)
    cyl("gallery", (0, 0, 27), (0, 0, 27.6), 3.6, m["darkstone"], segs=20)
    cyl("lantern_room", (0, 0, 27.6), (0, 0, 31), 2.0, m["glow"], segs=16)
    cyl("cap", (0, 0, 31), (0, 0, 34), 2.4, m["slate"], segs=16, r2=0.3)
    cyl("base", (0, 0, -2), (0, 0, 0.5), 6, m["stone"], segs=16, r2=5.6)


def ring(name, c, r, h, m, segs=24, z=0.0):
    return cyl(name, (c[0], c[1], z), (c[0], c[1], z + h), r, m, segs=segs)


def tavern(m):
    cyl("plinth", (0, 0, -1.5), (0, 0, 0.6), 7.6, m["stone"], segs=24, r2=7.2)
    ring("walls", (0, 0), 6.6, 5.6, m["white"], segs=24, z=0.6)
    for k in range(8):
        a = k / 8 * math.pi * 2
        cyl(f"beam_{k}", (math.cos(a) * 6.7, math.sin(a) * 6.7, 0.6), (math.cos(a) * 6.7, math.sin(a) * 6.7, 6.2), 0.22, m["darkwood"], segs=6)
    for k in range(6):
        a = (k + 0.5) / 8 * math.pi * 2 + 0.4
        box(f"window_{k}", (math.cos(a) * 6.66, math.sin(a) * 6.66, 3.4), (0.12, 1.3, 1.3), m["window"], rz=a)
    cyl("eave", (0, 0, 6.2), (0, 0, 6.9), 8.4, m["darkwood"], segs=24, r2=8.0)
    cyl("hat", (0, 0, 6.9), (0, 0, 13.5), 8.0, m["hat"], segs=24, r2=3.2)
    cyl("hat_bend", (0, 0, 13.5), (1.6, 0.4, 17.0), 3.2, m["hat"], segs=16, r2=1.4)
    cyl("hat_tip", (1.6, 0.4, 17.0), (3.4, 0.9, 18.2), 1.4, m["hat"], segs=12, r2=0.15)
    cyl("hat_band", (0, 0, 6.85), (0, 0, 7.6), 8.05, m["cream"], segs=24, r2=7.4)
    box("door", (6.62, 0, 2.0), (0.3, 1.8, 2.8), m["darkwood"])
    cyl("door_arch", (6.62, -0.9, 3.4), (6.62, 0.9, 3.4), 0.9, m["darkwood"], segs=12)
    box("deck", (9.6, 0, 0.45), (6.2, 13, 0.5), m["plank"])
    for side in (-1, 1):
        for k in range(2):
            y = side * (2.6 + k * 3.0)
            cyl(f"table_{side}_{k}", (10.2, y, 0.7), (10.2, y, 1.9), 0.9, m["darkwood"], segs=12)
            cyl(f"stool_{side}_{k}", (11.8, y, 0.7), (11.8, y, 1.4), 0.4, m["darkwood"], segs=8)
            box(f"mug_{side}_{k}", (10.2, y, 2.15), (0.35, 0.35, 0.5), m["cream"])
    for side in (-1, 1):
        cyl(f"post_{side}", (12.4, side * 6.2, 0.7), (12.4, side * 6.2, 5.4), 0.13, m["darkwood"], segs=6)
        box(f"lantern_{side}", (12.4, side * 6.2, 5.7), (0.5, 0.5, 0.7), m["glow"])
    cyl("garland", (12.4, -6.2, 5.2), (12.4, 6.2, 5.2), 0.05, m["rope"], segs=4)
    cyl("sign_post", (8.2, -5.4, 0.7), (8.2, -5.4, 6.6), 0.16, m["darkwood"], segs=6)
    cyl("sign_arm", (8.2, -5.4, 6.3), (8.2, -2.8, 6.3), 0.1, m["metal"], segs=6)
    box("sign", (8.2, -3.6, 5.3), (0.16, 2.4, 1.6), m["plank"])
    cyl("sign_mug", (8.32, -3.6, 4.9), (8.32, -3.6, 5.8), 0.45, m["cream"], segs=10)
    cyl("chimney", (-3.2, 2.8, 8), (-3.2, 2.8, 13), 0.8, m["stone"], segs=8)
    for k in range(5):
        a = 2.2 + k * 0.45
        cyl(f"shroom_stem_{k}", (math.cos(a) * 8.8, math.sin(a) * 8.8, -0.5), (math.cos(a) * 8.8, math.sin(a) * 8.8, 1.2 + (k % 2) * 0.6), 0.35, m["cream"], segs=8)
        cyl(f"shroom_cap_{k}", (math.cos(a) * 8.8, math.sin(a) * 8.8, 1.2 + (k % 2) * 0.6), (math.cos(a) * 8.8, math.sin(a) * 8.8, 1.9 + (k % 2) * 0.6), 1.0, m["hat"], segs=10, r2=0.2)


def yard(m):
    box("shed_floor", (-10, 0, 0.3), (9, 14, 0.6), m["plank"])
    box("shed_back", (-14.3, 0, 3.6), (0.4, 14, 6.6), m["darkwood"])
    for side in (-1, 1):
        box(f"shed_side_{side}", (-10, side * 6.8, 3.6), (8.6, 0.4, 6.6), m["darkwood"])
    roof("shed_roof", (-10, 0, 6.9), 10.4, 15.6, 3.0, m["slate"], rz=math.pi / 2)
    for k in range(3):
        box(f"timber_{k}", (-9.5, -4 + k * 0.7, 0.9 + k * 0.45), (6.5, 0.6, 0.4), m["plank"])
    box("slip", (6, 0, 0.35), (20, 7, 0.5), m["plank"])
    for k in range(6):
        box(f"rail_{k}", (-3 + k * 3.6, 0, 0.75), (0.5, 6.4, 0.4), m["darkwood"])
    for k in range(4):
        x = 0 + k * 4.2
        for side in (-1, 1):
            box(f"stock_{k}_{side}", (x, side * 1.6, 1.2), (0.7, 0.7, 1.6), m["darkwood"])
    for k in range(5):
        x = -1 + k * 4.4
        for side in (-1, 1):
            cyl(f"scaffold_{k}_{side}", (x, side * 4.2, 0.6), (x, side * 4.2, 9.5), 0.16, m["darkwood"], segs=6)
        box(f"walk_{k}", (x, 0, 7.5), (0.25, 8.6, 0.25), m["darkwood"])
    for side in (-1, 1):
        box(f"walkway_{side}", (7.8, side * 4.2, 7.5), (18, 1.2, 0.2), m["plank"])
        box(f"walkway_low_{side}", (7.8, side * 4.2, 4.0), (18, 1.0, 0.2), m["plank"])
    cyl("crane_mast", (4, 8.5, 0.5), (4, 8.5, 16), 0.45, m["darkwood"], segs=8)
    cyl("crane_jib", (4, 8.5, 15), (10, 2, 15.6), 0.3, m["darkwood"], segs=8)
    cyl("crane_stay", (4, 8.5, 16), (10, 2, 15.6), 0.06, m["rope"], segs=4)
    cyl("crane_rope", (10, 2, 15.6), (10, 2, 9.5), 0.06, m["rope"], segs=4)
    box("crane_load", (10, 2, 9.0), (1.4, 1.4, 1.0), m["plank"])
    cyl("crane_drum", (3.2, 7.6, 1.4), (4.8, 9.4, 1.4), 0.7, m["darkwood"], segs=10)
    for k in range(3):
        x = -4 + k * 5.4
        y = -9.2
        tone = m["canvas_red"] if k % 2 == 0 else m["canvas_white"]
        box(f"stall_{k}", (x, y, 1.1), (4.2, 2.2, 1.1), m["plank"])
        for dx in (-1, 1):
            for dy in (-1, 1):
                cyl(f"stall_post_{k}_{dx}_{dy}", (x + dx * 2.0, y + dy * 1.0, 0.5), (x + dx * 2.0, y + dy * 1.0, 3.6), 0.1, m["darkwood"], segs=6)
        roof(f"awning_{k}", (x, y, 3.6), 4.8, 2.8, 1.0, tone, rz=math.pi / 2)
        for g in range(3):
            box(f"goods_{k}_{g}", (x - 1.2 + g * 1.2, y, 1.9), (0.7, 0.7, 0.5), [m["cream"], m["hat"], m["moss"]][(g + k) % 3])
    cyl("flagpole", (-14, -6.4, 0.5), (-14, -6.4, 14), 0.14, m["darkwood"], segs=6)
    box("flag", (-12.7, -6.4, 13.2), (2.6, 0.06, 1.5), m["flag"])


def hideout(m):
    for dx in (-1, 1):
        for dy in (-1, 1):
            cyl(f"stilt_{dx}_{dy}", (dx * 3.0, dy * 2.4, -1.5), (dx * 3.0, dy * 2.4, 1.4), 0.24, m["darkwood"], segs=6)
    box("floor", (0, 0, 1.5), (7.2, 6.0, 0.3), m["plank"])
    for side in (-1, 1):
        box(f"wall_{side}", (0, side * 2.8, 3.3), (6.6, 0.25, 3.4), m["darkwood"], rz=side * 0.02)
    box("wall_back", (-3.3, 0, 3.3), (0.25, 5.6, 3.4), m["darkwood"])
    box("wall_front_l", (3.3, -1.8, 3.3), (0.25, 2.0, 3.4), m["darkwood"])
    box("wall_front_r", (3.3, 1.8, 3.3), (0.25, 2.0, 3.4), m["darkwood"])
    roof("roof", (0, 0, 5.0), 8.0, 7.0, 2.2, m["thatch"])
    box("jetty", (6.8, 0, 1.4), (7.0, 2.4, 0.25), m["plank"])
    for k in range(3):
        for side in (-1, 1):
            cyl(f"jetty_post_{k}_{side}", (4.4 + k * 2.4, side * 1.2, -2), (4.4 + k * 2.4, side * 1.2, 2.2), 0.16, m["darkwood"], segs=6)
    cyl("lamp_post", (9.8, 1.2, 1.4), (9.8, 1.2, 4.8), 0.1, m["metal"], segs=6)
    box("lantern", (9.8, 1.2, 5.1), (0.45, 0.45, 0.6), m["glow"])
    cyl("flagpole", (-3.0, -2.4, 5.0), (-3.0, -2.4, 10.5), 0.1, m["darkwood"], segs=6)
    box("flag", (-2.0, -2.4, 9.8), (2.0, 0.05, 1.2), m["black"])
    cyl("rope_coil", (2.2, 1.6, 1.65), (2.2, 1.6, 1.95), 0.6, m["rope"], segs=10)


def merge():
    groups = {}
    for o in list(bpy.data.objects):
        if o.type != "MESH":
            continue
        groups.setdefault(o.data.materials[0].name if o.data.materials else "misc", []).append(o)
    for key, objs in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        bpy.context.view_layer.objects.active.name = key


def build(name, fn):
    reset()
    random.seed(7)
    fn(M())
    merge()
    for o in bpy.data.objects:
        o.select_set(True)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_image_format="JPEG", export_yup=True)
    print("WROTE", path)


MODELS = {"bar": bar, "house": house, "keep": keep, "lighthouse": lighthouse, "tavern": tavern, "yard": yard, "hideout": hideout}
for name in ARGS[1:] or list(MODELS):
    build(name, MODELS[name])
