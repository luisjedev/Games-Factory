"""El colono y todo lo que se puede poner, de Tripo. Siete cuerpos vestidos se llevan a un mismo esqueleto y se cortan en piezas.

Cada pieza SUSTITUYE a la del cuerpo base de su ranura, no va encima: así nada se atraviesa. El juego une las que tocan (`bodyOf`):
  siempre: cabeza, brazos (y orejas, salvo con casco de hierro)          sin casco: flequillo y pelo; con capucha, solo flequillo
  sin pieza en la ranura: base_pecho, base_guantes, base_pantalones, base_botas
  pierna_1..4: piel de la falda a la bota, de arriba abajo; las que tapa un pantalón o una greba no se ponen
  con pieza: <ranura>_<familia>
Los pesos de todas salen del cuerpo base, para que las capas se muevan igual. La textura es una sola; en el rojo del mapa
de metal va lo que toma el color del jugador."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))
import bmesh
import bpy
import numpy as np
from criatura import bipedo, calor, esqueleto, trae
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

A = 1.74  # de la altura de Tripo a metros
CABEZA, MANO = 1.16, 1.14  # algo mayores que en la malla, para que se lean desde la cámara
# Medidas en unidades de Tripo. brazo: y de hombro, codo y muñeca. z: tobillo, rodilla, cadera, borde de arriba del cinturón y cuello.
CUERPOS = {
    "heroe": dict(brazo=(0.13, 0.262, 0.385), z=(0.065, 0.27, 0.47, 0.627, 0.85), manga=0.165),
    "set_lino": dict(brazo=(0.13, 0.268, 0.392), z=(0.065, 0.27, 0.47, 0.640, 0.85), manga=0.172),
    "set_cuero": dict(brazo=(0.14, 0.28, 0.405), z=(0.065, 0.27, 0.47, 0.613, 0.845)),
    "set_hierro": dict(brazo=(0.14, 0.285, 0.405), z=(0.07, 0.275, 0.47, 0.622, 0.845)),
    "set_lino2": dict(brazo=(0.13, 0.265, 0.385), z=(0.065, 0.27, 0.47, 0.60, 0.845)),
    "set_cuero2": dict(brazo=(0.14, 0.285, 0.42), z=(0.065, 0.27, 0.47, 0.607, 0.845), manga=0.205),
    "set_hierro2": dict(brazo=(0.13, 0.268, 0.395), z=(0.065, 0.27, 0.47, 0.622, 0.845), manga=0.165),
}


def leer(obj):
    P = np.empty(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get("co", P)
    return P.reshape(-1, 3)


def medio(P, mascara):
    Q = P[mascara]
    return (Q.min(0) + Q.max(0)) / 2


def huesos(P, m):
    """Las articulaciones: el centro del corte de la malla a la altura de cada una."""
    ys, yc, ym = m["brazo"]
    zt, zr, zc, zb, zn = m["z"]
    brazo = [medio(P, (abs(P[:, 1] - y) < 0.012) & (P[:, 2] > 0.6)) for y in (yc, ym)]
    pierna = [medio(P, (abs(P[:, 2] - z) < 0.012) & (P[:, 1] > 0.01) & (P[:, 1] < 0.25)) for z in (zr, zt)]
    b = bipedo(1.0, [(-0.005, zc), (-0.005, zb), (-0.01, zn), (0, 1.0)],
               [(-0.012, ys, brazo[0][2]), tuple(brazo[0]), tuple(brazo[1])],
               [(0, 0.055, zc), tuple(pierna[0]), (pierna[1][0] - 0.01, pierna[1][1], zt)])
    # Las articulaciones de más que mueven los clips: columna, cuello, clavículas y puntera.
    c, k, n, t = b["hips"][1], b["hips"][2], (-0.01, 0, zn - 0.015), b["head"][2]
    pecho, nuca = (-0.008, 0, zb + 0.09), (-0.004, 0, zn + 0.025)
    h = {"hips": (None, c, k), "spine": ("hips", k, pecho), "chest": ("spine", pecho, n), "neck": ("chest", n, nuca), "head": ("neck", nuca, t)}
    for lado, s in (("L", 1), ("R", -1)):
        a, p = b[f"armU{lado}"], b[f"foot{lado}"]
        h[f"shoulder{lado}"] = ("chest", (-0.005, s * 0.03, a[1][2] + 0.01), a[1])
        h[f"armU{lado}"] = (f"shoulder{lado}", *a[1:])
        for x in ("armL", "hand", "legU", "legL"):
            h[x + lado] = b[x + lado]
        bola = (p[1][0] + 0.06, p[1][1], 0.018)
        h[f"foot{lado}"], h[f"toe{lado}"] = (f"legL{lado}", p[1], bola), (f"foot{lado}", bola, (bola[0] + 0.045, bola[1], 0.014))
    return h


def cuerpo(nombre):
    """Importa, suelda y separa por color. Devuelve la malla de bmesh con capas: caras de piel, pelo y rojo."""
    obj = trae(nombre)
    P = leer(obj)
    a, b = P.min(0), P.max(0)
    P = (P - [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]) / (b[2] - a[2])
    obj.data.vertices.foreach_set("co", P.ravel())
    return obj


def color(obj):
    """Color medio (sRGB) de cada cara, de su textura."""
    mat = obj.data.materials[0]
    img = next(n.image for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and "basecolor" in n.image.name)
    w, h = img.size
    px = np.array(img.pixels[:]).reshape(h, w, 4)[..., :3]
    uv = np.empty(len(obj.data.loops) * 2)
    obj.data.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    C = np.empty((len(obj.data.polygons), 3))
    for p in obj.data.polygons:
        t = uv[list(p.loop_indices)]
        c = t.mean(0)
        s = np.concatenate([[c], (t + c) / 2])
        C[p.index] = px[(s[:, 1] * h).astype(int) % h, (s[:, 0] * w).astype(int) % w].mean(0)
    return C


def tono(C):
    mx, mn = C.max(1), C.min(1)
    d = np.maximum(mx - mn, 1e-6)
    r, g, b = C.T
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, (mx - mn) / np.maximum(mx, 1e-6), mx


def corta(obj, planos):
    """Parte las caras por cada plano (punto, normal), para que el borde de las piezas salga limpio."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    for p, n in planos:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p, plane_no=n, dist=1e-5)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()


