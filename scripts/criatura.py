"""Une una malla de Tripo a un esqueleto del juego. Se usa desde games/<juego>/models/<criatura>.py.

    from criatura import criatura
    criatura("lobo", huesos, largo=2.1, giro=90)

Lee models/tripo/<nombre>.glb (sin compresión Meshopt), la deja con el frente en +X, el suelo en 0 y la medida pedida,
y reparte los pesos con el calor de los huesos. huesos: {nombre: (padre, inicio, fin)}, en metros y ya sobre la malla."""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix


def trae(nombre, giro=0.0):
    """Importa models/tripo/<nombre>.glb como una sola malla, sin nada más del archivo."""
    antes = set(bpy.context.scene.objects)
    origen = Path(sys.argv[sys.argv.index("--") + 1]).resolve().parent / "tripo" / f"{nombre}.glb"
    bpy.ops.import_scene.gltf(filepath=str(origen))
    nuevos = [o for o in bpy.context.scene.objects if o not in antes]
    mallas = [o for o in nuevos if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in mallas:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obj = mallas[0]
    if len(mallas) > 1:
        bpy.ops.object.join()
    obj.parent = None
    obj.data.transform(Matrix.Rotation(math.radians(giro), 4, "Z") @ obj.matrix_world)
    obj.matrix_world = Matrix()
    for o in nuevos:
        if o not in mallas:
            bpy.data.objects.remove(o)
    obj.name = obj.data.name = nombre
    return obj


def esqueleto(nombre, huesos):
    arm = bpy.data.armatures.new(f"{nombre}_huesos")
    rig = bpy.data.objects.new(f"{nombre}_rig", arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for h, (padre, p, q) in huesos.items():
        e = arm.edit_bones.new(h)
        e.head, e.tail = p, q
        if padre:
            e.parent = arm.edit_bones[padre]
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def calor(obj, rig, huesos, rigidos=()):
    """Reparte los pesos con el calor de los huesos. Devuelve los de una copia soldada: puntos y matriz punto x hueso.
    El calor falla con costuras y piezas sueltas; a la malla buena se pasan por cercanía."""
    copia = obj.copy()
    copia.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(copia)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = copia
    copia.select_set(True)
    suelda = copia.modifiers.new("suelda", "WELD")
    suelda.merge_threshold = 0.001
    bpy.ops.object.modifier_apply(modifier="suelda")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    nombres = list(huesos)
    W = np.zeros((len(copia.data.vertices), len(nombres)))
    indice = {g.index: nombres.index(g.name) for g in copia.vertex_groups if g.name in huesos}
    for v in copia.data.vertices:
        for g in v.groups:
            if g.group in indice:
                W[v.index, indice[g.group]] = g.weight
    C = np.array([v.co for v in copia.data.vertices])
    vacios = W.sum(1) < 1e-4
    print(f"{obj.name}: {vacios.sum()} de {len(W)} puntos sin peso por calor")
    if vacios.any():  # los que no alcanza el calor, al hueso más cercano
        S = np.array([huesos[h][1] for h in nombres], float)
        E = np.array([huesos[h][2] for h in nombres], float)
        D = E - S
        Q = C[vacios][:, None] - S
        t = np.clip((Q * D).sum(-1) / (D * D).sum(-1), 0, 1)
        W[np.flatnonzero(vacios), np.linalg.norm(Q - D * t[..., None], axis=-1).argmin(1)] = 1
    for mascara, h in rigidos:
        cuales = mascara(C)
        W[cuales] = 0
        W[cuales, nombres.index(h)] = 1
    W = np.where(W < 0.02, 0, W)
    W /= W.sum(1, keepdims=True)
    bpy.data.objects.remove(copia)
    return C, W

def criatura(nombre, huesos, alto=None, largo=None, giro=0.0, lado=1024, rigidos=(), retoca=None):
    """rigidos: [(función P -> máscara, hueso)] para lo que no se dobla (cabeza, cuernos, cascos).
    retoca: función (P) -> P, por si hay que mover la malla antes de atarla."""
    obj = trae(nombre, giro)
    P = np.empty(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get("co", P)
    P = P.reshape(-1, 3)
    a, b = P.min(0), P.max(0)
    k = alto / (b[2] - a[2]) if alto else largo / (b[0] - a[0])
    P = (P - [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]) * k
    if retoca:
        P = retoca(P)
    obj.data.vertices.foreach_set("co", P.ravel())
    obj.data.update()
    for i in bpy.data.images:
        if max(i.size) > lado:
            i.scale(lado, lado)

    rig = esqueleto(nombre, huesos)
    C, W = calor(obj, rig, huesos, rigidos)
    nombres = list(huesos)
    from mathutils.kdtree import KDTree
    arbol = KDTree(len(C))
    for i, p in enumerate(C):
        arbol.insert(p, i)
    arbol.balance()
    grupos = [obj.vertex_groups.new(name=h) for h in nombres]
    for i, p in enumerate(P):
        fila = W[arbol.find(p)[1]]
        for j in np.argsort(-fila)[:4]:
            if fila[j]:
                grupos[j].add([i], float(fila[j]), "REPLACE")
    obj.parent = rig
    obj.modifiers.new("huesos", "ARMATURE").object = rig
    return obj, rig


def cuadrupedo(k, lomo, cuello, cabeza, morro, quijada, cola, patas):
    """Esqueleto de cuatro patas: el de lobo, jabalí y ciervo. Medidas en unidades de Tripo, que multiplica `k`.
    patas: hombro o cadera, codo o rodilla, y muñeca o corvejón: de ahí al suelo, el pie va rígido."""
    e = lambda *v: tuple(k * x for x in v)
    plano = lambda p: e(p[0], 0, p[1])
    h = {
        "hips": (None, plano(lomo[0]), plano(lomo[1])), "chest": ("hips", plano(lomo[1]), plano(lomo[2])),
        "neck": ("chest", plano(cuello), plano(cabeza)), "head": ("neck", plano(cabeza), e(*morro)), "jaw": ("head", e(*quijada[0]), e(*quijada[1])),
        "tail1": ("hips", plano(cola[0]), plano(cola[1])), "tail2": ("tail1", plano(cola[1]), plano(cola[2])),
    }
    for n, (a, b, c) in patas.items():
        h[f"up{n}"] = ("hips" if n[0] == "B" else "chest", e(*a), e(*b))
        h[f"lo{n}"] = (f"up{n}", e(*b), e(*c))
        h[f"ft{n}"] = (f"lo{n}", e(*c), e(c[0] + 0.06, c[1], 0.012))
    return h


def bipedo(k, tronco, brazo, pierna):
    """Esqueleto a dos patas, con los huesos de `humano`. Medidas en unidades de Tripo, que multiplica `k`.
    tronco: (x, z) de cadera, cintura, cuello y coronilla. brazo: hombro, codo y muñeca. pierna: cadera, rodilla y tobillo (lado izquierdo, +Y)."""
    e = lambda x, y, z, s=1: (k * x, k * y * s, k * z)
    c, w, n, t = [e(x, 0, z) for x, z in tronco]
    h = {"hips": (None, c, w), "chest": ("hips", w, n), "head": ("chest", n, t)}
    for lado, s in (("L", 1), ("R", -1)):
        a = [e(*p, s) for p in brazo]
        punta = tuple(q + (q - r) * 0.4 for q, r in zip(a[2], a[1]))
        h[f"armU{lado}"], h[f"armL{lado}"], h[f"hand{lado}"] = ("chest", a[0], a[1]), (f"armU{lado}", a[1], a[2]), (f"armL{lado}", a[2], punta)
        p = [e(*q, s) for q in pierna]
        h[f"legU{lado}"], h[f"legL{lado}"], h[f"foot{lado}"] = ("hips", p[0], p[1]), (f"legU{lado}", p[1], p[2]), (f"legL{lado}", p[2], (p[2][0] + 0.07 * k, p[2][1], 0.02 * k))
    return h
