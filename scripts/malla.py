"""Utilidades de modelado: superficies por rejilla con color por vértice y oclusión horneada.

Cada vértice lleva en el UV dos datos que lee el shader del juego:
  u = brillo (0 mate, 1 ojo mojado)   v = peso de la animación (0 fijo, 1 punta de aleta o tentáculo)
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau


def rgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def suave(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mezcla(a, b, t):
    return a + (b - a) * np.asarray(t, float)[..., None]


def curva(puntos, t):
    """Interpolación cúbica monótona (sin rebotes) por puntos (t, valor)."""
    x, y = np.array(puntos, float).T
    t = np.clip(np.asarray(t, float), x[0], x[-1])
    h, d = np.diff(x), np.diff(y) / np.diff(x)
    m = np.concatenate([[d[0]], np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / np.where(d[:-1] + d[1:] == 0, 1, d[:-1] + d[1:]), 0), [d[-1]]])
    i = np.clip(np.searchsorted(x, t, "right") - 1, 0, len(h) - 1)
    s = (t - x[i]) / h[i]
    return ((1 + 2 * s) * (1 - s) ** 2 * y[i] + s * (1 - s) ** 2 * h[i] * m[i]
            + s * s * (3 - 2 * s) * y[i + 1] + s * s * (s - 1) * h[i] * m[i + 1])


def ruido(P, escala=1.0, octavas=3, semilla=0.0):
    P = np.asarray(P, float)
    plano = P.reshape(-1, 3) * escala + semilla
    return np.array([noise.fractal(Vector(p), 1.0, 2.0, octavas) for p in plano]).reshape(P.shape[:-1])


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Malla:
    def __init__(self):
        self.v, self.c, self.uv, self.f, self.n = [], [], [], [], 0

    def rejilla(self, P, col, brillo=0.25, peso=0.0, cerrar=False):
        """Superficie de n x m puntos; `cerrar` une la última columna con la primera."""
        n, m = P.shape[:2]
        self.v.append(P.reshape(-1, 3))
        self.c.append(np.broadcast_to(col, (n, m, 3)).reshape(-1, 3))
        self.uv.append(np.stack([np.broadcast_to(brillo, (n, m)), np.broadcast_to(peso, (n, m))], -1).reshape(-1, 2))
        # Se orienta aquí por el signo del volumen: recalc_face_normals falla si hay puntas o cierres degenerados.
        Q = np.concatenate([P, P[:, :1]], 1) if cerrar else P
        d1, d2 = Q[1:, 1:] - Q[:-1, :-1], Q[1:, :-1] - Q[:-1, 1:]
        volumen = np.sum(np.cross(d1, d2) * (Q[:-1, :-1] + Q[1:, 1:] - 2 * P.reshape(-1, 3).mean(0)))
        for i in range(n - 1):
            for j in range(m if cerrar else m - 1):
                k = (j + 1) % m
                a = self.n + i * m
                cara = (a + j, a + k, a + m + k, a + m + j)
                self.f.append(cara if volumen > 0 else cara[::-1])
        self.n += n * m

    def tubo(self, puntos, radios, col, seg=8, brillo=0.2, peso=0.0, redondo=True):
        """Tubo por una línea de puntos. col: color, o (n, 3) por anillo. redondo: punta en cúpula."""
        P = np.asarray(puntos, float)
        n = len(P)
        R = np.broadcast_to(radios, n).astype(float)
        C = np.broadcast_to(col, (n, 3))
        W = np.broadcast_to(peso, n).astype(float)
        T = unit(np.gradient(P, axis=0))
        N = unit(np.cross(T[0], [0.13, 0.31, 0.94] if abs(T[0][2]) < 0.9 else [1, 0.1, 0]))
        filas, cols, pesos = [P[0][None].repeat(seg, 0)], [C[0]], [W[0]]
        ang = np.arange(seg) / seg * TAU
        for i in range(n):
            N = unit(N - T[i] * N.dot(T[i]))
            B = np.cross(T[i], N)
            filas.append(P[i] + R[i] * (np.cos(ang)[:, None] * N + np.sin(ang)[:, None] * B))
            cols.append(C[i])
            pesos.append(W[i])
        if redondo:
            filas.append(P[-1] + T[-1] * R[-1] * 0.7 + 0.7 * (filas[-1] - P[-1]))
            cols.append(C[-1])
            pesos.append(W[-1])
        filas.append((P[-1] + T[-1] * (R[-1] if redondo else 0))[None].repeat(seg, 0))
        cols.append(C[-1])
        pesos.append(W[-1])
        self.rejilla(np.array(filas), np.array(cols)[:, None], brillo, np.array(pesos)[:, None], cerrar=True)

    def esfera(self, centro, radios, col, n=16, m=24, brillo=0.25, peso=0.0, eje=(0, 0, 1), corte=math.pi, deforma=None):
        """Elipsoide. col: color o función de las direcciones. corte < pi deja solo un casquete alrededor de `eje`."""
        e = unit(np.array(eje, float))
        a = unit(np.cross(e, [0.2, 0.9, 0.3]))
        b = np.cross(e, a)
        th, ph = np.meshgrid(np.linspace(0, corte, n), np.arange(m) / m * TAU, indexing="ij")
        D = np.cos(th)[..., None] * e + np.sin(th)[..., None] * (np.cos(ph)[..., None] * a + np.sin(ph)[..., None] * b)
        P = D * np.broadcast_to(radios, 3)
        if deforma:
            P = P * deforma(D)[..., None]
        self.rejilla(P + np.array(centro, float), col(D) if callable(col) else col, brillo, peso, cerrar=True)

    def aleta(self, base, punta, col, grosor=0.02, nu=16, nv=6, radios=0, peso=0.0, brillo=0.3, comba=(0, 0, 0), onda=0.0):
        """Lámina con volumen entre dos curvas (listas de puntos). col: función (u, v). radios: nº de espinas marcadas."""
        u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing="ij")
        def linea(pts):
            pts = np.array(pts, float)
            t = np.linspace(0, 1, len(pts))
            return np.stack([curva(np.stack([t, pts[:, k]], 1), u[:, 0]) for k in range(3)], -1)
        B, T = linea(base), linea(punta)
        if radios:
            T = B + (T - B) * (1 + 0.022 * np.cos(u[:, :1] * TAU * radios))
        P = B[:, None] + (T - B)[:, None] * v[..., None] + np.array(comba, float) * (np.sin(v * math.pi * 0.5) ** 2)[..., None]
        N = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)))
        if onda:
            P = P + N * (np.sin(u * TAU * 3.5) * v * v * onda)[..., None]
        g = grosor * np.sqrt(np.clip(1 - v, 0, 1)) * (4 * u * (1 - u)) ** 0.3
        if radios:
            g = g * (1 + 0.35 * np.cos(u * TAU * radios))
        C = col(u, v) if callable(col) else col
        if radios and callable(col):
            C = C * (0.9 + 0.1 * np.cos(u * TAU * radios))[..., None]
        w = peso * v ** 1.3
        # Las dos caras forman un solo anillo cerrado, así la lámina es un sólido.
        ida, vuelta = P + N * g[..., None], (P - N * g[..., None])[:, ::-1]
        C = np.broadcast_to(C, P.shape)
        self.rejilla(np.concatenate([ida, vuelta], 1), np.concatenate([C, C[:, ::-1]], 1), brillo,
                     np.concatenate([w, w[:, ::-1]], 1), cerrar=True)

    def ojo(self, centro, r, mira, iris="#5b3a1e", parpado=None, n=22, sube=0.0):
        """Ojo grande y expresivo: esclerótica, iris con degradado, pupila, brillo y párpado."""
        mira = unit(np.array(mira, float))
        lado = 1 if centro[1] >= 0 else -1
        ci = rgb(iris)
        destello = unit(mira + np.array([0.22, 0.0, 0.42]))

        def pinta(D):
            a = np.arccos(np.clip(D @ mira, -1, 1))
            c = mezcla(np.broadcast_to(rgb("#fdfcf6"), D.shape), np.broadcast_to(ci * 0.35, D.shape), 1 - suave(0.70, 0.76, a))
            c = mezcla(c, ci * (0.8 + 0.9 * suave(0.3, -0.6, D[..., 2]))[..., None], 1 - suave(0.62, 0.69, a))
            c = mezcla(c, np.broadcast_to(rgb("#050508"), D.shape), 1 - suave(0.40, 0.45, a))
            return mezcla(c, np.ones(D.shape) * 1.6, 1 - suave(0.10, 0.20, np.arccos(np.clip(D @ destello, -1, 1))))

        self.esfera(centro, r, pinta, n=n * 2, m=n * 2, brillo=1.0, eje=mira)
        if parpado is not None:
            self.esfera(centro, r * 1.09, parpado, n=n // 2, m=n, brillo=0.3, eje=(-0.55, lado * (0.05 - sube), 0.83), corte=0.98)

    def objeto(self, nombre, lugar=(0, 0, 0), ao=0.6, alcance=0.5, lejos=0.18):
        """Crea el objeto: suelda y hornea la oclusión ambiental en el color.
        lejos: fracción de triángulos de la copia `<nombre>_lejos` que se dibuja a distancia (0 = sin copia)."""
        me = bpy.data.meshes.new(nombre)
        me.from_pydata([tuple(p) for p in np.concatenate(self.v)], [], self.f)
        col = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        rgba = np.concatenate([np.concatenate(self.c), np.ones((self.n, 1))], 1)
        col.data.foreach_set("color", rgba.astype(np.float32).ravel())
        uv = np.concatenate(self.uv)
        capa = me.uv_layers.new(name="datos")
        indices = np.zeros(len(me.loops), int)
        me.loops.foreach_get("vertex_index", indices)
        capa.data.foreach_set("uv", uv[indices].astype(np.float32).ravel())
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        bm.normal_update()
        if ao:
            arbol = BVHTree.FromBMesh(bm)
            capa_c = bm.verts.layers.float_color["Color"]
            k = np.arange(28) + 0.5
            z, a = 1 - k / 28, k * 2.399963
            r = np.sqrt(1 - z * z)
            dirs = np.stack([r * np.cos(a), r * np.sin(a), z], 1)
            for vert in bm.verts:
                q = vert.normal.to_track_quat("Z", "Y") if vert.normal.length else Vector((0, 0, 1)).to_track_quat("Z", "Y")
                origen = vert.co + vert.normal * alcance * 0.02
                golpes = 0.0
                for d in dirs:
                    dist = arbol.ray_cast(origen, q @ Vector(d), alcance)[3]
                    if dist is not None:
                        golpes += 1 - dist / alcance
                luz = 1 - ao * min(1, golpes / 28 * 1.6)
                c = vert[capa_c]
                # La oclusión oscurece menos el canal dominante: sombras cálidas y saturadas, no grises.
                m = max(c[0], c[1], c[2], 1e-4)
                vert[capa_c] = (*(c[i] * luz ** (1.5 - 0.6 * c[i] / m) for i in range(3)), 1)
        bm.to_mesh(me)
        bm.free()
        me.shade_smooth()
        me.materials.append(material())
        obj = bpy.data.objects.new(nombre, me)
        obj.location = lugar
        bpy.context.scene.collection.objects.link(obj)
        print(f"  {nombre}: {sum(len(p.vertices) - 2 for p in me.polygons)} triángulos")
        if lejos:
            copia = bpy.data.objects.new(f"{nombre}_lejos", me)
            copia.location = lugar
            copia.modifiers.new("lejos", "DECIMATE").ratio = lejos
            bpy.context.scene.collection.objects.link(copia)


def material():
    mat = bpy.data.materials.get("vida")
    if not mat:
        mat = bpy.data.materials.new("vida")
        nodos = mat.node_tree
        attr = nodos.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Color"
        nodos.links.new(attr.outputs["Color"], nodos.nodes["Principled BSDF"].inputs["Base Color"])
        nodos.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.4
    return mat


def cuerpo(m, arriba, abajo, ancho, pinta, largo=(0.5, -0.36), anillos=60, seg=28, brillo=0.45, forma=1.0):
    """Cuerpo por secciones, morro en +X. Los perfiles son puntos (t, valor), t=0 morro y t=1 cola.
    pinta(t, z, P): z va de -1 (vientre) a 1 (lomo). Devuelve sup(t, ang) para colocar piezas en la piel."""
    def raiz(pts):  # en la raíz de t el morro sale redondo
        return [(math.sqrt(t), v) for t, v in pts]

    def sup(t, ang):
        t, ang = np.broadcast_arrays(np.asarray(t, float), np.asarray(ang, float))
        s = np.sqrt(np.clip(t, 0, 1))
        up, lo, w = curva(raiz(arriba), s), curva(raiz(abajo), s), curva(raiz(ancho), s)
        cs, sn = np.cos(ang), np.sin(ang)
        y = w * np.sign(sn) * np.abs(sn) ** forma
        return np.stack([largo[0] + (largo[1] - largo[0]) * t, y, (up + lo) / 2 + (up - lo) / 2 * cs], -1)

    s = np.linspace(0, 1, anillos)
    t, ang = np.meshgrid(0.55 * s * s + 0.45 * s, np.arange(seg) / seg * TAU, indexing="ij")
    P = sup(t, ang)
    P = np.concatenate([P, P[-1:].mean(1, keepdims=True).repeat(seg, 1)])  # tapa trasera, dentro de la cola
    t, ang = np.concatenate([t, t[-1:]]), np.concatenate([ang, ang[-1:]])
    m.rejilla(P, pinta(t, np.cos(ang), P), brillo, 0.0, cerrar=True)
    return sup


def aligera(razones, resto=1.0):
    """Quita triángulos a lo ya creado, con su color horneado: {pieza: fracción que queda}. Llamar al final del script.
    Lo que se repite en pantalla (muros, estacas, suelos) no debería pasar de 4.000."""
    for o in bpy.context.scene.objects:
        k = razones.get(o.name, resto)
        if o.type != "MESH" or k >= 1:
            continue
        mod = o.modifiers.new("aligera", "DECIMATE")
        mod.ratio = k
        final = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        print(f"  {o.name}: quedan {sum(len(q.vertices) - 2 for q in final.polygons)}")
