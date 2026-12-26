"""Armas y herramientas del jugador, de Tripo. La empuñadura está en el origen, el arma apunta a +X y el filo o la punta, a +Z."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
import bmesh
import bpy
import numpy as np
from atlas import atlas
from criatura import trae
from mathutils import Matrix

ABAJO, ARRIBA, REVES = ((0, 0, -1), (-1, 0, 0), (0, 1, 0)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, 1), (-1, 0, 0), (0, -1, 0))
# nombre: (ejes, largo en metros, por dónde se coge (fracción de la altura), grosor, qué caras sobran)
ARMAS = {
    "gladius": (ABAJO, 1.08, 0.805, 1.25, None),  # Tripo la da con la punta hacia abajo
    "espadon": (ABAJO, 2.0, 0.825, 1.15, None),
    "lanza": (ARRIBA, 2.1, 0.33, 1.4, None),
    "baston": (ARRIBA, 1.6, 0.44, 1.2, None),
    "hacha": (REVES, 0.98, 0.2, 1.1, None),
    "pico": (REVES, 1.0, 0.2, 1.0, None),
    "scutum": (((1, 0, 0), (0, 1, 0), (0, 0, 1)), 0.98, 0.5, 1.0, None),
    "arco": (((0, -1, 0), (1, 0, 0), (0, 0, 1)), 1.4, 0.5, 1.0, lambda x, y, z: (y > 0.095 and 0.06 < z < 0.94) or (y > -0.03 and abs(z - 0.483) < 0.03)),  # la cuerda la pinta el juego
}
# Zonas que Tripo hace demasiado gruesas: (desde, hasta, grosor), en fracción de la altura.
FINO = {"espadon": (0.655, 0.795, 0.78), "pico": (-1, 0.34, 0.72), "baston": (0.72, 2, 0.62)}
piezas = []
for n, (ejes, largo, puño, grosor, sobra) in ARMAS.items():
    o = trae(n)
    M = Matrix(ejes)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    z0, z1 = min(v.co.z for v in bm.verts), max(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z = (v.co.z - z0) / (z1 - z0)
    if sobra:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if sobra(*f.calc_center_median())], context="FACES")
    taco = [v.co.x for v in bm.verts if n == "scutum" and v.co.z > 0.97]  # le sale por arriba: se esconde tras el borde
    puñado = [v.co for v in bm.verts if abs(v.co.z - puño) < 0.05]
    eje = [(min(p[i] for p in puñado) + max(p[i] for p in puñado)) / 2 for i in (0, 1)]  # el mango puede no ir por el centro
    for v in bm.verts:
        if taco and abs(v.co.y) < 0.06 and min(taco) - 0.01 < v.co.x < max(taco) + 0.01:
            v.co.z = min(v.co.z, 0.9)
        p = v.co.copy()
        if n == "baston" and p.z > 0.72:
            p.z = 0.72 + (p.z - 0.72) * 0.6  # la piedra, redonda aunque más pequeña
        p.z -= puño
        if n == "arco":
            p.y += 0.105
        elif n == "scutum":
            p.x += 0.02
        else:
            k = FINO[n][2] if n in FINO and FINO[n][0] < v.co.z < FINO[n][1] else grosor
            p.x, p.y = (p.x - eje[0]) * k, (p.y - eje[1]) * k
        v.co = M @ p * largo
    bm.to_mesh(o.data)
    bm.free()
    o.name = o.data.name = n
    piezas.append(o)
    c = np.array([v.co for v in o.data.vertices])
    print(f"  {n}: {len(o.data.polygons)} triángulos, {c.min(0).round(2)} {c.max(0).round(2)}")
atlas(piezas, "arsenal", 1024, acero=True)
