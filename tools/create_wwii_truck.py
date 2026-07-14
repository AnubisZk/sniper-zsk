import bpy
import math
import os
import sys

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
output = args[0] if args else os.path.join(os.getcwd(), "WWIITruck.glb")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def mat(name, color, metallic=0.0, roughness=0.7):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return m

olive = mat("Olive Drab", (0.12, 0.16, 0.08), 0.15, 0.72)
olive_dark = mat("Dark Olive", (0.055, 0.075, 0.04), 0.2, 0.74)
rubber = mat("Tire Rubber", (0.018, 0.02, 0.018), 0.0, 0.92)
steel = mat("Blackened Steel", (0.045, 0.05, 0.045), 0.75, 0.42)
canvas = mat("Weathered Canvas", (0.22, 0.25, 0.13), 0.0, 0.96)
glass = mat("Dusty Glass", (0.08, 0.16, 0.17), 0.2, 0.18)
lamp = mat("Headlamp", (0.78, 0.68, 0.43), 0.1, 0.24)
wood = mat("Cargo Wood", (0.17, 0.10, 0.045), 0.0, 0.9)

def cube(name, loc, scale, material, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = (scale[0] / 2, scale[1] / 2, scale[2] / 2)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = o.modifiers.new("Soft stamped edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
    o.data.materials.append(material)
    return o

def cylinder(name, loc, radius, depth, material, rotation=(0, 0, 0), vertices=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth,
                                        location=loc, rotation=rotation)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(material)
    bevel = o.modifiers.new("Edge roll", "BEVEL")
    bevel.width = min(radius * 0.08, 0.035)
    bevel.segments = 2
    return o

# Running gear and chassis
cube("Chassis", (0, 0, 0.68), (2.15, 4.9, 0.24), steel, 0.06)
cube("Front bumper", (0, 2.47, 0.72), (2.35, 0.18, 0.18), steel, 0.04)
cube("Rear bumper", (0, -2.42, 0.72), (2.25, 0.16, 0.18), steel, 0.04)

for axle_y in (1.55, -1.58):
    cylinder(f"Axle {axle_y}", (0, axle_y, 0.58), 0.09, 2.12, steel,
             rotation=(0, math.pi / 2, 0), vertices=16)
    for side in (-1, 1):
        wheel = cylinder(f"Wheel {side} {axle_y}", (side * 1.02, axle_y, 0.58),
                         0.52, 0.30, rubber, rotation=(0, math.pi / 2, 0), vertices=28)
        cylinder("Wheel hub", (side * 1.18, axle_y, 0.58), 0.19, 0.04, steel,
                 rotation=(0, math.pi / 2, 0), vertices=20)

# Engine bay and cab
cube("Hood", (0, 1.38, 1.22), (1.82, 1.55, 0.70), olive, 0.08)
cube("Hood top", (0, 1.38, 1.60), (1.75, 1.48, 0.08), olive_dark, 0.03)
cube("Cab", (0, 0.18, 1.58), (2.02, 1.24, 1.62), olive, 0.09)
cube("Cab roof", (0, 0.10, 2.43), (2.12, 1.42, 0.16), olive_dark, 0.08)
cube("Left door inset", (-1.018, 0.13, 1.55), (0.035, 0.92, 1.06), olive_dark, 0.02)
cube("Right door inset", (1.018, 0.13, 1.55), (0.035, 0.92, 1.06), olive_dark, 0.02)
cube("Left handle", (-1.045, 0.36, 1.72), (0.035, 0.22, 0.035), steel, 0.01)
cube("Right handle", (1.045, 0.36, 1.72), (0.035, 0.22, 0.035), steel, 0.01)

# Windshield frame and panes at the front of the cab
cube("Windshield frame", (0, 0.825, 1.93), (1.82, 0.07, 0.72), steel, 0.025)
cube("Left windshield", (-0.45, 0.865, 1.94), (0.75, 0.025, 0.54), glass, 0.015)
cube("Right windshield", (0.45, 0.865, 1.94), (0.75, 0.025, 0.54), glass, 0.015)
cube("Windshield divider", (0, 0.89, 1.94), (0.055, 0.04, 0.62), steel, 0.01)

# Radiator grille, lamps and fenders
cube("Radiator", (0, 2.175, 1.22), (1.55, 0.09, 0.72), steel, 0.035)
for x in (-0.58, -0.35, -0.12, 0.12, 0.35, 0.58):
    cube("Grille slat", (x, 2.23, 1.22), (0.055, 0.055, 0.58), olive_dark, 0.01)
for x in (-0.78, 0.78):
    cylinder("Headlight body", (x, 2.21, 1.52), 0.19, 0.14, steel,
             rotation=(math.pi / 2, 0, 0), vertices=24)
    cylinder("Headlight lens", (x, 2.30, 1.52), 0.15, 0.025, lamp,
             rotation=(math.pi / 2, 0, 0), vertices=24)
    cube("Front fender", (x, 1.58, 1.02), (0.45, 1.55, 0.12), olive_dark, 0.08)

# Cargo bed, ribs and weathered canvas cover
cube("Cargo floor", (0, -1.48, 1.18), (2.10, 2.55, 0.20), wood, 0.04)
cube("Left cargo wall", (-1.02, -1.48, 1.62), (0.12, 2.55, 0.90), olive, 0.035)
cube("Right cargo wall", (1.02, -1.48, 1.62), (0.12, 2.55, 0.90), olive, 0.035)
cube("Tailgate", (0, -2.73, 1.62), (2.05, 0.12, 0.90), olive, 0.035)

for y in (-2.5, -1.82, -1.14, -0.46):
    cube("Canvas rib left", (-0.94, y, 2.36), (0.065, 0.065, 1.40), steel, 0.015)
    cube("Canvas rib right", (0.94, y, 2.36), (0.065, 0.065, 1.40), steel, 0.015)
    cube("Canvas rib top", (0, y, 3.02), (1.92, 0.065, 0.065), steel, 0.015)

cover = cube("Canvas cover", (0, -1.48, 2.38), (1.98, 2.42, 1.30), canvas, 0.20)
cover.scale.x = 0.98
cube("Canvas rear flap", (0, -2.715, 2.33), (1.84, 0.035, 1.10), canvas, 0.04)

# Mirrors, steps, fuel tank and spare wheel
for side in (-1, 1):
    cube("Mirror arm", (side * 1.16, 0.61, 1.98), (0.30, 0.035, 0.035), steel, 0.01)
    cube("Mirror", (side * 1.31, 0.61, 2.02), (0.16, 0.05, 0.22), steel, 0.03)
    cube("Cab step", (side * 1.03, -0.08, 0.91), (0.34, 0.86, 0.10), steel, 0.03)

cylinder("Fuel tank", (-1.03, -0.72, 0.92), 0.27, 0.78, olive_dark,
         rotation=(math.pi / 2, 0, 0), vertices=24)
cylinder("Spare tire", (1.12, -0.56, 1.48), 0.46, 0.24, rubber,
         rotation=(0, math.pi / 2, 0), vertices=28)
cylinder("Spare hub", (1.25, -0.56, 1.48), 0.17, 0.04, steel,
         rotation=(0, math.pi / 2, 0), vertices=20)

# Add a subtle military star to the hood as a raised five-point mesh.
verts = []
for i in range(10):
    angle = math.radians(90 + i * 36)
    radius = 0.25 if i % 2 == 0 else 0.105
    verts.append((math.cos(angle) * radius, math.sin(angle) * radius, 0))
mesh = bpy.data.meshes.new("Star mesh")
mesh.from_pydata(verts, [], [list(range(10))])
star = bpy.data.objects.new("Allied star", mesh)
bpy.context.collection.objects.link(star)
star.location = (0, 1.45, 1.655)
star.rotation_euler = (0, 0, 0)
star.data.materials.append(lamp)

# Smooth cylindrical parts, keep stamped panels crisp.
for obj in bpy.context.scene.objects:
    if obj.type == "MESH" and ("Wheel" in obj.name or "Headlight" in obj.name or "tank" in obj.name.lower()):
        for poly in obj.data.polygons:
            poly.use_smooth = True

bpy.context.scene.render.engine = "BLENDER_EEVEE"
bpy.ops.wm.save_as_mainfile(filepath=os.path.splitext(output)[0] + ".blend")
bpy.ops.export_scene.gltf(
    filepath=output,
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_materials="EXPORT",
)
print(f"Exported {output}")
