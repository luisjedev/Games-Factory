"""Vegetación. Las hojas son rombos con la normal de la copa entera, para que la luz la lea como un volumen.
En el UV, v es cuánto mueve el viento cada vértice."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bpy
import numpy as np
from malla import TAU, material, mezcla, rgb, ruido, suave, unit

TRONCO, TRONCO2 = rgb("#7d7466"), rgb("#4a443c")


class Planta:
    def __init__(self):
        self.v, self.n, self.c, self.w, self.f, self.k = [], [], [], [], [], 0

    def suma(self, P, N, C, W, F):
        k = len(P)
        self.v.append(P); self.n.append(unit(np.broadcast_to(N, P.shape))); self.c.append(np.broadcast_to(C, P.shape)); self.w.append(np.broadcast_to(W, k))
        self.f += [tuple(self.k + i for i in f) for f in F]
        self.k += k

    def hojas(self, P, N, largo, ancho, C, W, rng, caida=0.35):
        """Una hoja por fila de P, que sale en la dirección N con algo de azar."""
        k = len(P)
        d = unit(N + rng.normal(0, 0.45, (k, 3)) + [0, 0, -caida])
        lado = unit(np.cross(d, rng.normal(0, 1, (k, 3))))
        l, a = largo * rng.uniform(0.7, 1.25, (k, 1)), ancho * rng.uniform(0.8, 1.2, (k, 1))
        V = np.stack([P, P + d * l * 0.45 + lado * a, P + d * l, P + d * l * 0.45 - lado * a], 1).reshape(-1, 3)
        tono = np.stack([C * 0.7, C, C * 1.22, C], 1).reshape(-1, 3)
        self.suma(V, unit(N).repeat(4, 0), tono, np.asarray(W).repeat(4) if np.ndim(W) else W, [(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3) for i in range(k)])

    def bola(self, c, r, C, W=0.3, n=9, m=14):
        th, ph = np.meshgrid(np.linspace(0, np.pi, n), np.arange(m) / m * TAU, indexing="ij")
        D = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th)], -1).reshape(-1, 3)
        F = [(i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(n - 1) for j in range(m)]
        self.suma(D * r + np.array(c), D, C, W, F)

    def tronco(self, eje, radios, seg=10):
        eje = np.array(eje, float)
        T = unit(np.gradient(eje, axis=0))
        a = np.arange(seg) / seg * TAU
        A = unit(np.cross(T, [0.1, 1, 0.05]))
        B = np.cross(T, A)
        D = np.cos(a)[None, :, None] * A[:, None] + np.sin(a)[None, :, None] * B[:, None]
        k = 1 + 0.12 * np.cos(a * 3 + 1)[None, :]
        P = eje[:, None] + D * (np.array(radios)[:, None] * k)[..., None]
        C = mezcla(np.broadcast_to(TRONCO2, P.shape), np.broadcast_to(TRONCO, P.shape), suave(-0.3, 0.3, ruido(P * [3, 3, 0.8], 3, 2)))
        n = len(eje)
        F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
        self.suma(P.reshape(-1, 3), D.reshape(-1, 3), C.reshape(-1, 3), 0.0, F)

    def objeto(self, nombre):
        me = bpy.data.meshes.new(nombre)
        me.from_pydata([tuple(p) for p in np.concatenate(self.v)], [], self.f)
        col = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        col.data.foreach_set("color", np.concatenate([np.concatenate(self.c), np.ones((self.k, 1))], 1).astype(np.float32).ravel())
        capa = me.uv_layers.new(name="datos")
        idx = np.zeros(len(me.loops), int)
        me.loops.foreach_get("vertex_index", idx)
        w = np.concatenate(self.w)
        capa.data.foreach_set("uv", np.stack([np.zeros(self.k), w], 1)[idx].astype(np.float32).ravel())
        me.shade_smooth()
        me.normals_split_custom_set_from_vertices([tuple(n) for n in np.concatenate(self.n)])
        me.materials.append(material())
        bpy.context.scene.collection.objects.link(bpy.data.objects.new(nombre, me))
        print(f"  {nombre}: {sum(len(f) - 2 for f in self.f)} triángulos")


def esfera_azar(rng, k):
    z = rng.uniform(-1, 1, k)
    a = rng.uniform(0, TAU, k)
    r = np.sqrt(1 - z * z)
    return np.stack([r * np.cos(a), r * np.sin(a), z], 1)


def copa(p, rng, centros, cuantas, largo, ancho, oscuro, claro, medio, alto):
    """Copa de varias bolas: núcleo oscuro y hojas por fuera, más claras arriba y al sol."""
    for c, r in centros:
        c, r = np.array(c, float), np.broadcast_to(np.array(r, float), 3)
        p.bola(c, r * 0.84, oscuro * 0.55)
        D = esfera_azar(rng, int(cuantas * r.mean() ** 2))
        P = c + D * r * rng.uniform(0.8, 1.0, (len(D), 1))
        N = unit(D * 0.75 + unit(P - medio) * 0.6 + [0, 0, 0.25])
        t = np.clip(0.5 + 0.5 * D[:, 2] + rng.normal(0, 0.16, len(D)), 0, 1) * suave(-0.5, 0.7, (P[:, 2] - medio[2]) / alto)
        p.hojas(P, N, largo, ancho, mezcla(np.broadcast_to(oscuro, P.shape), np.broadcast_to(claro, P.shape), t), 0.35 + 0.3 * t, rng)


for i in range(2):  # ciprés
    rng = np.random.default_rng(i)
    p = Planta()
    p.tronco([(0, 0, -0.1), (0.02, 0, 0.5), (0, 0, 1.0)], [0.26, 0.17, 0.14])
    alto = 5.6 + i * 0.9
    k = 2300
    t = rng.random(k) ** 0.9
    a = rng.uniform(0, TAU, k)
    perfil = lambda t: 0.92 * np.sin(np.pi * np.clip(t * 0.93 + 0.055, 0, 1) ** 0.72) ** 0.8
    R = perfil(t) * (0.9 + 0.13 * np.sin(a * 3 + t * 9 + i)) * rng.uniform(0.86, 1.02, k)
    P = np.stack([R * np.cos(a), R * np.sin(a), 0.5 + t * alto], 1)
    N = unit(np.stack([np.cos(a), np.sin(a), 0.15 + 0.7 * t], 1))
    tt = np.linspace(0, 1, 16)
    m = 12
    aa = np.arange(m) / m * TAU
    I = np.stack([(perfil(tt) * 0.8)[:, None] * np.cos(aa), (perfil(tt) * 0.8)[:, None] * np.sin(aa), np.broadcast_to((0.5 + tt * alto)[:, None], (16, m))], -1)
    p.suma(I.reshape(-1, 3), np.stack([np.cos(aa), np.sin(aa), 0.3 + 0 * aa], 1)[None].repeat(16, 0).reshape(-1, 3), rgb("#13251a"), 0.1, [(u * m + v, u * m + (v + 1) % m, (u + 1) * m + (v + 1) % m, (u + 1) * m + v) for u in range(15) for v in range(m)])
    c = mezcla(np.broadcast_to(rgb("#1d3a26"), (k, 3)), np.broadcast_to(rgb("#5c7d43"), (k, 3)), np.clip(0.2 + 0.45 * t + rng.normal(0, 0.2, k) + 0.25 * np.sin(a * 3 + t * 9 + i), 0, 1))
    d = N * [0.35, 0.35, 1] + [0, 0, 1.1]
    p.hojas(P, d, 0.36, 0.07, c, 0.15 + 0.5 * t, rng, caida=0)
    p.n[-1] = N.repeat(4, 0)
    p.objeto(f"cipres{i + 1}")

for i in range(2):  # olivo
    rng = np.random.default_rng(10 + i)
    p = Planta()
    g = 1 if i else -1
    p.tronco([(0, 0, -0.1), (0.05, 0.1 * g, 0.4), (-0.08, 0.02, 0.9), (0.05, -0.12 * g, 1.4), (0.0, 0.0, 2.0)], [0.46, 0.3, 0.27, 0.22, 0.14])
    p.tronco([(-0.05, 0, 0.95), (0.35, 0.35 * g, 1.5), (0.75, 0.6 * g, 2.1)], [0.17, 0.13, 0.08])
    p.tronco([(0.0, -0.05, 1.2), (-0.45, -0.3 * g, 1.7), (-0.8, -0.55 * g, 2.2)], [0.16, 0.12, 0.07])
    centros = [((0, 0, 2.95), (1.05, 1.05, 0.8)), ((0.95, 0.65 * g, 2.5), (0.85, 0.85, 0.62)), ((-0.95, -0.65 * g, 2.6), (0.9, 0.85, 0.66)), ((0.35, -0.95 * g, 2.45), (0.75, 0.75, 0.55)), ((-0.45, 0.95 * g, 2.55), (0.72, 0.72, 0.55))]
    copa(p, rng, centros, 760, 0.25, 0.055, rgb("#4f6136"), rgb("#aebb7c"), np.array([0, 0, 2.5]), 1.4)
    p.objeto(f"olivo{i + 1}")

for i, (o, c) in enumerate(((rgb("#2f4a26"), rgb("#7d9a48")), (rgb("#4a5a2c"), rgb("#a3ab58")))):  # matas
    rng = np.random.default_rng(20 + i)
    p = Planta()
    copa(p, rng, [((0, 0, 0.38), (0.62, 0.6, 0.46)), ((0.48, 0.25, 0.28), (0.42, 0.42, 0.34)), ((-0.4, -0.3, 0.27), (0.45, 0.42, 0.33))], 2300, 0.15, 0.042, o, c, np.array([0, 0, 0.2]), 0.6)
    p.objeto(f"mata{i + 1}")

rng = np.random.default_rng(24)  # higuera: mata alta de hoja ancha con el fruto a la vista
p = Planta()
for a in (0.3, 2.4, 4.5):
    p.tronco([(0, 0, -0.05), (0.14 * np.cos(a), 0.14 * np.sin(a), 0.35), (0.34 * np.cos(a), 0.34 * np.sin(a), 0.75)], [0.07, 0.05, 0.03])
copa(p, rng, [((0, 0, 0.92), (0.6, 0.6, 0.46)), ((0.42, 0.25, 0.7), (0.42, 0.42, 0.34)), ((-0.38, -0.32, 0.72), (0.44, 0.42, 0.34)), ((0.05, -0.45, 0.62), (0.36, 0.36, 0.3))], 620, 0.26, 0.095, rgb("#35562c"), rgb("#93b04e"), np.array([0, 0, 0.6]), 0.8)
for k in range(24):
    d = esfera_azar(rng, 1)[0] * [1, 1, 0.5] + [0, 0, 0.35]
    d = d / np.linalg.norm(d)
    p.bola(np.array([0, 0, 0.8]) + d * [0.74, 0.74, 0.5], [0.062, 0.062, 0.075], mezcla(rgb("#5a2a5c")[None], rgb("#a85a86")[None], [rng.random()])[0], 0.4, n=8, m=10)
p.objeto("higuera")

rng = np.random.default_rng(31)  # lavanda
p = Planta()
for k in range(46):
    a, r = rng.uniform(0, TAU), 0.22 * np.sqrt(rng.random())
    base = np.array([r * np.cos(a), r * np.sin(a), 0])
    d = unit(np.array([np.cos(a) * r * 2.2, np.sin(a) * r * 2.2, 1]) + rng.normal(0, 0.08, 3))
    l = rng.uniform(0.42, 0.6)
    lado = unit(np.cross(d, [np.sin(a), np.cos(a), 0.1]))
    P = np.stack([base - lado * 0.008, base + lado * 0.008, base + d * l + lado * 0.004, base + d * l - lado * 0.004])
    p.suma(P, [0, 0, 1], np.stack([rgb("#3d4d2c"), rgb("#3d4d2c"), rgb("#7f9160"), rgb("#7f9160")]), np.array([0, 0, 0.7, 0.7]), [(0, 1, 2, 3)])
    q = np.linspace(0.62, 1.05, 7)
    p.hojas(base + d * (q * l)[:, None], np.stack([np.cos(q * 40), np.sin(q * 40), 0.8 + 0 * q], 1), 0.07, 0.022, mezcla(np.broadcast_to(rgb("#5b3f94"), (7, 3)), np.broadcast_to(rgb("#a789d8"), (7, 3)), rng.random(7)), 0.8, rng, caida=0)
p.objeto("lavanda")


def brizna(p, base, a, alto, ancho, cae, raiz, punta, n=4):
    t = np.linspace(0, 1, n)
    d = np.array([np.cos(a), np.sin(a), 0])
    lado = np.array([-np.sin(a), np.cos(a), 0])
    eje = base + d * (cae * alto * t ** 2)[:, None] + np.array([0, 0, 1]) * (alto * t * (1 - 0.18 * cae * t))[:, None]
    w = ancho * (1 - t) ** 0.7
    P = np.concatenate([eje - lado * w[:, None], eje[:-1] + lado * w[:-1, None]])
    C = mezcla(np.broadcast_to(raiz, (n, 3)), np.broadcast_to(punta, (n, 3)), t ** 1.2)
    F = [(i, n + i, n + i + 1, i + 1) for i in range(n - 2)] + [(n - 2, 2 * n - 2, n - 1)]
    p.suma(P, [0, 0, 1], np.concatenate([C, C[:-1]]), np.concatenate([t, t[:-1]]) ** 1.4, F)


for i in range(3):  # hierba: la raíz lleva el color del suelo para fundirse con él
    rng = np.random.default_rng(50 + i)
    p = Planta()
    for k in range(13):
        a, r = rng.uniform(0, TAU), 0.2 * np.sqrt(rng.random())
        punta = [rgb("#8fa04a"), rgb("#a9a657"), rgb("#6f8d3f")][rng.integers(3)] * rng.uniform(0.85, 1.12)
        brizna(p, np.array([r * np.cos(a), r * np.sin(a), -0.03]), a + rng.normal(0, 0.6), rng.uniform(0.2, 0.4) * (1 + 0.25 * (i == 2)), 0.017, rng.uniform(0.25, 0.8), rgb("#3f4a20"), punta)
    p.objeto(f"hierba{i + 1}")

rng = np.random.default_rng(60)  # amapolas
p = Planta()
for k in range(5):
    a, r = rng.uniform(0, TAU), 0.22 * np.sqrt(rng.random())
    base = np.array([r * np.cos(a), r * np.sin(a), -0.02])
    h = rng.uniform(0.3, 0.46)
    brizna(p, base, a, h, 0.008, 0.2, rgb("#46552a"), rgb("#6d8040"))
    c = base + np.array([np.cos(a) * 0.2 * h, np.sin(a) * 0.2 * h, h * 0.97])
    for j in range(5):
        b = j * TAU / 5 + a
        d, l = np.array([np.cos(b), np.sin(b), 0.45]), np.array([-np.sin(b), np.cos(b), 0])
        P = np.stack([c, c + d * 0.05 - l * 0.045, c + d * 0.085, c + d * 0.05 + l * 0.045])
        p.suma(P, d * 0.4 + [0, 0, 1], np.stack([rgb("#3a0f10"), rgb("#d8321f"), rgb("#ff6a3c"), rgb("#d8321f")]), 0.9, [(0, 1, 2, 3)])
p.objeto("amapola")