def lleva(P, W, de, a, ancho=1.0):
    """Mueve los puntos de un esqueleto a otro: cada hueso gira, se alarga y engorda, y los pesos funden."""
    out = np.zeros_like(P)
    for i, h in enumerate(de):
        s0, s1, t0, t1 = (np.array(x, float) for x in (de[h][1], de[h][2], a[h][1], a[h][2]))
        u, v = Vector(s1 - s0), Vector(t1 - t0)
        R = np.array(u.rotation_difference(v).to_matrix())
        e = (s1 - s0) / u.length
        Q = P - s0
        largo = np.outer(Q @ e, e)
        out += W[:, i:i + 1] * (t0 + (largo * (v.length / u.length) + (Q - largo) * A * ancho) @ R.T)
    return out


mallas, H, COL, PES, ORI = {}, {}, {}, {}, {}
for n, m in CUERPOS.items():
    obj = cuerpo(n)
    H[n] = huesos(leer(obj), m)
    z, codo, mun = m["z"], H[n]["armLL"][1], H[n]["armLL"][2]
    planos = [((0, 0, z[3] - 0.012), (0, 0, 1)), ((0, 0, z[3]), (0, 0, 1))]
    for s in (1, -1):
        planos += [((0, s * y, 0), (0, 1, 0)) for y in (0.05, 0.3, codo[1] + 0.35 * (mun[1] - codo[1]))]
    planos += [((0, 0, k), (0, 0, 1)) for k in (0.20, 0.225, 0.245, 0.26, 0.32, 0.335, 0.37, 0.70, 0.775, 0.862)]
    corta(obj, planos)
    rig = esqueleto(n, H[n])
    C, W = calor(obj, rig, H[n], rigidos=[(lambda P: P[:, 2] > 0.90, "head"), (lambda P: (P[:, 2] > 0.6) & (P[:, 1] > m["brazo"][2] + 0.02), "handL"), (lambda P: (P[:, 2] > 0.6) & (P[:, 1] < -m["brazo"][2] - 0.02), "handR")])
    bpy.data.objects.remove(rig)
    from mathutils.kdtree import KDTree
    arbol = KDTree(len(C))
    for i, p in enumerate(C):
        arbol.insert(p, i)
    arbol.balance()
    P = leer(obj)
    mallas[n], COL[n], ORI[n] = obj, color(obj), P
    PES[n] = W[[arbol.find(p)[1] for p in P]]

