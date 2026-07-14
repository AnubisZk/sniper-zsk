import bpy
import math
import os
import random
import sys

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
mode = args[0] if args else "farm"
output = args[1] if len(args) > 1 else os.path.join(os.getcwd(), f"{mode}.glb")
random.seed(1944 if mode == "farm" else 1945)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def textured_mat(name, base, variance=0.12, roughness=0.85, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    size = 64
    image = bpy.data.images.new(f"{name}_Albedo", width=size, height=size)
    pixels = []
    seed = sum(ord(c) for c in name)
    rng = random.Random(seed)
    for y in range(size):
        for x in range(size):
            grain = math.sin(x * .32 + math.sin(y * .18)) * .035
            n = (rng.random() - .5) * variance + grain
            pixels.extend((max(0, min(1, base[0] + n)),
                           max(0, min(1, base[1] + n)),
                           max(0, min(1, base[2] + n)), 1.0))
    image.pixels.foreach_set(pixels)
    image.pack()
    tex = m.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    m.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return m


stone = textured_mat("Weathered Normandy Stone", (.42, .39, .33), .20, .98)
stone_dark = textured_mat("Battle Darkened Stone", (.19, .18, .16), .10, 1.0)
wood = textured_mat("Aged Oak", (.23, .13, .065), .16, .93)
wood_dark = textured_mat("Charred Wood", (.075, .047, .028), .07, .98)
roof = textured_mat("Weathered Slate", (.16, .17, .17), .10, .88)
glass = textured_mat("Dusty Glass", (.12, .20, .20), .03, .28)
hay = textured_mat("Dry Hay", (.58, .40, .13), .18, 1.0)
earth = textured_mat("Normandy Mud", (.20, .135, .075), .18, 1.0)
leaf = textured_mat("Summer Foliage", (.16, .27, .095), .13, .98)
leaf_dark = textured_mat("Forest Foliage", (.075, .16, .075), .08, 1.0)
moss = textured_mat("Moss", (.16, .25, .095), .12, 1.0)
water = textured_mat("Creek Water", (.075, .18, .20), .03, .18)
metal = textured_mat("Oxidized Iron", (.14, .12, .10), .05, .62, .65)
red = textured_mat("Faded Red Paint", (.35, .075, .045), .08, .82)
white = textured_mat("Chicken Feather", (.68, .64, .54), .10, .88)


def cube(name, loc, size, material, rot=(0, 0, 0), bevel=.04, collection=None):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    if bevel:
        b = o.modifiers.new("Worn edges", "BEVEL")
        b.width = bevel
        b.segments = 2
    return o


def cylinder(name, loc, radius, depth, material, rot=(0, 0, 0), vertices=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth,
                                        location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(material)
    return o


def sphere(name, loc, radius, material, scale=(1, 1, 1), detail=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=radius, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(material)
    return o


def torus(name, loc, major, minor, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor,
                                    major_segments=20, minor_segments=7,
                                    location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(material)
    return o


def make_tree(name, x, y, pine=False, scale=1.0):
    cylinder(f"{name}_Trunk", (x, y, 2.2 * scale), .28 * scale, 4.4 * scale, wood_dark)
    if pine:
        for i, (z, r) in enumerate(((4.0, 2.25), (5.4, 1.75), (6.6, 1.2))):
            bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=r * scale, radius2=.05,
                                            depth=3.4 * scale, location=(x, y, z * scale))
            bpy.context.object.name = f"{name}_PineCrown_{i}"
            bpy.context.object.data.materials.append(leaf_dark)
    else:
        for i, off in enumerate(((-.8, 0, 4.8), (.7, .2, 5.0), (0, -.55, 5.7))):
            sphere(f"{name}_OakCrown_{i}", (x + off[0] * scale, y + off[1] * scale,
                                           off[2] * scale), 1.55 * scale, leaf,
                   (1.15, .95, .85), 1)


def make_fence(name, start, end, gate=False):
    x1, y1 = start; x2, y2 = end
    length = math.hypot(x2-x1, y2-y1)
    angle = math.atan2(y2-y1, x2-x1)
    posts = max(2, int(length/2.6)+1)
    for i in range(posts):
        t = i/(posts-1)
        cylinder(f"{name}_Post_{i}", (x1+(x2-x1)*t, y1+(y2-y1)*t, .8), .09, 1.6, wood, vertices=8)
    for z in (.62, 1.15):
        cube(f"{name}_Rail_{z}", ((x1+x2)/2, (y1+y2)/2, z),
             (length, .11, .11), wood, rot=(0, 0, angle), bevel=.025)
    if gate:
        cube(f"{name}_GateBrace", ((x1+x2)/2, (y1+y2)/2, .88),
             (length*.72, .10, .10), wood_dark, rot=(0, .22, angle+.08), bevel=.02)


def make_crate(name, x, y, z=.45, size=(1.0, .7, .7)):
    cube(name, (x, y, z), size, wood, bevel=.025)
    for zz in (z-size[2]*.35, z+size[2]*.35):
        cube(f"{name}_Band", (x, y, zz), (size[0]*1.03, size[1]*1.03, .065), metal, bevel=.01)


def make_sandbags(name, cx, cy, count=12, radius=3.2):
    for i in range(count):
        a = math.pi*.12 + i/(count-1)*math.pi*.76
        x = cx + math.cos(a)*radius
        y = cy + math.sin(a)*radius
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, location=(x,y,.34))
        o=bpy.context.object; o.name=f"{name}_{i}"; o.scale=(.62,.32,.24)
        o.rotation_euler[2]=a; o.data.materials.append(earth)


def build_farm():
    # Large modular stone farmhouse.
    cube("Farmhouse_Walls", (12, 0, 3), (15, 9, 6), stone, bevel=.16)
    for side in (-1, 1):
        cube(f"Farmhouse_Roof_{side}", (12, side*2.35, 6.7), (16, 5.6, .32), roof,
             rot=(side*.55, 0, 0), bevel=.06)
    cube("Farmhouse_Chimney", (16.2, 1.1, 8.2), (1.15, 1.0, 4.0), stone_dark, bevel=.08)
    cube("Farmhouse_Door", (7.8, -4.55, 1.35), (2.0, .18, 2.7), wood_dark, bevel=.05)
    for x in (10.5, 14.2, 17.2):
        for z in (1.9, 4.25):
            cube(f"Farmhouse_Window_{x}_{z}", (x,-4.57,z), (1.45,.12,1.65), glass, bevel=.03)
            cube("Window_Lintel", (x,-4.66,z+1), (1.8,.22,.22), stone_dark, bevel=.02)
    # Individual stone modules break the silhouette and add weathering.
    for i in range(46):
        x=4.7+random.random()*14.6; z=.35+random.random()*5.15
        cube(f"FacadeStone_{i}",(x,-4.66,z),(.35+random.random()*.55,.12,.18+random.random()*.32),
             stone_dark,rot=(0,random.uniform(-.12,.12),random.uniform(-.08,.08)),bevel=.02)
    for i in range(9):
        cube(f"BattleScar_{i}",(18.9,-4.72,.6+i*.46),(.22,.09,.28),stone_dark,
             rot=(0,0,random.uniform(-.8,.8)),bevel=.01)

    # Traditional barn and partially open hinged doors.
    cube("Barn_Frame", (-12, 2, 2.7), (13, 10, 5.4), wood_dark, bevel=.12)
    for side in (-1,1):
        cube(f"Barn_Roof_{side}",(-12,2+side*2.7,6.25),(14,6.4,.3),roof,
             rot=(side*.58,0,0),bevel=.06)
    cube("Barn_Door_Left",(-15.25,-3.05,2.25),(3.0,.22,4.5),wood,rot=(0,0,-.24),bevel=.04)
    cube("Barn_Door_Right",(-8.6,-2.7,2.25),(3.0,.22,4.5),wood,rot=(0,0,.58),bevel=.04)
    for i in range(8):
        cube(f"Barn_Plank_{i}",(-18.2+i*1.75,-3.12,2.9),(1.55,.12,5.3),wood,
             rot=(0,0,random.uniform(-.018,.018)),bevel=.025)

    # Mud yard, ruts and hay.
    cube("Farmyard_Mud", (0,-2,.03), (52,34,.06), earth, bevel=0)
    for x in (-1.15,1.15):
        cube(f"Vehicle_Rut_{x}",(x,-7,.085),(.34,25,.055),stone_dark,bevel=.02)
    for i in range(11):
        x=random.uniform(-21,20); y=random.uniform(-12,13)
        cylinder(f"HayBale_{i}",(x,y,.62),.62,1.25,hay,rot=(0,math.pi/2,random.random()*math.pi),vertices=16)

    # Apple orchard, hedgerows and garden.
    for row in range(2):
        for col in range(5):
            x=-25+col*4.4; y=13+row*4.5
            make_tree(f"AppleTree_{row}_{col}",x,y,False,.62)
            for a in range(5):
                sphere("Apple",(x+random.uniform(-1,1),y+random.uniform(-.8,.8),3.3+random.random()*1.2),.08,red,detail=1)
    for i in range(20):
        sphere(f"Hedgerow_{i}",(-28+i*3.0,-17,.9),1.35,leaf_dark,(1.5,.72,.78),1)
    for row in range(5):
        cube(f"Garden_Row_{row}",(22,-9+row*1.35,.10),(10,.72,.18),earth,bevel=.06)
        for i in range(8):
            sphere("GardenPlant",(18+i*1.25,-9+row*1.35,.35),.28,leaf,(.9,.9,.6),1)

    # Cart, period farming equipment and atmospheric props.
    cube("WoodCart_Bed",(-2,8,1.0),(3.8,1.8,.35),wood,bevel=.07)
    for x in (-1.6,1.6):
        torus("WoodCart_Wheel",(-2+x,8,1.0),.82,.09,wood_dark,rot=(math.pi/2,0,0))
    for side in (-1,1):
        cube("Cart_Shaft",(-2+side*.45,10.4,.62),(.12,4.8,.12),wood_dark,rot=(0,0,0),bevel=.025)
    cylinder("Old_Barrel",(7,8,.7),.52,1.4,wood,vertices=18)
    cube("Rusty_Plow_Blade",(10,9,.35),(2.2,.18,.5),metal,rot=(0,.15,.35),bevel=.05)
    for i in range(7):
        x=random.uniform(-7,17); y=random.uniform(6,14)
        sphere(f"Chicken_Body_{i}",(x,y,.35),.28,white,(1,.72,.9),1)
        sphere(f"Chicken_Head_{i}",(x,y-.19,.62),.14,white,detail=1)
        bpy.ops.mesh.primitive_cone_add(vertices=6,radius1=.08,depth=.22,location=(x,y-.35,.61),rotation=(math.pi/2,0,0))
        bpy.context.object.name=f"Chicken_Beak_{i}"; bpy.context.object.data.materials.append(red)
    make_fence("NorthFence",(-28,-14),(28,-14),True)
    make_fence("EastFence",(28,-14),(28,18),False)


def build_forest():
    cube("ForestPass_MudRoad",(0,0,.035),(7,82,.07),earth,bevel=0)
    for x in (-1.4,1.4):
        cube(f"Military_TireTrack_{x}",(x,0,.085),(.34,80,.055),stone_dark,bevel=.015)
    # Creek and a modular oak bridge.
    cube("Creek_Water",(0,7,.08),(46,5.2,.12),water,bevel=.12)
    for i in range(10):
        cube(f"Bridge_Plank_{i}",(0,3.4+i*.8,.48),(7.4,.67,.22),wood,bevel=.045)
    for x in (-3.45,3.45):
        cube("Bridge_Rail",(x,7,.95),(.16,8.2,.16),wood_dark,bevel=.03)
        for y in (3.5,5.8,8.2,10.5):
            cylinder("Bridge_Post",(x,y,.88),.10,1.35,wood_dark,vertices=8)
    # Dense side belts, leaving the road corridor playable.
    for side in (-1,1):
        for i in range(22):
            x=side*(7+random.random()*18); y=-38+i*3.7+random.uniform(-1.2,1.2)
            make_tree(f"{'Pine' if i%2 else 'Oak'}_{side}_{i}",x,y,i%2==1,.65+random.random()*.5)
            if i%2==0:
                for b in range(2):
                    sphere("Undergrowth",(x+random.uniform(-2,2),y+random.uniform(-1.5,1.5),.55),
                           .75+random.random()*.45,leaf_dark,(1.3,.8,.7),1)
    # Fallen timber, broken branches and mossy rocks.
    for i in range(10):
        side=-1 if i%2 else 1
        x=side*random.uniform(6,17); y=random.uniform(-34,34)
        cylinder(f"FallenLog_{i}",(x,y,.46),.35+random.random()*.22,3.2+random.random()*3.8,
                 wood_dark,rot=(0,math.pi/2,random.uniform(-.8,.8)),vertices=12)
        for j in range(2):
            cube("BrokenBranch",(x+random.uniform(-2,2),y+random.uniform(-2,2),.28),
                 (2.4,.10,.10),wood_dark,rot=(random.uniform(-.4,.4),random.uniform(-.4,.4),random.random()*math.pi),bevel=.02)
    for i in range(28):
        side=-1 if i%2 else 1
        x=side*random.uniform(5,21); y=random.uniform(-39,39)
        sphere(f"MossRock_{i}",(x,y,.35),.48+random.random()*.65,stone,(1.4,.9,.65),1)
        sphere("MossPatch",(x,y,.68),.34+random.random()*.35,moss,(1.3,1,.28),1)
    # Defensive positions and abandoned supplies.
    make_sandbags("North_Sandbags",9,-12,14,3.6)
    make_sandbags("South_Sandbags",-9,23,12,3.1)
    torus("Foxhole_Rim_A",(12,15,.16),2.0,.42,earth)
    torus("Foxhole_Rim_B",(-13,-23,.16),1.8,.40,earth)
    for i,(x,y) in enumerate(((8,-8),(10,-7),(-8,18),(-10,19),(15,27))):
        make_crate(f"Ammunition_Crate_{i}",x,y,.42,(1.05,.72,.68))


if mode == "farm":
    build_farm()
elif mode == "forest":
    build_forest()
else:
    raise SystemExit("Mode must be farm or forest")

for obj in bpy.context.scene.objects:
    if obj.type == "MESH":
        for poly in obj.data.polygons:
            if "Stone" not in obj.name and "Plank" not in obj.name:
                poly.use_smooth = True

bpy.context.scene.render.engine = "BLENDER_EEVEE"
os.makedirs(os.path.dirname(output), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.splitext(output)[0] + ".blend")
bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", export_apply=True,
                          export_yup=True, export_materials="EXPORT")
print(f"Exported {mode} environment to {output}")
