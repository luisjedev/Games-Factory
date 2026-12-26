"""Armas y proyectiles. La empuñadura está en el origen y el filo apunta a +X; el canto de la hoja, a Z."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura
from malla import TAU, mezcla, rgb, suave

ACERO, ACERO2, ORO, CUERO = rgb("#cfd6de"), rgb("#7f8995"), rgb("#f0b64a"), rgb("#5b3420")
MADERA, OXIDO = rgb("#8a5c35"), rgb("#7a6a58")


def hoja(m, x0, x1, perfil, grueso, claro, oscuro, brillo=1.0):
    """Hoja de sección en rombo. perfil: medio ancho (t, valor)."""
    t = np.linspace(0, 1, 30)
    w = np.interp(t, *np.array(perfil).T)
    a = np.arange(8) / 8 * TAU
    g = grueso * np.interp(t, [0, 0.85, 1], [1, 0.8, 0.05])
    # El rombo tiene arista central y filo claro.
    y = np.cos(a)[None] * g[:, None] * np.array([1, 0.45, 0.02, 0.45, 1, 0.45, 0.02, 0.45])[None] ** 0.5
    z = np.sin(a)[None] * w[:, None]
    P = np.stack([np.broadcast_to((x0 + (x1 - x0) * t)[:, None], y.shape), y, z], -1)
    filo = np.abs(np.sin(a))[None].repeat(30, 0)
    C = mezcla(np.broadcast_to(oscuro, P.shape), np.broadcast_to(claro, P.shape), suave(0.3, 1, filo))
    P = np.concatenate([P[:1].mean(1, keepdims=True).repeat(8, 1), P, P[-1:].mean(1, keepdims=True).repeat(8, 1)])
    m.rejilla(P, np.concatenate([C[:1], C, C[-1:]]), brillo, 0.0, cerrar=True)


def vara(m, x0, x1, r, col, seg=12, n=8, **k):
    m.tubo([(x, 0, 0) for x in np.linspace(x0, x1, n)], r, col, seg=seg, **k)


m = Figura()  # gladius, algo mayor que el real para que se lea desde la cámara
vara(m, -0.07, 0.075, 0.021, CUERO)
for x in (-0.045, -0.015, 0.015, 0.045):
    m.tubo([(x + 0.004 * np.cos(q), 0.023 * np.cos(q), 0.023 * np.sin(q)) for q in np.linspace(0, TAU, 13)], 0.005, ORO, seg=6, brillo=1.0)
m.esfera((-0.105, 0, 0), (0.045, 0.045, 0.045), ORO, n=14, m=20, brillo=1.0)
m.bloque((0.092, 0, 0), (0.022, 0.034, 0.1), ORO, forma=0.6, brillo=1.0)
hoja(m, 0.1, 0.92, [(0, 0.062), (0.35, 0.05), (0.68, 0.07), (0.8, 0.06), (1, 0.0)], 0.02, ACERO, ACERO2)
m.objeto("gladius", ao=0.4, alcance=0.1, lejos=0)

m = Figura()  # lanza
vara(m, -0.95, 1.25, 0.023, MADERA, n=12)
for x in (-0.14, 0.32):
    vara(m, x - 0.09, x + 0.09, 0.03, CUERO, n=4)
vara(m, 1.17, 1.33, [0.034, 0.042, 0.04, 0.03], ORO, n=4, brillo=1.0)
hoja(m, 1.3, 1.86, [(0, 0.03), (0.28, 0.092), (0.5, 0.075), (1, 0.0)], 0.024, ACERO, ACERO2)
m.esfera((-0.98, 0, 0), (0.06, 0.035, 0.035), ACERO2, n=10, m=14, brillo=1.0)
for s in (-1, 1):  # cinta del color del jugador
    u, v = np.meshgrid(np.linspace(0, 1, 12), np.linspace(-1, 1, 4), indexing="ij")
    P = np.stack([1.2 - 0.33 * u, s * (0.03 + 0.05 * np.sin(u * 5)), -0.02 - 0.16 * u + v * 0.028 * (1 + u)], -1)
    m.lamina(P, 0.004, rgb("#f4ece0"), peso=1.0, reves=0.8)
m.objeto("lanza", ao=0.4, alcance=0.1, lejos=0)

m = Figura()  # arco: se sujeta en el centro y dispara hacia +X
a = np.linspace(-1, 1, 33)
arco = np.stack([0.02 - 0.30 * np.abs(a) ** 1.9 + 0.11 * suave(0.82, 1.0, np.abs(a)), 0 * a, a * 0.68], 1)
m.tubo(arco, 0.017 + 0.019 * (1 - np.abs(a)) ** 0.6, mezcla(np.broadcast_to(rgb("#c07a3c"), (33, 3)), np.broadcast_to(rgb("#e2b87a"), (33, 3)), suave(0.5, 1, np.abs(a))), seg=12)
m.tubo([(0.018, 0, z) for z in np.linspace(-0.09, 0.09, 5)], 0.042, rgb("#b3281c"), seg=14)
for z in (-0.1, 0.1, -0.66, 0.66):
    x = np.interp(z, a * 0.68, arco[:, 0])
    m.esfera((x, 0, z), (0.045, 0.045, 0.024), ORO, n=8, m=12, brillo=1.0)
m.objeto("arco", ao=0.4, alcance=0.1, lejos=0)


def flecha(nombre, largo, r, punta, pluma, madera):
    m = Figura()
    vara(m, -largo / 2, largo / 2, r, madera, n=5, seg=8)
    hoja(m, largo / 2 - 0.02, largo / 2 + punta, [(0, 0.02), (0.25, punta * 0.3), (1, 0)], 0.016, ACERO, ACERO2)
    if pluma is not None:
        for k in range(3):
            q = k * TAU / 3
            u, v = np.meshgrid(np.linspace(0, 1, 6), np.linspace(0, 1, 3), indexing="ij")
            h = 0.085 * v * (0.4 + 0.6 * u)
            m.lamina(np.stack([-largo / 2 + 0.24 - 0.26 * u - 0.05 * v, h * np.cos(q), h * np.sin(q)], -1), 0.004, pluma, reves=0.9)
    m.objeto(nombre, ao=0.0, lejos=0)


flecha("flecha", 0.85, 0.014, 0.17, rgb("#e8dcc4"), MADERA)
flecha("jabalina", 1.35, 0.022, 0.3, None, rgb("#6b4a30"))

m = Figura()  # espada de los legionarios muertos: mellada y oxidada
vara(m, -0.09, 0.08, 0.024, rgb("#3a2a22"))
m.esfera((-0.12, 0, 0), 0.042, OXIDO, n=10, m=14, brillo=0.6)
m.bloque((0.1, 0, 0), (0.025, 0.035, 0.12), OXIDO, forma=0.6, brillo=0.6)
t = np.linspace(0, 1, 12)
mellas = [(x, w) for x, w in zip(t, 0.075 * (1 - 0.18 * (np.arange(12) % 3 == 1)) * np.interp(t, [0, 0.82, 1], [1, 0.95, 0]))]
hoja(m, 0.11, 1.2, mellas, 0.022, rgb("#a89c8a"), OXIDO, brillo=0.6)
m.objeto("espada", ao=0.4, alcance=0.1, lejos=0)

m = Figura()  # escudo curvo; se agarra por detrás y mira a +X
u, v = np.meshgrid(np.linspace(-1, 1, 26), np.linspace(-1, 1, 30), indexing="ij")
r2 = np.sqrt((u / 1.0) ** 2 + (v / 1.0) ** 2)
P = np.stack([0.13 - 0.15 * u ** 2, 0.37 * u, 0.55 * v], -1)
rojo, oscuro, oro = rgb("#8c2f26"), rgb("#4d1a18"), rgb("#b98b3f")
C = mezcla(np.broadcast_to(rojo, P.shape), np.broadcast_to(oscuro, P.shape), 0.5 + 0.5 * np.sin(u * 7 + v * 3) * np.cos(v * 9))
borde = np.maximum(suave(0.86, 0.9, np.abs(u)), suave(0.9, 0.93, np.abs(v)))
rayo = (1 - suave(0.035, 0.06, np.abs(u))) * suave(0.2, 0.25, np.abs(v)) + (1 - suave(0.03, 0.05, np.abs(v))) * suave(0.3, 0.35, np.abs(u))
C = mezcla(C, np.broadcast_to(oro, P.shape), np.clip(np.maximum(borde, rayo), 0, 1))
m.lamina(P, 0.018, C, brillo=0.25)
m.esfera((0.14, 0, 0), (0.07, 0.12, 0.12), oro, n=14, m=24, brillo=1.0)
m.objeto("escudo", ao=0.5, alcance=0.2, lejos=0)

m = Figura()  # escudo del jugador: más manejable y de su color
u, v = np.meshgrid(np.linspace(-1, 1, 26), np.linspace(-1, 1, 30), indexing="ij")
P = np.stack([0.12 - 0.11 * u ** 2, 0.30 * u * (1 - 0.12 * v ** 4), 0.44 * v], -1)
tela, bronce = rgb("#f4ece0"), rgb("#c98a43")
borde = np.maximum(suave(0.84, 0.89, np.abs(u)), suave(0.89, 0.93, np.abs(v)))
eje = suave(0.055, 0.035, np.abs(u)) * suave(0.24, 0.29, np.abs(v))
cruz = suave(0.05, 0.03, np.abs(v)) * suave(0.36, 0.42, np.abs(u))
oro = np.clip(np.maximum(borde, np.maximum(cruz, eje)), 0, 1)
C = mezcla(np.broadcast_to(tela, P.shape), np.broadcast_to(bronce, P.shape), oro)
m.lamina(P, 0.017, C, peso=1 - oro, brillo=0.35)
m.esfera((0.125, 0, 0), (0.07, 0.1, 0.1), ORO, n=14, m=24, brillo=1.0)
m.objeto("scutum", ao=0.5, alcance=0.2, lejos=0)

m = Figura()  # espadón: dos manos, hoja ancha con canal y recazo
vara(m, -0.36, 0.085, 0.024, CUERO, n=6)
for x in np.linspace(-0.3, 0.05, 8):
    m.tubo([(x + 0.004 * np.cos(q), 0.026 * np.cos(q), 0.026 * np.sin(q)) for q in np.linspace(0, TAU, 13)], 0.005, ORO, seg=6, brillo=1.0)
m.esfera((-0.4, 0, 0), (0.055, 0.05, 0.05), ORO, n=14, m=20, brillo=1.0)
m.esfera((-0.4, 0.045, 0), (0.026, 0.016, 0.026), rgb("#8c2418"), n=8, m=12, brillo=0.8)
m.tubo([(0.16 - 0.16 * (1 - abs(z) / 0.24) ** 0.5, 0, z) for z in np.linspace(-0.24, 0.24, 13)], [0.02, 0.022, 0.024, 0.027, 0.03, 0.034, 0.038, 0.034, 0.03, 0.027, 0.024, 0.022, 0.02], ORO, seg=10, brillo=1.0)
hoja(m, 0.06, 1.62, [(0, 0.075), (0.1, 0.085), (0.16, 0.115), (0.2, 0.082), (0.75, 0.095), (0.88, 0.075), (1, 0.0)], 0.03, ACERO, ACERO2)
for y in (-1, 1):
    m.bloque((0.62, y * 0.022, 0), (0.42, 0.007, 0.014), rgb("#5d646e"), forma=0.5, brillo=1.0)
m.objeto("espadon", ao=0.4, alcance=0.1, lejos=0)

m = Figura()  # bastón: raíz que se abre y abraza una piedra de luz
t = np.linspace(0, 1, 22)
m.tubo(np.stack([-0.95 + 1.75 * t, 0.012 * np.sin(t * 9), 0.016 * np.sin(t * 7 + 1)], 1), 0.024 + 0.012 * t ** 2 + 0.003 * np.sin(t * 23), mezcla(np.broadcast_to(rgb("#5e3d25"), (22, 3)), np.broadcast_to(MADERA, (22, 3)), 0.5 + 0.5 * np.sin(t * 15)), seg=12)
for x in (-0.1, -0.05, 0.0, 0.05, 0.1):
    vara(m, x - 0.018, x + 0.018, 0.034, CUERO, n=3)
vara(m, 0.72, 0.8, [0.04, 0.05, 0.05, 0.042], ORO, n=4, brillo=1.0)
vara(m, -0.99, -0.92, [0.02, 0.032, 0.032, 0.03], ORO, n=4, brillo=1.0)
for k in range(4):  # garras alrededor de la piedra
    q = k * TAU / 4 + 0.4
    s = np.linspace(0, 1, 10)
    r = 0.03 + 0.115 * np.sin(s * np.pi * 0.86) ** 0.8
    m.tubo(np.stack([0.78 + 0.36 * s, r * np.cos(q + s * 0.7), r * np.sin(q + s * 0.7)], 1), 0.019 * (1 - s) + 0.006, MADERA * 0.9, seg=8)
m.esfera((0.95, 0, 0), (0.1, 0.085, 0.085), lambda D: mezcla(np.broadcast_to(rgb("#7a4fe0"), D.shape), np.broadcast_to(rgb("#e6d4ff"), D.shape), suave(-0.6, 0.9, D[..., 0])), n=14, m=20, brillo=0.2)
m.objeto("baston", ao=0.35, alcance=0.1, lejos=0)

m = Figura()  # labrys: hacha de dos filos del Minotauro
t = np.linspace(0, 1, 20)
m.tubo(np.stack([-0.62 + 1.5 * t, 0 * t, 0.008 * np.sin(t * 11)], 1), 0.027 + 0.002 * np.sin(t * 40), mezcla(np.broadcast_to(rgb("#4d3020"), (20, 3)), np.broadcast_to(MADERA, (20, 3)), 0.5 + 0.5 * np.sin(t * 13)), seg=12)
for x in np.linspace(-0.3, 0.3, 11):
    vara(m, x - 0.02, x + 0.02, 0.034, CUERO, n=3)
vara(m, -0.68, -0.6, [0.02, 0.042, 0.042, 0.03], ORO, n=4, brillo=1.0)
vara(m, 0.56, 0.86, [0.045, 0.06, 0.06, 0.045], rgb("#b9803c"), n=4, brillo=1.0)
vara(m, 0.85, 1.0, [0.045, 0.03, 0.004], rgb("#c9ced8"), n=3, brillo=1.0)
for s in (1, -1):
    r, v = np.meshgrid(np.linspace(0, 1, 16), np.linspace(-1, 1, 25), indexing="ij")
    alto = 0.085 + 0.27 * r ** 1.6
    z = 0.03 + 0.35 * r - 0.1 * r * v ** 2
    g = 0.024 * (1 - r) ** 0.6 * (1 - 0.35 * np.abs(v) ** 3) + 0.001
    C = mezcla(np.broadcast_to(rgb("#6f7480"), (*r.shape, 3)), np.broadcast_to(rgb("#dfe4ec"), (*r.shape, 3)), suave(0.74, 0.86, r))
    cara = lambda k: np.stack([0.71 + v * alto, k * g, s * z], -1)
    P = np.concatenate([cara(1), cara(-1)[:, ::-1]], 1)
    m.rejilla(P, np.concatenate([C, C[:, ::-1]], 1), 1.0, cerrar=True)
m.objeto("labrys", ao=0.4, alcance=0.1, lejos=0)

# --- Herramientas: el filo mira a +Z, hacia donde va el golpe ---
def cabeza(m, z0, z1, x, ancho, grueso, claro, oscuro, brillo=1.0):
    """Pieza de hierro a lo largo de Z. ancho (en X) y grueso (en Y): (t, valor)."""
    t = np.linspace(0, 1, 18)
    a = (np.arange(16) + 0.5) / 16 * TAU
    p = lambda v: np.sign(v) * np.abs(v) ** 0.45
    w, g = np.interp(t, *np.array(ancho).T)[:, None], np.interp(t, *np.array(grueso).T)[:, None]
    P = np.stack([x + p(np.cos(a))[None] * w, p(np.sin(a))[None] * g, np.broadcast_to((z0 + (z1 - z0) * t)[:, None], (18, 16)) - 0.35 * np.abs(p(np.cos(a)))[None] ** 2 * w * (t[:, None] > 0.7)], -1)
    C = mezcla(np.broadcast_to(oscuro, P.shape), np.broadcast_to(claro, P.shape), suave(0.72, 0.86, t)[:, None])
    P = np.concatenate([P[:1].mean(1, keepdims=True).repeat(16, 1), P, P[-1:].mean(1, keepdims=True).repeat(16, 1)])
    m.rejilla(P, np.concatenate([C[:1], C, C[-1:]]), brillo, 0.0, cerrar=True)


m = Figura()
vara(m, -0.2, 0.66, [0.03, 0.026, 0.024, 0.024, 0.025, 0.025, 0.026, 0.026], MADERA)
for x in (-0.1, -0.05, 0.0, 0.05):
    vara(m, x - 0.018, x + 0.018, 0.032, CUERO, n=3)
cabeza(m, -0.08, 0.27, 0.56, [(0, 0.045), (0.3, 0.05), (0.55, 0.075), (1, 0.16)], [(0, 0.045), (0.35, 0.045), (0.75, 0.018), (1, 0.003)], ACERO, rgb("#5d646e"))
vara(m, 0.65, 0.68, 0.03, ORO, n=3, brillo=1.0)
m.objeto("hacha", ao=0.4, alcance=0.1, lejos=0)

m = Figura()
vara(m, -0.2, 0.7, [0.03, 0.026, 0.024, 0.024, 0.025, 0.026, 0.028, 0.03], MADERA)
for x in (-0.1, -0.05, 0.0, 0.05):
    vara(m, x - 0.018, x + 0.018, 0.032, CUERO, n=3)
t = np.linspace(-1, 1, 25)
z = np.where(t > 0, t * 0.42, t * 0.3)
m.tubo(np.stack([0.64 - 0.5 * z ** 2, 0 * t, z], 1), 0.05 * (1 - np.abs(t) ** 1.6) + 0.006, mezcla(np.broadcast_to(rgb("#5d646e"), (25, 3)), np.broadcast_to(ACERO, (25, 3)), suave(0.5, 0.9, np.abs(t))), seg=12, brillo=1.0)
m.bloque((0.64, 0, 0), (0.06, 0.05, 0.06), rgb("#4b515a"), forma=0.5, brillo=0.9)
m.objeto("pico", ao=0.4, alcance=0.1, lejos=0)

m = Figura()  # caña de pescar: la punta (x = 1.9) es de donde sale el sedal
t = np.linspace(0, 1, 16)
m.tubo(np.stack([-0.22 + 2.12 * t, 0 * t, 0.05 * np.sin(t * 9) * (1 - t)], 1), 0.026 * (1 - t) + 0.007, mezcla(np.broadcast_to(rgb("#a9824a"), (16, 3)), np.broadcast_to(rgb("#dcc07c"), (16, 3)), t), seg=12)
for x in (0.35, 0.75, 1.15, 1.5):
    m.esfera((x, 0, 0.05 * np.sin((x + 0.22) / 2.12 * 9) * (1 - (x + 0.22) / 2.12)), (0.018, 0.026 - 0.008 * x, 0.026 - 0.008 * x), rgb("#7a5a30"), n=8, m=12)
vara(m, -0.16, 0.12, 0.034, CUERO, n=4)
m.objeto("cana", ao=0.4, alcance=0.1, lejos=0)