META = {h: (p, tuple(A * np.array(a)), tuple(A * np.array(b))) for h, (p, a, b) in H["heroe"].items()}
NOMBRES = list(META)
FIN = {n: lleva(ORI[n], PES[n], H[n], META) for n in CUERPOS}
ZB = META["spine"][1][2]
NUCA = (-0.01 * A, 0, CUERPOS["heroe"]["z"][4] * A)  # desde donde crecen cabeza y cascos

base = mallas["heroe"]
base.data.vertices.foreach_set("co", FIN["heroe"].ravel())
caras = [tuple(p.vertices) for p in base.data.polygons]
bvh = BVHTree.FromPolygons([Vector(p) for p in FIN["heroe"]], caras)


def pesos(P):
    """Los del cuerpo base en su punto más cercano."""
    W = np.zeros((len(P), len(NOMBRES)))
    B = FIN["heroe"]
    for i, p in enumerate(P):
        q, _, f, _ = bvh.find_nearest(Vector(p))
        a, b, c = (Vector(B[j]) for j in caras[f])
        k = barycentric_transform(q, a, b, c, Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
        W[i] = sum(max(0, k[j]) * PES["heroe"][caras[f][j]] for j in range(3))
    W = np.where(W < 0.02, 0, W)
    orden = np.argsort(-W, 1)[:, 4:]
    np.put_along_axis(W, orden, 0, 1)
    return W / W.sum(1, keepdims=True)


def remata(P, W):
    """Cabeza y manos, a su tamaño final."""
    for h, k in (("head", CABEZA), ("handL", MANO), ("handR", MANO)):
        c = np.array(NUCA if h == "head" else META[h][1])
        P = P + W[:, NOMBRES.index(h)][:, None] * (P - c) * (k - 1)
    return P


rig = esqueleto("heroe", META)
piezas = []


def viste(obj, P, W):
    obj.data.vertices.foreach_set("co", remata(P, W).ravel())
    obj.vertex_groups.clear()
    for j, h in enumerate(NOMBRES):
        g = obj.vertex_groups.new(name=h)
        for i in np.flatnonzero(W[:, j]):
            g.add([int(i)], float(W[i, j]), "REPLACE")
    if obj.data.has_custom_normals:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.parent = rig
    obj.modifiers.new("huesos", "ARMATURE").object = rig
    piezas.append(obj)


def pieza(nombre, n, cuales, ajusta=None, W=None, faldon=None, minimo=12):
    """Saca de un cuerpo las caras `cuales`. ajusta: (P) -> P ya en el esqueleto común. W: pesos fijos {hueso: peso}.
    faldon: (borde -> máscara, función P -> P): prolonga ese borde por dentro de la pieza vecina."""
    o = mallas[n].copy()
    o.data = mallas[n].data.copy()
    o.name = o.data.name = nombre
    bpy.context.scene.collection.objects.link(o)
    P = FIN[n].copy()
    if ajusta:
        P = ajusta(P)
    o.data.vertices.foreach_set("co", P.ravel())
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not cuales[f.index]], context="FACES")
    # Fuera las motas sueltas que deja el corte por color.
    vistas, fuera = set(), []
    for f in bm.faces:
        if f in vistas:
            continue
        isla, cola = [], [f]
        vistas.add(f)
        while cola:
            c = cola.pop()
            isla.append(c)
            for e in c.edges:
                for g in e.link_faces:
                    if g not in vistas:
                        vistas.add(g)
                        cola.append(g)
        if len(isla) < minimo:
            fuera += isla
    bmesh.ops.delete(bm, geom=fuera, context="FACES")
    if faldon:
        for donde, mueve in faldon if isinstance(faldon, list) else [faldon]:
            borde = [e for e in bm.edges if e.is_boundary and all(donde(v.co) for v in e.verts)]
            uv = bm.loops.layers.uv.active
            nuevo = {v: bm.verts.new(mueve(v.co.copy())) for v in {v for e in borde for v in e.verts}}
            for e in borde:
                a, b = e.verts
                l = e.link_loops[0]
                if l.vert == a:
                    a, b = b, a
                for tres in ((a, b, nuevo[b]), (a, nuevo[b], nuevo[a])):
                    f = bm.faces.new(tres)
                    f.smooth = True
                    for x, t in zip(f.loops, LISA):
                        x[uv].uv = t
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    P = leer(o)
    if W:
        M = np.zeros((len(P), len(NOMBRES)))
        for h, k in W.items():
            M[:, NOMBRES.index(h)] = k(P) if callable(k) else k
    else:
        M = pesos(P)
    viste(o, P, M)
    print(f"  {nombre}: {len(o.data.polygons)} triángulos")
    return o


