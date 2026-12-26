"""Lanza models/<nombre>.py en una escena vacía, exporta src/assets/<nombre>.glb y
guarda en artifacts/<nombre>.png una vista desde cuatro ángulos para revisarlo.
Con nombres de objetos detrás (o `todas`), fotografía esas piezas una a una en <nombre>-piezas.png.
Las caras del revés, que en el juego no se verían, salen en magenta y se avisan por consola."""
import math
import runpy
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))  # malla.py, común a todos los juegos
from recorte import recorta

args = sys.argv[sys.argv.index("--") + 1:]
script = Path(args[0]).resolve()
game = script.parent.parent
glb = game / "src/assets" / f"{script.stem}.glb"
preview = game / "artifacts" / f"{script.stem}{'-piezas' if len(args) > 1 else ''}.png"
glb.parent.mkdir(parents=True, exist_ok=True)
preview.parent.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
runpy.run_path(str(script), run_name="__main__")
bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_apply=True, export_image_format="WEBP" if bpy.data.images else "AUTO", export_image_quality=88)
recorta(glb)

# Medidas del modelo final, con los modificadores aplicados.
graph = bpy.context.evaluated_depsgraph_get()
triangles, corners = 0, []
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]


def inverted(mesh, matrix):
    """Porcentaje de caras en piezas cerradas cuyo volumen es negativo. Las láminas abiertas no cuentan."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)  # costuras de UV y puntas
    bmesh.ops.triangulate(bm, faces=bm.faces)
    seen, bad = set(), 0
    for start in bm.faces:
        if start in seen:
            continue
        seen.add(start)
        island, queue = [], [start]
        closed = True
        while queue:
            face = queue.pop()
            island.append(face)
            for edge in face.edges:
                closed = closed and len(edge.link_faces) == 2
                for other in edge.link_faces:
                    if other not in seen:
                        seen.add(other)
                        queue.append(other)
        origin = island[0].verts[0].co
        volume = sum((f.verts[0].co - origin).dot((f.verts[1].co - origin).cross(f.verts[2].co - origin)) for f in island)
        if closed and volume * matrix.determinant() < 0:
            bad += len(island)
    share = 100 * bad / max(1, len(bm.faces))
    bm.free()
    return share


for obj in meshes:
    evaluated = obj.evaluated_get(graph)
    triangles += sum(len(p.vertices) - 2 for p in evaluated.data.polygons)
    corners += [obj.matrix_world @ Vector(c) for c in evaluated.bound_box]
    if share := inverted(evaluated.data, obj.matrix_world):
        print(f"AVISO: {obj.name} tiene caras del revés ({share:.0f} %)")
if not corners:
    raise SystemExit("El script no ha creado ninguna malla")
low, high = (Vector(f(c[i] for c in corners) for i in range(3)) for f in (min, max))

# Desde aquí solo afecta a la vista previa: el GLB ya está exportado.
for obj in meshes:
    if not obj.data.materials:
        obj.data.materials.append(bpy.data.materials.new("preview"))
for material in bpy.data.materials:
    nodes, links = material.node_tree.nodes, material.node_tree.links
    output = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None)
    if not output or not output.inputs["Surface"].links:
        continue
    back, mix, paint = (nodes.new(f"ShaderNode{n}") for n in ("NewGeometry", "MixShader", "Emission"))
    paint.inputs["Color"].default_value = (1, 0, 1, 1)
    links.new(output.inputs["Surface"].links[0].from_socket, mix.inputs[1])
    links.new(paint.outputs[0], mix.inputs[2])
    links.new(back.outputs["Backfacing"], mix.inputs[0])
    links.new(mix.outputs[0], output.inputs["Surface"])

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

scene.render.filepath = str(preview)


def shoot(objects, angles):
    """Fotografía solo esos objetos, encuadrados, desde cada ángulo (acimut, elevación)."""
    for obj in meshes:
        obj.hide_render = obj not in objects
    points = [o.matrix_world @ Vector(c) for o in objects for c in o.evaluated_get(graph).bound_box]
    a, b = (Vector(f(p[i] for p in points) for i in range(3)) for f in (min, max))
    center, radius = (a + b) / 2, (b - a).length / 2
    camera.data.clip_end = max(1000, radius * 10)
    tiles = []
    for azimuth, elevation in angles:
        az, el = math.radians(azimuth), math.radians(elevation)
        direction = Vector((math.cos(az) * math.cos(el), -math.sin(az) * math.cos(el), math.sin(el)))
        camera.location = center + direction * radius * 3.4
        camera.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(str(preview))
        tiles.append(np.array(image.pixels[:]).reshape(scene.render.resolution_y, scene.render.resolution_x, 4))
        bpy.data.images.remove(image)
    return tiles


if len(args) > 1:
    names = [o.name for o in meshes] if args[1] == "todas" else args[1].split(",")
    if missing := set(names) - {o.name for o in meshes}:
        raise SystemExit(f"No existen: {', '.join(sorted(missing))}. Hay: {', '.join(o.name for o in meshes)}")
    scene.render.resolution_x, scene.render.resolution_y = 480, 360
    # Cada pieza, de frente en tres cuartos y por detrás; cuatro casillas por fila.
    tiles = [t for n in names for t in shoot([bpy.data.objects[n]], ((35, 18), (215, 25)))]
    tiles += [np.zeros_like(tiles[0])] * (-len(tiles) % 4)
    print("Orden, de izquierda a derecha y de arriba abajo:", ", ".join(names))
    pixels = np.vstack([np.hstack(tiles[i:i + 4]) for i in range(0, len(tiles), 4)][::-1])
else:
    tiles = shoot(meshes, ((35, 18), (90, 5), (215, 25), (0, 8)))  # +X es el frente
    pixels = np.vstack([np.hstack(tiles[2:]), np.hstack(tiles[:2])])
sheet = bpy.data.images.new("sheet", pixels.shape[1], pixels.shape[0])
sheet.pixels = pixels.ravel()
sheet.filepath_raw, sheet.file_format = str(preview), "PNG"
sheet.save()

size = high - low
print(f"\n{glb}\n{triangles} triángulos, {glb.stat().st_size / 1024:.0f} kB, "
      f"{size.x:.2f} x {size.y:.2f} x {size.z:.2f} m\nVista previa: {preview}")
