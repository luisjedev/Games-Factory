"""Recursos del mundo (rocas, vetas, tocones) y objetos sueltos, que también son los iconos de la interfaz."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura
from _madera import CUERDA, HIERRO, ROBLE, canto, lleno, tronco
from malla import aligera, TAU, mezcla, rgb, ruido, suave

rng = np.random.default_rng(9)

for i in range(2):  # rocas
    m = Figura()
    s = 1 if i else -1
    canto(m, (0, 0, 0.42), (0.86, 0.72, 0.74), sem=1.0 + i * 3, n=40, seg=56, facetas=0.75)
    canto(m, (0.62, 0.48 * s, 0.2), (0.44, 0.4, 0.38), sem=2.0 + i * 3, n=26, seg=36, facetas=0.75)
    canto(m, (-0.5, 0.52 * s, 0.14), (0.3, 0.34, 0.26), sem=3.0 + i * 3, n=20, seg=28, facetas=0.75)
    m.objeto(f"roca{i + 1}", ao=0.7, alcance=0.5, lejos=0)

m = Figura()  # veta de hierro: roca oscura con nódulos oxidados
canto(m, (0, 0, 0.45), (0.86, 0.76, 0.8), sem=12.0, n=40, seg=56, musgo=0.0, claro=rgb("#8f7f78"), oscuro=rgb("#463c3c"), facetas=0.8)
canto(m, (0.6, -0.5, 0.2), (0.42, 0.38, 0.36), sem=13.0, n=26, seg=36, musgo=0.0, claro=rgb("#8f7f78"), oscuro=rgb("#463c3c"), facetas=0.8)
for k in range(17):
    a, z = k * 2.4, 0.15 + 0.8 * ((k * 0.618) % 1)
    r = np.sqrt(max(0.05, 1 - ((z - 0.45) / 0.85) ** 2))
    c = np.array([0.74 * r * np.cos(a), 0.66 * r * np.sin(a), z])
    t = rng.uniform(0.09, 0.17)
    m.esfera(c, (t, t, t * 0.9), lambda D: mezcla(lleno(rgb("#c8622c"), D), lleno(rgb("#f0b070"), D), suave(0.0, 0.35, ruido(D, 1.8, 2, k))), n=12, m=16, brillo=0.8, deforma=lambda D: 1 + 0.35 * ruido(D, 1.4, 2, k * 3.0))
m.objeto("veta", ao=0.7, alcance=0.5, lejos=0)

m = Figura()  # tocón
tronco(m, (0, 0, -0.1), (0.03, 0, 0.3), 0.24, sem=5.0)
for k in range(5):
    a = k * TAU / 5 + 0.4
    m.tubo([(0.16 * np.cos(a), 0.16 * np.sin(a), 0.14), (0.3 * np.cos(a), 0.3 * np.sin(a), 0.03), (0.46 * np.cos(a), 0.46 * np.sin(a), -0.05)], [0.085, 0.06, 0.02], rgb("#5a4636"), seg=10)
m.objeto("tocon", ao=0.6, alcance=0.25, lejos=0)

# --- Objetos sueltos, de unos 45 cm ---
m = Figura()
for k, (y, z) in enumerate(((-0.095, 0.09), (0.095, 0.09), (0, 0.25))):
    tronco(m, (-0.26 + 0.02 * k, y, z), (0.26 - 0.015 * k, y, z), 0.09, sem=20.0 + k)
for x in (-0.13, 0.13):
    m.tubo([(x, 0.2 * np.cos(q) * (1 - 0.3 * max(0, np.sin(q))), 0.17 + 0.19 * np.sin(q)) for q in np.linspace(0, TAU, 25)], 0.014, CUERDA, seg=8)
m.objeto("item_madera", ao=0.5, alcance=0.2, lejos=0)

m = Figura()
canto(m, (-0.08, 0.04, 0.13), (0.2, 0.17, 0.15), sem=31.0, musgo=0, facetas=0.8)
canto(m, (0.15, -0.08, 0.09), (0.14, 0.12, 0.11), sem=32.0, musgo=0, facetas=0.8)
canto(m, (0.06, 0.17, 0.07), (0.1, 0.09, 0.08), sem=33.0, musgo=0, facetas=0.8)
m.objeto("item_piedra", ao=0.5, alcance=0.2, lejos=0)

m = Figura()  # gavilla de fibra
for k in range(46):
    a, r = rng.uniform(0, TAU), 0.085 * np.sqrt(rng.random())
    y, z = r * np.cos(a), 0.13 + r * np.sin(a)
    f = rng.uniform(1.4, 2.6)
    c = [rgb("#8fa04a"), rgb("#b9b05e"), rgb("#6f8d3f")][k % 3]
    m.tubo([(-0.3, y * f, 0.13 + (z - 0.13) * f), (-0.12, y * 1.15, z), (0, y * 0.8, 0.13 + (z - 0.13) * 0.8), (0.12, y * 1.15, z), (0.3, y * f, 0.13 + (z - 0.13) * f)], [0.004, 0.012, 0.013, 0.012, 0.003], c * rng.uniform(0.8, 1.15), seg=6)
for x in (-0.025, 0.0, 0.025):
    m.tubo([(x, 0.088 * np.cos(q), 0.13 + 0.088 * np.sin(q)) for q in np.linspace(0, TAU, 19)], 0.014, CUERDA, seg=8)
m.objeto("item_fibra", ao=0.4, alcance=0.15, lejos=0)

m = Figura()  # lingotes
for k, (y, z, g) in enumerate(((-0.1, 0.06, 0.0), (0.1, 0.06, 0.05), (0.0, 0.17, 0.35))):
    L = np.array([[np.cos(g), np.sin(g), 0], [-np.sin(g), np.cos(g), 0], [0, 0, 1.0]])
    n = len(m.v)
    m.bloque((0, y, z), (0.22, 0.085, 0.055), mezcla(rgb("#8d929c")[None], rgb("#c9ced6")[None], [k / 2])[0], forma=0.22, ejes=L, brillo=0.95, n=14, m=28)
    m.v[n][:, 1] = y + (m.v[n][:, 1] - y) * (1.12 - 0.3 * (m.v[n][:, 2] > z))  # más estrecho por arriba
    m.bloque((0.02 * k, y, z + 0.054), (0.07, 0.03, 0.006), rgb("#5f646e"), forma=0.3, ejes=L, brillo=0.9, n=8, m=14)
m.objeto("item_hierro", ao=0.5, alcance=0.15, lejos=0)

m = Figura()  # mineral de hierro
for k, (x, y, z, r) in enumerate(((-0.1, 0.03, 0.12, 0.17), (0.14, -0.08, 0.09, 0.13), (0.07, 0.15, 0.08, 0.11))):
    canto(m, (x, y, z), (r, r * 0.88, r * 0.85), sem=41.0 + k, musgo=0, claro=rgb("#8f7f78"), oscuro=rgb("#463c3c"), facetas=0.8)
    for j in range(9):
        a, t = j * 2.4 + k, r * (0.2 + 0.07 * (j % 3))
        d = np.array([np.cos(a) * 0.75, np.sin(a) * 0.75, 0.1 + 0.11 * j])
        m.esfera(np.array([x, y, z]) + d / np.linalg.norm(d) * r * 0.8, (t, t, t), lambda D: mezcla(lleno(rgb("#c8622c"), D), lleno(rgb("#f0b070"), D), suave(0.0, 0.35, ruido(D, 1.8, 2, j))), n=10, m=14, brillo=0.8, deforma=lambda D: 1 + 0.35 * ruido(D, 1.4, 2, j * 3.0))
m.objeto("item_mineral", ao=0.5, alcance=0.15, lejos=0)

m = Figura()  # cuero enrollado
s = np.linspace(0, 1, 60)
q = s * TAU * 2.6
r = 0.035 + 0.10 * s
x = np.linspace(-0.23, 0.23, 14)
P = np.stack([np.broadcast_to(x[None], (60, 14)), np.broadcast_to((r * np.cos(q))[:, None], (60, 14)), 0.145 + np.broadcast_to((r * np.sin(q))[:, None], (60, 14))], -1)
m.lamina(P, 0.013, mezcla(lleno(rgb("#7a4426"), P), lleno(rgb("#b5703e"), P), suave(-0.3, 0.3, ruido(P, 7, 3))), reves=1.5)
for x in (-0.12, 0.12):
    m.tubo([(x, 0.152 * np.cos(a), 0.145 + 0.152 * np.sin(a)) for a in np.linspace(0, TAU, 25)], 0.013, rgb("#e0c188"), seg=8)
m.objeto("item_cuero", ao=0.5, alcance=0.1, lejos=0)


def higo(m, c, k, giro):
    d = np.array([np.cos(giro) * 0.4, np.sin(giro) * 0.4, 1]) / 1.08
    pinta = lambda D: mezcla(lleno(rgb("#4a2350"), D), lleno(rgb("#8a4a78"), D), suave(-0.2, 0.5, np.sin(np.arctan2(D[..., 1], D[..., 0]) * 9) * 0.3 + D[..., 2] * 0.5))
    m.esfera(c, k, pinta, n=20, m=26, brillo=0.45, eje=d, deforma=lambda D: 1 + 0.32 * suave(0.55, 1.0, D @ d))
    m.tubo([np.array(c) + d * k * 1.25, np.array(c) + d * k * 1.6], k * 0.14, rgb("#7f9a45"), seg=8)


m = Figura()
for c, k, g in (((-0.09, -0.07, 0.1), 0.1, 2.0), ((0.11, -0.05, 0.095), 0.095, 5.0), ((0.0, 0.12, 0.1), 0.1, 1.0), ((0.01, 0.01, 0.25), 0.09, 4.0)):
    higo(m, c, k, g)
m.objeto("item_higo", ao=0.5, alcance=0.15, lejos=0)


def pierna(nombre, carne, claro, brillo):
    m = Figura()
    t = np.linspace(0, 1, 14)
    eje = np.stack([-0.2 + 0.34 * t, 0 * t, 0.14 + 0.03 * t], 1)
    m.tubo(eje, 0.135 * np.sin(np.pi * np.clip(t * 0.86 + 0.12, 0, 1)) ** 0.75, mezcla(np.broadcast_to(carne, (14, 3)), np.broadcast_to(claro, (14, 3)), suave(-0.2, 0.3, np.sin(t * 17))), seg=24, brillo=brillo)
    m.tubo([(0.08, 0, 0.165), (0.24, 0, 0.18), (0.3, 0, 0.185)], [0.03, 0.026, 0.034], rgb("#f1e6cc"), seg=12, brillo=0.2)
    for y in (-0.028, 0.028):
        m.esfera((0.315, y, 0.187), 0.034, rgb("#f1e6cc"), n=10, m=14, brillo=0.2)
    m.objeto(nombre, ao=0.4, alcance=0.15, lejos=0)


pierna("item_carne", rgb("#a8322c"), rgb("#d8796a"), 0.35)
pierna("item_asado", rgb("#6b3216"), rgb("#b8692c"), 0.45)

def pez(nombre, lomo, vientre, brillo, asado=False):
    m = Figura()
    t = np.linspace(0, 1, 26)
    a = np.arange(28) / 28 * TAU
    alto = np.interp(t, [0, 0.02, 0.08, 0.3, 0.55, 0.85, 1], [0.0004, 0.022, 0.05, 0.105, 0.09, 0.032, 0.028])[:, None]
    P = np.stack([np.broadcast_to((-0.27 + 0.46 * t)[:, None], (26, 28)), alto * 0.5 * np.cos(a)[None], 0.14 + alto * np.sin(a)[None]], -1)
    C = mezcla(lleno(vientre, P), lleno(lomo, P), suave(-0.35, 0.45, np.sin(a)[None] + 0.35 * np.sin(P[..., 0] * 90 + np.cos(a * 6))))
    if asado:
        C = mezcla(C, lleno(rgb("#3a1a0c"), P), suave(0.86, 0.97, np.sin(P[..., 0] * 52 + P[..., 2] * 20)))
    m.rejilla(P, C, brillo, 0.0, cerrar=True)
    aleta = rgb("#6b3216") if asado else mezcla(lomo[None], vientre[None], [0.35])[0]
    for s in (-1, 1):  # cola en dos lóbulos
        m.tubo([(0.18, 0, 0.14), (0.25, 0, 0.14 + s * 0.045), (0.33, 0, 0.14 + s * 0.1)], [0.026, 0.024, 0.006], aleta, seg=10, brillo=brillo)
        m.esfera((-0.215, s * 0.024, 0.155), 0.013, rgb("#14100e"), n=8, m=10, brillo=1.0)
    m.tubo([(-0.13, 0, 0.225), (-0.06, 0, 0.245), (0.0, 0, 0.235), (0.07, 0, 0.205)], [0.01, 0.026, 0.022, 0.006], aleta, seg=10, brillo=brillo)
    m.tubo([(-0.05, 0, 0.05), (0.0, 0, 0.035), (0.06, 0, 0.055)], [0.012, 0.018, 0.005], aleta, seg=10, brillo=brillo)
    m.objeto(nombre, ao=0.4, alcance=0.12, lejos=0)


pez("item_pescado", rgb("#3f6a80"), rgb("#e2e6dc"), 0.7)
pez("item_lubina", rgb("#8a4a20"), rgb("#e0a860"), 0.4, asado=True)

m = Figura()  # cuenco de guiso
m.torno([(0.16, 0.2, 0.2), (0.175, 0.225, 0.225), (0.15, 0.225, 0.225), (0.08, 0.17, 0.17), (0.03, 0.09, 0.09), (0.0, 0.1, 0.1)], lambda t, a, P: mezcla(lleno(rgb("#8a5230"), P), lleno(rgb("#c98550"), P), suave(-0.3, 0.3, ruido(P * [1, 1, 6], 6, 2))), seg=36, anillos=20)
m.esfera((0, 0, 0.158), (0.2, 0.2, 0.02), rgb("#b0602a"), n=8, m=30, brillo=0.5)
for k in range(11):
    a, r = k * 2.4, 0.15 * np.sqrt((k + 0.5) / 11)
    m.bloque((r * np.cos(a), r * np.sin(a), 0.178), (0.034, 0.028, 0.022), [rgb("#7a3a1c"), rgb("#e0892e"), rgb("#7f9a45")][k % 3], forma=0.6, n=8, m=12, brillo=0.3)
m.objeto("item_guiso", ao=0.4, alcance=0.12, lejos=0)

m = Figura()  # brocheta: carne e higos en un palo
m.tubo([(-0.34, 0, 0.13), (0.34, 0, 0.17)], [0.016, 0.012], rgb("#a98660"), seg=10)
for k, x in enumerate((-0.17, -0.06, 0.05, 0.16)):
    if k % 2:
        m.esfera((x, 0, 0.15 + 0.06 * x), 0.062, mezcla(rgb("#4a2350")[None], rgb("#8a4a78")[None], [0.4])[0], n=16, m=22, brillo=0.45)
    else:
        m.esfera((x, 0, 0.15 + 0.06 * x), (0.062, 0.1, 0.085), lambda D: mezcla(lleno(rgb("#5e2a14"), D), lleno(rgb("#c0702e"), D), suave(-0.3, 0.3, np.sin(D[..., 1] * 12))), n=20, m=26, brillo=0.45)
m.objeto("item_brocheta", ao=0.4, alcance=0.12, lejos=0)

m = Figura()  # jarra de vino
barro = lambda t, a, P: mezcla(mezcla(lleno(rgb("#a8522c"), P), lleno(rgb("#cf7f4c"), P), suave(-0.3, 0.3, ruido(P * [1, 1, 5], 6, 2))), lleno(rgb("#2c1a16"), P), suave(0.012, 0.004, np.abs(P[..., 2] - 0.27)))
m.torno([(0.4, 0.045, 0.045), (0.49, 0.06, 0.06), (0.515, 0.095, 0.095), (0.49, 0.098, 0.098), (0.42, 0.06, 0.06), (0.35, 0.09, 0.09), (0.24, 0.165, 0.165), (0.12, 0.13, 0.13), (0.03, 0.075, 0.075), (0.0, 0.09, 0.09)], barro, seg=36, anillos=34)
m.esfera((0, 0, 0.465), (0.058, 0.058, 0.01), rgb("#5a1230"), n=8, m=24, brillo=0.7)
for s in (-1, 1):
    m.tubo([(0, s * (0.07 + 0.125 * np.sin(q) + 0.035 * q / np.pi), 0.36 + 0.095 * np.cos(q)) for q in np.linspace(0, np.pi, 13)], 0.018, rgb("#b8683a"), seg=10)
m.objeto("item_vino", ao=0.4, alcance=0.12, lejos=0)

m = Figura()  # saco del caído
def tela(D):
    return mezcla(lleno(rgb("#8f7145"), D), lleno(rgb("#d0ae78"), D), suave(-0.35, 0.35, ruido(D, 2.4, 3) + 0.2 * D[..., 2]))
m.esfera((0, 0, 0.27), (0.31, 0.29, 0.29), tela, n=30, m=40, deforma=lambda D: 1 + 0.05 * np.sin(np.arctan2(D[..., 1], D[..., 0]) * 9) * suave(0.2, 0.9, D[..., 2]) + 0.1 * ruido(D, 1.5, 2) - 0.12 * suave(-0.6, -1, D[..., 2]))
m.torno([(0.74, 0.02, 0.02), (0.72, 0.17, 0.16), (0.64, 0.12, 0.12), (0.57, 0.075, 0.075), (0.5, 0.11, 0.11), (0.44, 0.19, 0.18)], rgb("#c09c68"), seg=36, anillos=18, pliegues=9, hondo=0.1)
for z in (0.555, 0.585):
    m.aro((0, 0, z), 0.085, 0.085, 0.017, rgb("#a3221c"), seg=24)
m.objeto("saco", ao=0.6, alcance=0.25, lejos=0)

# --- Lo que se recoge del suelo a mano ---
m = Figura()
corteza, clara = rgb("#7d5f42"), rgb("#a98660")
eje = np.array([(-0.46, -0.05, 0.05), (-0.2, 0.04, 0.075), (0.08, 0.0, 0.07), (0.36, 0.1, 0.06), (0.55, 0.06, 0.05)])
m.tubo(eje, [0.045, 0.05, 0.043, 0.032, 0.016], corteza, seg=12)
for a, b, c, r in (((-0.05, 0.02, 0.08), (0.08, -0.16, 0.13), (0.24, -0.27, 0.08), 0.024), ((0.16, 0.03, 0.075), (0.26, 0.2, 0.14), (0.4, 0.31, 0.1), 0.02), ((-0.28, 0.02, 0.07), (-0.33, 0.17, 0.12), (-0.25, 0.3, 0.06), 0.02)):
    m.tubo([a, b, c], [r, r * 0.8, r * 0.3], clara, seg=9)
for x, y, z, g in ((0.24, -0.27, 0.09, 0.4), (0.4, 0.31, 0.11, 1.2), (0.55, 0.06, 0.07, 0.1), (0.3, 0.24, 0.13, 2.0), (-0.25, 0.3, 0.07, 1.9)):
    u, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(-1, 1, 5), indexing="ij")
    w = 0.055 * np.sin(np.pi * u ** 0.8) * v
    P = np.stack([x + 0.17 * u * np.cos(g) - w * np.sin(g), y + 0.17 * u * np.sin(g) + w * np.cos(g), z + 0.03 * np.sin(np.pi * u) - 0.02 * np.abs(v)], -1)
    m.lamina(P, 0.003, rgb("#86953f"), reves=0.8)
m.objeto("rama", ao=0.5, alcance=0.2, lejos=0)

m = Figura()
claro, oscuro = rgb("#d6cbb8"), rgb("#8f8576")
canto(m, (0, 0, 0.11), (0.21, 0.17, 0.15), sem=41.0, musgo=0, claro=claro, oscuro=oscuro, facetas=0.8)
canto(m, (0.24, -0.12, 0.07), (0.13, 0.12, 0.1), sem=42.0, musgo=0, claro=claro, oscuro=oscuro, facetas=0.8)
canto(m, (0.02, 0.24, 0.06), (0.12, 0.1, 0.09), sem=43.0, musgo=0, claro=claro, oscuro=oscuro, facetas=0.8)
m.objeto("canto", ao=0.6, alcance=0.25, lejos=0)

m = Figura()  # garum: jarrita ancha con tapón de tela y dos franjas
vidriado = lambda t, a, P: mezcla(mezcla(lleno(rgb("#3f5f58"), P), lleno(rgb("#6f9a88"), P), suave(-0.3, 0.3, ruido(P * [1, 1, 4], 6, 5))), lleno(rgb("#e8d6a4"), P), suave(0.014, 0.006, np.abs(np.abs(P[..., 2] - 0.19) - 0.05)))
m.torno([(0.36, 0.075, 0.075), (0.385, 0.095, 0.095), (0.36, 0.1, 0.1), (0.33, 0.085, 0.085), (0.25, 0.17, 0.17), (0.14, 0.18, 0.18), (0.04, 0.12, 0.12), (0.0, 0.12, 0.12)], vidriado, seg=36, anillos=34, brillo=0.6)
m.esfera((0, 0, 0.4), (0.105, 0.105, 0.05), lambda D: mezcla(lleno(rgb("#c9b083"), D), lleno(rgb("#efe0ba"), D), suave(-0.4, 0.6, np.sin(np.arctan2(D[..., 1], D[..., 0]) * 11))), n=12, m=30)
m.tubo([(0.1 * np.cos(q), 0.1 * np.sin(q), 0.372) for q in np.linspace(0, TAU, 25)], 0.013, rgb("#a63a24"), seg=8)
m.objeto("item_garum", ao=0.4, alcance=0.12, lejos=0)

m = Figura()  # boya de corcho para la caña
m.esfera((0, 0, 0), (0.1, 0.1, 0.12), lambda D: mezcla(lleno(rgb("#f1e6cc"), D), lleno(rgb("#c23a22"), D), suave(-0.04, 0.04, D[..., 2])), n=16, m=22, brillo=0.4)
m.tubo([(0, 0, 0.1), (0, 0, 0.24)], [0.014, 0.01], rgb("#7a4426"), seg=8)
m.objeto("boya", ao=0.3, alcance=0.1, lejos=0)

aligera({"veta": 0.4, "roca1": 0.5, "roca2": 0.5, "item_mineral": 0.35, "canto": 0.4, "tocon": 0.7})
