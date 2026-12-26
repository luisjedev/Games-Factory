"""Lo que lleva fuego, de Tripo: antorcha, hoguera, horno y brasero, apagados. La llama, las brasas y la luz las pone `src/fuego.ts`.
Origen en el suelo y el frente (la boca del horno) hacia +X."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
import bpy
from atlas import atlas
from criatura import trae
from malla import aligera
from mathutils import Vector

# nombre: (ancho y alto por cada metro del modelo original, cuánto se mueve en x, triángulos que quedan)
PIEZAS = {"antorcha": (1.75, 1.72, 0, 0.6), "hoguera": (1.36, 1.5, 0.03, 0.7), "horno": (1.62, 2.05, 0, 0.6), "brasero": (1.18, 1.42, 0, 0.7)}


def isla_menor(malla):
    """Vértices de la pieza suelta más pequeña. Junta por posición: el glTF repite los de las costuras."""
    padre = {}

    def raiz(k):
        while padre.setdefault(k, k) != k:
            k = padre[k]
        return k

    clave = lambda i: tuple(malla.vertices[i].co)
    for e in malla.edges:
        padre[raiz(clave(e.vertices[0]))] = raiz(clave(e.vertices[1]))
    islas = {}
    for v in malla.vertices:
        islas.setdefault(raiz(tuple(v.co)), []).append(v)
    return min(islas.values(), key=len)


piezas = []
for n, (ancho, alto, x, _) in PIEZAS.items():
    o = trae(n)
    if n == "hoguera":  # el caldero, la única pieza suelta de la malla, sale diminuto
        olla = isla_menor(o.data)
        asa = Vector((sum(v.co.x for v in olla) / len(olla), sum(v.co.y for v in olla) / len(olla), max(v.co.z for v in olla)))
        for v in olla:
            v.co = asa + (v.co - asa) * 1.8
    for v in o.data.vertices:
        v.co = (v.co.x * ancho + x, v.co.y * ancho, v.co.z * alto)
    piezas.append(o)
aligera({n: k for n, (*_, k) in PIEZAS.items()})
for o in piezas:  # el atlas se hornea sobre la malla ya aligerada
    final = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = final
    final.name = o.name
atlas(piezas, "fuegos", 1024, densidad={"antorcha": 1.3})
