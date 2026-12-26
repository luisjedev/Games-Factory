"""Reúne las texturas de varias mallas de Tripo en una sola: colores, metal y relieve, cada malla con sus islas recolocadas."""
import bpy
import numpy as np


def atlas(objetos, nombre, lado, densidad=None, acero=False, margen=4):
    """densidad: {malla: cuánta más textura que las demás}. En el canal rojo del mapa de metal deja una máscara:
    1, las telas rojas (toman el color del jugador); con `acero`, además, 0,5 en el metal gris (toma el del nivel del arma)."""
    esc = bpy.context.scene
    esc.render.engine = "CYCLES"
    esc.cycles.samples = 1
    esc.render.bake.margin = margen
    for o in objetos:
        viejo = o.data.uv_layers[0]
        viejo.name = "vieja"
        viejo.active_render = True
        nueva = o.data.uv_layers.new(name="nueva", do_init=True)
        o.data.uv_layers.active = nueva
    bpy.ops.object.select_all(action="DESELECT")
    for o in objetos:
        o.hide_render = False
        o.select_set(True)
    bpy.context.view_layer.objects.active = objetos[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    for o in objetos:
        k = (densidad or {}).get(o.name, 1)
        uv = np.empty(len(o.data.loops) * 2)
        o.data.uv_layers["nueva"].data.foreach_get("uv", uv)
        o.data.uv_layers["nueva"].data.foreach_set("uv", uv * k)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=margen * 0.5 / lado)
    bpy.ops.object.mode_set(mode="OBJECT")
    mats = {m for o in objetos for m in o.data.materials}
    salida = {}

    def hornea(clase, tipo, prepara):
        img = bpy.data.images.new(f"{nombre}_{clase}", lado, lado, alpha=False, is_data=clase != "color")
        for m in mats:
            nt = m.node_tree
            n = nt.nodes.get("destino") or nt.nodes.new("ShaderNodeTexImage")
            n.name, n.image = "destino", img
            nt.nodes.active = n
            prepara(m)
        bpy.ops.object.bake(type=tipo)
        salida[clase] = img
        print(f"  {clase}: horneado")

    def emite(que):
        def prepara(m):
            nt = m.node_tree
            tex = next(n for n in nt.nodes if n.type == "TEX_IMAGE" and n.name != "destino" and que in n.image.name)
            sal = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
            em = nt.nodes.get("emite") or nt.nodes.new("ShaderNodeEmission")
            em.name = "emite"
            nt.links.new(tex.outputs["Color"], em.inputs["Color"])
            nt.links.new(em.outputs[0], sal.inputs["Surface"])
        return prepara

    hornea("relieve", "NORMAL", lambda m: None)  # antes que los otros: necesita el material original
    hornea("color", "EMIT", emite("basecolor"))
    hornea("metal", "EMIT", emite("_rm"))

    px = lambda i: np.array(i.pixels[:], dtype=np.float32).reshape(lado, lado, 4)
    C, M = px(salida["color"])[..., :3], px(salida["metal"])
    mx, mn = C.max(-1), C.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    paso = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)
    # Rojo puro: el verde y el azul se parecen y quedan muy por debajo.
    M[..., 0] = paso(0.58, 0.7, sat) * paso(0.17, 0.11, abs(C[..., 1] - C[..., 2]) / np.maximum(mx, 1e-4)) * (C[..., 0] >= mx) * paso(0.06, 0.14, mx)
    M[..., 1] = np.maximum(M[..., 1], 0.78 * M[..., 0])  # tela, no charol
    if acero:
        M[..., 0] = np.maximum(M[..., 0], 0.5 * paso(0.32, 0.18, sat) * paso(0.12, 0.25, mx))
    salida["metal"].pixels = M.ravel()

    mat = bpy.data.materials.new(nombre)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tex = {}
    for k, img in salida.items():
        img.pack()
        tex[k] = nt.nodes.new("ShaderNodeTexImage")
        tex[k].image = img
    parte, rel = nt.nodes.new("ShaderNodeSeparateColor"), nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex["color"].outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex["metal"].outputs["Color"], parte.inputs["Color"])
    nt.links.new(parte.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(parte.outputs["Blue"], bsdf.inputs["Metallic"])
    nt.links.new(tex["relieve"].outputs["Color"], rel.inputs["Color"])
    nt.links.new(rel.outputs["Normal"], bsdf.inputs["Normal"])
    for o in objetos:
        o.data.uv_layers.remove(o.data.uv_layers["vieja"])
        o.data.uv_layers["nueva"].active_render = True
        o.data.materials.clear()
        o.data.materials.append(mat)
