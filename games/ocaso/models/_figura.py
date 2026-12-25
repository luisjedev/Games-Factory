"""Personajes con esqueleto. Cada pieza se modela tras declarar su hueso con `m.hueso(...)`.

En el UV: u = metal (0 mate, 1 metal pulido), v = cuánto se tiñe del color del jugador.
Frente en +X, izquierda en +Y, Z arriba. Los brazos se modelan en T.
"""
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

from malla import TAU, Malla, curva, mezcla, rgb, ruido, suave


class Figura(Malla):
    def __init__(self):
        super().__init__()
        self.pesos = []  # por vértice: {hueso: peso}
        self.regla = lambda P: [("hips", np.ones(len(P)))]

    def hueso(self, *regla):
        """hueso("head") rígido, o hueso("armU.L", "armL.L", eje, corte, ancho): pasa de uno a otro en ese punto del eje."""
        if callable(regla[0]):
            self.regla = regla[0]
        elif len(regla) == 1:
            self.regla = lambda P: [(regla[0], np.ones(len(P)))]
        else:
            a, b, eje, corte, ancho = regla

            def mitad(P):
                s = 1 if corte >= 0 else -1
                t = suave(abs(corte) - ancho, abs(corte) + ancho, P[:, eje] * s) if eje == 1 else suave(corte + ancho, corte - ancho, P[:, eje])
                return [(a, 1 - t), (b, t)]
            self.regla = mitad
        return self

    def rejilla(self, P, *a, **k):
        super().rejilla(P, *a, **k)
        self.pesos.append((self.n - P.shape[0] * P.shape[1], self.regla(P.reshape(-1, 3))))

    # --- Formas ---
    def torno(self, perfil, col, centro=(0, 0), seg=32, anillos=24, brillo=0.0, peso=0.0, pliegues=0, hondo=0.0, tapa=True):
        """Forma de torno vertical: puntos (z, rx, ry), de arriba abajo. `pliegues` ondula la tela hacia el bajo."""
        z, rx, ry = np.array(perfil, float).T
        t0 = np.linspace(0, 1, len(z))
        t, ang = np.meshgrid(np.linspace(0, 1, anillos), np.arange(seg) / seg * TAU, indexing="ij")
        f = lambda v: np.interp(t, t0, v) if len(z) < 3 else curva(np.stack([t0, v], 1), t)
        k = 1 + (hondo * t ** 1.5 * np.cos(ang * pliegues + 0.6 * np.sin(ang * 2)) if pliegues else 0)
        P = np.stack([centro[0] + f(rx) * np.cos(ang) * k, centro[1] + f(ry) * np.sin(ang) * k, f(z)], -1)
        C = col(t, ang, P) if callable(col) else np.broadcast_to(col, P.shape)
        if tapa:
            for i, lado in ((0, 0), (-1, 1)):
                medio = P[i].mean(0)[None].repeat(seg, 0)[None]
                P = np.concatenate([medio, P] if lado == 0 else [P, medio])
                C = np.concatenate([C[:1], C] if lado == 0 else [C, C[-1:]])
        self.rejilla(P, C, brillo, peso, cerrar=True)

    def bloque(self, centro, radios, col, forma=0.45, ejes=None, brillo=0.0, peso=0.0, n=14, m=24):
        """Caja de cantos redondos. forma: 1 = elipsoide, 0.2 = casi una caja. ejes: filas con los ejes locales."""
        th, ph = np.meshgrid(np.linspace(0, np.pi, n), np.arange(m) / m * TAU, indexing="ij")
        p = lambda v, e: np.sign(v) * np.abs(v) ** e
        L = np.stack([p(np.sin(th), forma) * p(np.cos(ph), forma), p(np.sin(th), forma) * p(np.sin(ph), forma), p(np.cos(th), forma)], -1)
        L = L * np.broadcast_to(radios, 3)
        E = np.eye(3) if ejes is None else np.array([np.array(e, float) / np.linalg.norm(e) for e in ejes])
        self.rejilla(L @ E + np.array(centro, float), col, brillo, peso, cerrar=True)

    def aro(self, centro, rx, ry, grosor, col, alto=None, brillo=0.0, peso=0.0, seg=36, incl=0.0):
        """Anillo horizontal: cinturones, ribetes y bufandas."""
        a, b = np.meshgrid(np.arange(seg + 1) / seg * TAU, np.arange(10) / 10 * TAU, indexing="ij")
        r = grosor * np.cos(b)
        P = np.stack([(rx + r) * np.cos(a), (ry + r) * np.sin(a), (alto or grosor) * np.sin(b) + incl * np.cos(a)], -1)
        self.rejilla(P + np.array(centro, float), col, brillo, peso, cerrar=True)

    def lamina(self, P, g, col, brillo=0.0, peso=0.0, reves=0.6):
        """Da grosor a una superficie abierta y la cierra por los cuatro lados. `reves` oscurece la cara interior."""
        N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1))
        N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
        C, W = np.broadcast_to(col, P.shape), np.broadcast_to(peso, P.shape[:2])
        borde = lambda A: np.concatenate([A[:1], A, A[-1:]])
        G = np.full(len(P) + 2, float(g))
        G[[0, -1]] = 0
        P, N, C, W = borde(P), borde(N), borde(C), borde(W)
        G = G[:, None, None]
        self.rejilla(np.concatenate([P + N * G, (P - N * G)[:, ::-1]], 1), np.concatenate([C, C[:, ::-1] * reves], 1),
                     brillo, np.concatenate([W, W[:, ::-1]], 1), cerrar=True)

    def mechon(self, p, d, largo, ancho, col, punta=None, cae=0.3, plano=0.45, seg=7):
        """Mechón de pelo: huso aplanado que nace en p hacia d y se curva hacia abajo."""
        p, d = np.array(p, float), np.array(d, float) / np.linalg.norm(d)
        t = np.linspace(0, 1, 6)
        eje = p + d * (t * largo)[:, None] + np.array([0, 0, -cae * largo]) * (t ** 2)[:, None]
        r = ancho * np.array([0.6, 1, 0.92, 0.65, 0.32, 0.03])
        c = mezcla(np.broadcast_to(col, (6, 3)), np.broadcast_to(col * 1.35 if punta is None else punta, (6, 3)), t ** 1.5)
        antes = len(self.v)
        self.tubo(eje, r, c, seg=seg, redondo=False)
        # Se aplasta contra la piel: la normal es lo que queda de `d` hacia fuera.
        lado = np.cross(d, [0, 0, 1.0]) if abs(d[2]) < 0.9 else np.array([0, 1.0, 0])
        n = np.cross(lado / np.linalg.norm(lado), d)
        centro = np.concatenate([eje[:1], eje, eje[-1:]]).repeat(seg, 0)
        q = self.v[antes] - centro
        self.v[antes] = centro + q - np.outer(q @ n, n) * (1 - plano)

    # --- Final ---
    def terminar(self, nombre, huesos, ao=0.75, alcance=0.3, detalle=1.0, rig=None):
        """Crea la malla con la oclusión horneada y la une al esqueleto. huesos: {nombre: (padre, inicio, fin)}.
        Devuelve el esqueleto, para unirle otra malla con `rig`: los ojos que brillan van aparte, en `<nombre>_ojos`."""
        self.objeto(nombre, ao=ao, alcance=alcance, lejos=0)
        obj = bpy.data.objects[nombre]
        P = np.concatenate(self.v)
        arbol = KDTree(len(P))
        for i, p in enumerate(P):
            arbol.insert(p, i)
        arbol.balance()
        listas = [None] * len(P)
        for inicio, reglas in self.pesos:
            for j in range(len(reglas[0][1])):
                listas[inicio + j] = [(h, float(w[j])) for h, w in reglas if w[j] > 0.001]
        if not rig:
            arm = bpy.data.armatures.new(f"{nombre}_huesos")
            rig = bpy.data.objects.new(f"{nombre}_rig", arm)
            bpy.context.scene.collection.objects.link(rig)
            bpy.context.view_layer.objects.active = rig
            bpy.ops.object.mode_set(mode="EDIT")
            for h, (padre, a, b) in huesos.items():
                e = arm.edit_bones.new(h)
                e.head, e.tail = a, b
                if padre:
                    e.parent = arm.edit_bones[padre]
            bpy.ops.object.mode_set(mode="OBJECT")
        grupos = {h: obj.vertex_groups.new(name=h) for h in huesos}
        for v in obj.data.vertices:
            for h, w in listas[arbol.find(v.co)[1]]:
                grupos[h].add([v.index], w, "REPLACE")
        obj.parent = rig
        if detalle < 1:
            obj.modifiers.new("menos", "DECIMATE").ratio = detalle
        obj.modifiers.new("huesos", "ARMATURE").object = rig
        return rig


