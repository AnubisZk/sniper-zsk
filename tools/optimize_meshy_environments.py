"""Quest-ready optimization for the Meshy environment GLBs used by Son Safak XR.

Run with Blender in background mode. Source files stay untouched; optimized GLBs
are centered, grounded, resized to real-world dimensions and exported to public/models.
"""

import bpy
import json
import os
import sys
from mathutils import Vector


ASSETS = [
    {
        "output": "MeshyForestPassQuest.glb",
        "name": "MeshyForestPassQuest",
        "horizontal_m": 36.0,
        "target_triangles": 55_000,
    },
    {
        "output": "MeshyWarVillageQuest.glb",
        "name": "MeshyWarVillageQuest",
        "horizontal_m": 48.0,
        "target_triangles": 75_000,
    },
    {
        "output": "MeshyNormandyFarmQuest.glb",
        "name": "MeshyNormandyFarmQuest",
        "horizontal_m": 30.0,
        "target_triangles": 60_000,
    },
]


def triangle_count(mesh):
    return sum(max(0, len(poly.vertices) - 2) for poly in mesh.polygons)


def world_bounds(objects):
    points = [obj.matrix_world @ Vector(corner) for obj in objects for corner in obj.bound_box]
    minimum = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    maximum = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    return minimum, maximum


def optimize(asset, output_dir):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=asset["source"])
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"Mesh bulunamadi: {asset['source']}")

    before = sum(triangle_count(obj.data) for obj in meshes)
    ratio = min(1.0, asset["target_triangles"] / max(before, 1))
    for obj in meshes:
        local_triangles = triangle_count(obj.data)
        if local_triangles <= 2_000 or ratio >= 0.999:
            continue
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        modifier = obj.modifiers.new(name="Quest_LOD", type="DECIMATE")
        modifier.decimate_type = "COLLAPSE"
        modifier.ratio = ratio
        modifier.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        obj.select_set(False)

    for image in bpy.data.images:
        if image.name == "Render Result" or image.size[0] == 0 or image.size[1] == 0:
            continue
        largest = max(image.size[0], image.size[1])
        if largest > 1024:
            factor = 1024.0 / largest
            image.scale(max(1, round(image.size[0] * factor)), max(1, round(image.size[1] * factor)))

    minimum, maximum = world_bounds(meshes)
    horizontal = max(maximum.x - minimum.x, maximum.y - minimum.y)
    scale = asset["horizontal_m"] / max(horizontal, 0.001)
    center_x = (minimum.x + maximum.x) * 0.5
    center_y = (minimum.y + maximum.y) * 0.5

    root = bpy.data.objects.new(asset["name"], None)
    bpy.context.scene.collection.objects.link(root)
    root.scale = (scale, scale, scale)
    root.location = (-center_x * scale, -center_y * scale, -minimum.z * scale)
    for obj in list(bpy.context.scene.objects):
        if obj is root or obj.parent is not None:
            continue
        obj.parent = root

    for obj in meshes:
        obj.name = asset["name"] + "_Mesh"
        obj.data.name = asset["name"] + "_Geometry"
        obj["quest_lod"] = True
        obj["source"] = "Meshy AI"

    output_path = os.path.join(output_dir, asset["output"])
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        export_apply=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )

    after = sum(triangle_count(obj.data) for obj in meshes)
    return {
        "name": asset["name"],
        "source_bytes": os.path.getsize(asset["source"]),
        "output_bytes": os.path.getsize(output_path),
        "triangles_before": before,
        "triangles_after": after,
        "decimate_ratio": round(ratio, 5),
        "horizontal_m": asset["horizontal_m"],
        "output": output_path,
    }


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(args) != 4:
        raise SystemExit(
            "Kullanim: blender --background --python SCRIPT -- "
            "OUTPUT_DIR FOREST.glb VILLAGE.glb FARM.glb"
        )
    output_dir = os.path.abspath(args[0])
    os.makedirs(output_dir, exist_ok=True)
    for asset, source in zip(ASSETS, args[1:]):
        asset["source"] = os.path.abspath(source)
    results = [optimize(asset, output_dir) for asset in ASSETS]
    print("QUEST_OPTIMIZATION=" + json.dumps(results, ensure_ascii=False))


if __name__ == "__main__":
    main()