def datos(n):
    """Centro de cada cara en el cuerpo original, y qué es según su color."""
    F = np.array([p.vertices for p in mallas[n].data.polygons])
    c = ORI[n][F].mean(1)
    h, s, v = tono(COL[n])
    piel = (h > 6) & (h < 34) & (s > 0.33) & (s < 0.74) & (v > 0.5)
    # Solo puede haber piel en el cuello, más allá de las mangas y bajo la falda: lo demás es un brillo de la tela.
    aY = abs(c[:, 1])
    piel &= ((c[:, 2] > 0.8) & (aY < 0.055)) | ((c[:, 2] > 0.7) & (aY > CUERPOS[n].get("manga", 0.145))) | (c[:, 2] < 0.40)
    return c, piel, h, s, v


def manga(k, y0, y1):
    """Engorda o afina el brazo `k` hasta y0; de ahí a y1 vuelve a su grosor. Así la piel cabe en la manga de cualquier pecho."""
    def ajusta(P):
        Q = P.copy()
        for l, s in (("L", 1), ("R", -1)):
            a, b = (np.array(x) for x in META[f"armU{l}"][1:])
            y = P[:, 1] * s
            t = np.clip((y / A - y0) / (y1 - y0), 0, 1)
            e = (k + (1 - k) * t) * (y > 0.13 * A) + (y <= 0.13 * A)
            e = np.where(k > 1, 1 + (e - 1) * np.clip((y / A - 0.13) / 0.03, 0, 1), e)
            eje = a + (b - a) * ((P[:, 1:2] - a[1]) / (b[1] - a[1]))
            cuales = y > 0.13 * A
            Q[cuales] = (eje + (P - eje) * e[:, None] * [1, 0, 1] + (P - eje) * [0, 1, 0])[cuales]
        return Q
    return ajusta


