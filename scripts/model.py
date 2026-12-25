"""Lanza models/<nombre>.py en una escena vacía, exporta src/assets/<nombre>.glb y
guarda en artifacts/<nombre>.png una vista desde cuatro ángulos para revisarlo."""
import math
import runpy
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

script = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
game = script.parent.parent
glb = game / "src/assets" / f"{script.stem}.glb"
preview = game / "artifacts" / f"{script.stem}.png"
glb.parent.mkdir(parents=True, exist_ok=True)
preview.parent.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
runpy.run_path(str(script), run_name="__main__")
bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_apply=True)

# Medidas del modelo final, con los modificadores aplicados.
graph = bpy.context.evaluated_depsgraph_get()
triangles, corners = 0, []
for obj in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
    evaluated = obj.evaluated_get(graph)
    triangles += sum(len(p.vertices) - 2 for p in evaluated.data.polygons)
    corners += [obj.matrix_world @ Vector(c) for c in evaluated.bound_box]
if not corners:
    raise SystemExit("El script no ha creado ninguna malla")
low, high = (Vector(f(c[i] for c in corners) for i in range(3)) for f in (min, max))
center, radius = (low + high) / 2, (high - low).length / 2

scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x, scene.render.resolution_y = 800, 600
scene.view_settings.view_transform = "Standard"
scene.world = bpy.data.worlds.new("preview")
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.3, 0.34, 0.4, 1)
for angle, energy in ((40, 2.0), (-130, 0.6)):
    light = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    light.data.energy, light.data.angle = energy, 0.3
    light.rotation_euler = (math.radians(45), 0, math.radians(angle))
    scene.collection.objects.link(light)
camera = scene.camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
scene.collection.objects.link(camera)

tiles = []
for azimuth, elevation in ((35, 18), (90, 5), (215, 25), (0, 8)):  # +X es el frente
    a, e = math.radians(azimuth), math.radians(elevation)
    direction = Vector((math.cos(a) * math.cos(e), -math.sin(a) * math.cos(e), math.sin(e)))
    camera.location = center + direction * radius * 3.4
    camera.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    scene.render.filepath = str(preview)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(preview))
    tiles.append(np.array(image.pixels[:]).reshape(600, 800, 4))
    bpy.data.images.remove(image)
sheet = bpy.data.images.new("sheet", 1600, 1200)
sheet.pixels = np.vstack([np.hstack(tiles[2:]), np.hstack(tiles[:2])]).ravel()
sheet.filepath_raw, sheet.file_format = str(preview), "PNG"
sheet.save()

size = high - low
print(f"\n{glb}\n{triangles} triángulos, {glb.stat().st_size / 1024:.0f} kB, "
      f"{size.x:.2f} x {size.y:.2f} x {size.z:.2f} m\nVista previa: {preview}")