def humano(ancho=0.25, hombro=1.17, cadera=0.70, brazo=(0.24, 0.23), pierna=(0.31, 0.30), pie_y=0.115, cabeza=1.27, capa=False):
    """Esqueleto común a todas las figuras a dos patas: el código las anima con las mismas poses."""
    h = {
        "hips": (None, (0, 0, cadera), (0, 0, cadera + 0.18)),
        "chest": ("hips", (0, 0, cadera + 0.18), (0, 0, cabeza)),
        "head": ("chest", (0, 0, cabeza), (0, 0, cabeza + 0.4)),
    }
    for lado, s in (("L", 1), ("R", -1)):
        y = [s * ancho, s * (ancho + brazo[0]), s * (ancho + sum(brazo))]
        h[f"armU{lado}"] = ("chest", (0, y[0], hombro), (0, y[1], hombro))
        h[f"armL{lado}"] = (f"armU{lado}", (0, y[1], hombro), (0, y[2], hombro))
        h[f"hand{lado}"] = (f"armL{lado}", (0, y[2], hombro), (0, y[2] + s * 0.1, hombro))
        z = [cadera, cadera - pierna[0], cadera - sum(pierna)]
        h[f"legU{lado}"] = ("hips", (0, s * pie_y, z[0]), (0, s * pie_y, z[1]))
        h[f"legL{lado}"] = (f"legU{lado}", (0, s * pie_y, z[1]), (0, s * pie_y, z[2]))
        h[f"foot{lado}"] = (f"legL{lado}", (0, s * pie_y, z[2]), (0.15, s * pie_y, z[2]))
    if capa:
        for i, (z0, z1) in enumerate(((1.18, 0.92), (0.92, 0.66), (0.66, 0.36))):
            h[f"cape{i + 1}"] = ("chest" if i == 0 else f"cape{i}", (-0.2, 0, z0), (-0.2, 0, z1))
    return h


def falda(cadera, bajo):
    """Pesos de faldas y túnicas: arriba siguen a la cadera y abajo a la pierna de su lado."""
    def regla(P):
        t = suave(cadera, bajo, P[:, 2]) * 0.75
        izq = suave(-0.1, 0.1, P[:, 1])
        return [("hips", 1 - t), ("legUL", t * izq), ("legUR", t * (1 - izq))]
    return regla