# --- Cuerpo base ---
c, piel, h, s, v = datos("heroe")
X, Y, Z = c.T
aY = abs(Y)
codo, mun = CUERPOS["heroe"]["brazo"][1:]
corte = codo + 0.35 * (mun - codo)
zb = CUERPOS["heroe"]["z"][3]
testa = (Z > 0.82) & (aY < 0.08) & (piel | (Z > 0.862) | ((aY < 0.05) & (s < 0.72) & (Z > 0.83)))
pelo = testa & (((v < 0.32) & (Z > 0.862) & ~((X > 0.022) & (Z < 0.935) & (aY < 0.045))) | (Z > 0.945))
oreja = testa & ~pelo & (aY > 0.043) & (Z > 0.875)
# Una cara de piel lisa en la textura, para lo que se prolonga por dentro de la ropa.
brazo = np.flatnonzero(piel & (Z > 0.7) & (aY > 0.2) & (aY < 0.35))
lisa = brazo[np.argmin(np.abs(COL["heroe"][brazo] - np.median(COL["heroe"][brazo], 0)).sum(1))]
LISA = [mallas["heroe"].data.uv_layers[0].data[i].uv.copy() for i in mallas["heroe"].data.polygons[lisa].loop_indices]
cuello = lambda p: p.z < A * 0.875
pieza("orejas", "heroe", oreja, minimo=1)
pieza("cabeza", "heroe", testa & ~pelo & ~oreja, faldon=(cuello, lambda p: Vector((p.x * 1.1, p.y * 1.1, p.z - 0.06))))
pieza("flequillo", "heroe", pelo & (X > 0.015))
pieza("pelo", "heroe", pelo & (X <= 0.015))
hombro = lambda p: A * 0.10 < abs(p.y) < A * 0.21
pieza("brazos", "heroe", piel & (Z > 0.7) & (aY > 0.13) & (aY < corte), manga(0.86, 0.19, 0.26), faldon=(hombro, lambda p: Vector((-0.02 + (p.x + 0.02) * 0.75, p.y - (0.07 if p.y > 0 else -0.07), 0.795 * A + (p.z - 0.795 * A) * 0.75))))
pieza("base_guantes", "heroe", (Z > 0.7) & (aY > corte))
pieza("base_pecho", "heroe", (Z > zb - 0.012) & ~testa & ~piel & (aY < 0.25))
pieza("base_pantalones", "heroe", (Z < zb) & (Z > 0.3) & ~piel)
muslo = piel & (Z > 0.20) & (Z < 0.5) & (aY < 0.2)
arriba = lambda p: p.z > A * 0.36
pieza("pierna_1", "heroe", muslo & (Z > 0.37), faldon=(arriba, lambda p: Vector((p.x * 0.85, p.y + (0.065 * A * (1 if p.y > 0 else -1) - p.y) * 0.2, p.z + 0.08))), minimo=1)
pieza("pierna_2", "heroe", muslo & (Z > 0.32) & (Z < 0.37), minimo=1)
pieza("pierna_3", "heroe", muslo & (Z > 0.26) & (Z < 0.32), minimo=1)
pieza("pierna_4", "heroe", muslo & (Z < 0.26), minimo=1)
pieza("base_botas", "heroe", Z < 0.20)


def talle(P, mascara):
    Q = P[mascara]
    return (Q.max(0) + Q.min(0))[:2] / 2, (Q.max(0) - Q.min(0))[:2] / 2


B = FIN["heroe"]
TORSO = talle(B, (abs(B[:, 2] - ZB - 0.02) < 0.02))
CINTO = talle(B, (B[:, 2] < ZB) & (B[:, 2] > ZB - 0.09))


def ciñe(n, arriba):
    """Iguala el talle al del cuerpo base: el pecho de un juego cabe en el cinturón de cualquier otro."""
    P = FIN[n]
    c0, r0 = talle(P, abs(P[:, 2] - ZB - 0.02) < 0.02) if arriba else talle(P, (P[:, 2] < ZB) & (P[:, 2] > ZB - 0.07))
    c1, r1 = TORSO if arriba else CINTO
    r1 = r1 * (0.97 if arriba else 1.02)

    def ajusta(P):
        d = P[:, 2] - ZB
        k = np.exp(-(np.maximum(0, d if arriba else -d) / 0.11) ** 2)[:, None] * (abs(P[:, 1]) < 0.4)[:, None]
        Q = P.copy()
        Q[:, :2] = P[:, :2] * (1 - k) + ((P[:, :2] - c0) * r1 / r0 + c1) * k
        return Q
    return ajusta


# --- Armaduras ---
for f, n in (("lino", "set_lino"), ("cuero", "set_cuero2"), ("hierro", "set_hierro2")):
    c, piel, h, s, v = datos(n)
    zb = CUERPOS[n]["z"][3]
    pieza(f"pecho_{f}", n, (c[:, 2] > zb - 0.012) & (c[:, 2] < 0.862) & ~piel & (abs(c[:, 1]) < 0.25), lambda P, a=ciñe(n, True), b=manga(1.07, 0.3, 0.31): b(a(P)))
for f, bota, pantalon in (("lino", 0.225, 0.29), ("cuero", 0.245, 0.245), ("hierro", 0.335, 0.335)):
    n = f"set_{f}"
    c, piel, h, s, v = datos(n)
    codo, mun = CUERPOS[n]["brazo"][1:]
    zb = CUERPOS[n]["z"][3]
    pieza(f"pantalones_{f}", n, (c[:, 2] < zb) & (c[:, 2] > pantalon) & ~piel, ciñe(n, False))
    guante = (c[:, 2] > 0.6) & (abs(c[:, 1]) > codo + 0.12 * (mun - codo))
    pieza(f"guantes_{f}", n, guante & ((abs(c[:, 1]) > mun) | ~piel))
    pieza(f"botas_{f}", n, (c[:, 2] < bota) & ~piel)
# Hombreras: las que traen puestas los cuerpos de Tripo, algo separadas del hombro.
RIGIDA = {f"{h}{l}": lambda P, k=k, s=s: k * (P[:, 1] * s > 0) for h, k in (("shoulder", 0.5), ("armU", 0.2)) for l, s in (("L", 1), ("R", -1))} | {"chest": 0.3}


def separa(k, sube=0.0):
    c = np.array([-0.012 * A, 0.115 * A, 0.765 * A])

    def ajusta(P):
        s = np.where(P[:, 1:2] > 0, 1.0, -1.0) * [0, 1, 0] + [1, 0, 1]
        return P + (P - c * s) * (k - 1) + [0, 0, sube]
    return ajusta


for f in ("cuero", "hierro"):
    c, piel, h, s, v = datos(f"set_{f}")
    rojo = ((h < 12) | (h > 345)) & (s > 0.62)
    pieza(f"hombreras_{f}", f"set_{f}", (c[:, 2] > 0.775) & (abs(c[:, 1]) > 0.05) & (abs(c[:, 1]) < 0.24) & ~piel & ~rojo, separa(1.07, 0.006), RIGIDA, minimo=140)
c, piel, h, s, v = datos("set_lino2")
rojo = ((h < 12) | (h > 345)) & (s > 0.6)
pieza("hombreras_lino", "set_lino2", (c[:, 2] > 0.70) & (c[:, 2] < 0.93) & (abs(c[:, 1]) < 0.25) & ~piel & ~rojo & (v > 0.45), separa(1.03))

# --- Cascos: (giro, centro en la cabeza, escala, si deja ver el pelo) ---
for f, giro, centro, k in (("hierro", 90, (0.0, 0, 1.445), (0.41, 0.46, 0.41)), ("cuero", 0, (0.0, 0, 1.47), 0.31), ("lino", 0, (-0.02, 0, 1.40), 0.47)):
    o = trae(f"casco_{f}", giro)
    corta(o, [])
    o.name = o.data.name = f"casco_{f}"
    P = leer(o)
    a, b = P.min(0), P.max(0)
    P = (P - [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]) * k + centro
    W = np.zeros((len(P), len(NOMBRES)))
    W[:, NOMBRES.index("head")] = 1
    cab = np.array(NUCA)
    viste(o, (P - cab) / CABEZA + cab, W)  # el centro y la escala ya son los finales

for o in mallas.values():
    bpy.data.objects.remove(o)

from atlas import atlas

atlas(piezas, "heroe", 2048, densidad={"cabeza": 1.6, "pelo": 1.2})
