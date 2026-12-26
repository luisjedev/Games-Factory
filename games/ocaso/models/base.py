"""Piezas de construcción. Los muros van a lo largo de X y miden 2 m entre postes; el frente de los muebles es +X."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura
from _madera import CUERDA, HIERRO, ORO, ROBLE, ROBLE2, VIEJA, VIEJA2, YESO, YESO2, canto, lleno, tronco, viga
from malla import TAU, mezcla, rgb, ruido, suave

rng = np.random.default_rng(4)


def panel(m, x0, x1, z0, z1, g=0.055, sem=0.0):
    """Paño de yeso entre vigas, con manchas y desconchones que enseñan el ladrillo."""
    nx, nz = max(8, int((x1 - x0) * 22)), max(8, int((z1 - z0) * 22))
    x, z = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(z0, z1, nz), indexing="ij")
    Q = np.stack([x, 0 * x, z], -1)
    roto = suave(0.3, 0.38, ruido(Q, 1.5, 3, sem))
    y = g + 0.012 * ruido(Q, 3, 2, sem + 2) - 0.022 * roto
    hilada = np.floor(z / 0.075)
    junta = np.maximum(suave(0.4, 0.48, np.abs(z / 0.075 - hilada - 0.5)), suave(0.44, 0.49, np.abs((x / 0.17 + 0.5 * (hilada % 2)) % 1 - 0.5)))
    yeso = mezcla(lleno(YESO2, Q), lleno(YESO, Q), suave(-0.35, 0.35, ruido(Q, 1.8, 3, sem + 5) + 0.25 * (z - z0) / (z1 - z0)))
    ladrillo = mezcla(lleno(rgb("#9c6248"), Q), lleno(rgb("#8c7a68"), Q), junta)
    C = mezcla(yeso, ladrillo, roto)
    ida = np.stack([x, y, z], -1)
    vuelta = np.stack([x, -y, z], -1)[:, ::-1]
    m.rejilla(np.concatenate([ida, vuelta], 1), np.concatenate([C, C[:, ::-1]], 1), 0.0, 0.0, cerrar=True)


def zocalo(m, x0, x1, sem=0.0):
    x, i = x0, 0
    while x < x1 - 0.02:
        w = min(x1 - x, rng.uniform(0.34, 0.52))
        if x1 - x - w < 0.16:
            w = x1 - x
        canto(m, (x + w / 2, 0, 0.17), (w * 0.56, 0.16, 0.24), sem=sem + i, musgo=0.5, rugoso=0.12, n=14, seg=22, facetas=0.8)
        x += w
        i += 1


m = Figura()  # suelo de tablas
for k in range(6):
    y = -1 + (k + 0.5) / 3
    corte = rng.uniform(-0.5, 0.5)
    for a, b in ((-1, corte - 0.006), (corte + 0.006, 1)):
        viga(m, (a, y, 0.0), (b, y, 0.0), 0.322, 0.085, sem=k * 2.3 + a, claro=ROBLE * rng.uniform(0.82, 1.1), forma=0.16, tosco=0.03)
for x in (-0.86, 0.86):
    for k in range(6):
        m.esfera((x, -1 + (k + 0.5) / 3 + 0.08, 0.043), (0.016, 0.016, 0.008), HIERRO, n=6, m=8, brillo=0.6)
m.objeto("suelo", ao=0.5, alcance=0.15, lejos=0)

m = Figura()  # poste de esquina
viga(m, (0, 0, -0.1), (0, 0, 2.52), 0.25, 0.25, sem=3.0, n=22, arriba=(1, 0, 0))
viga(m, (0, 0, 2.46), (0, 0, 2.6), 0.32, 0.32, sem=4.0, arriba=(1, 0, 0))
canto(m, (0, 0, 0.05), (0.24, 0.24, 0.17), sem=8.0, rugoso=0.1, facetas=0.8, n=14, seg=22)
m.objeto("poste", ao=0.5, alcance=0.25, lejos=0)

m = Figura()  # muro
zocalo(m, -0.93, 0.93, 1.0)
panel(m, -0.92, 0.92, 0.36, 2.3, sem=2.0)
viga(m, (-0.95, 0, 0.42), (0.95, 0, 0.42), 0.2, 0.15, sem=1.0)
viga(m, (-0.98, 0, 2.36), (0.98, 0, 2.36), 0.22, 0.2, sem=2.0)
viga(m, (0, 0, 0.45), (0, 0, 2.3), 0.2, 0.15, sem=5.0, arriba=(1, 0, 0))
viga(m, (-0.88, 0, 0.52), (-0.06, 0, 1.42), 0.14, 0.19, sem=6.0, arriba=(0, 1, 0))
viga(m, (0.88, 0, 0.52), (0.06, 0, 1.42), 0.14, 0.19, sem=7.0, arriba=(0, 1, 0))
viga(m, (-0.92, 0, 1.47), (0.92, 0, 1.47), 0.2, 0.13, sem=8.0)
m.objeto("muro", ao=0.75, alcance=0.35, lejos=0)

m = Figura()  # marco de la puerta
for s in (-1, 1):
    zocalo(m, *sorted((s * 0.72, s * 0.93)), 20.0 + s)
    viga(m, (s * 0.7, 0, 0), (s * 0.7, 0, 2.1), 0.2, 0.15, sem=9.0 + s, arriba=(1, 0, 0))
    panel(m, *sorted((s * 0.74, s * 0.92)), 0.36, 2.3, sem=5.0 + s)
viga(m, (-0.95, 0, 2.03), (0.95, 0, 2.03), 0.24, 0.16, sem=11.0)
panel(m, -0.92, 0.92, 2.08, 2.3, sem=7.0)
viga(m, (-0.98, 0, 2.36), (0.98, 0, 2.36), 0.22, 0.2, sem=12.0)
canto(m, (0, 0, -0.02), (0.68, 0.24, 0.07), sem=13.0, musgo=0.2, rugoso=0.08, facetas=0.8)
m.objeto("puerta", ao=0.75, alcance=0.35, lejos=0)

m = Figura()  # hoja: gira sobre el origen
for k in range(4):
    x = 0.02 + (k + 0.5) * 0.3
    viga(m, (x, 0, 0.07), (x, 0, 1.93), 0.075, 0.292, sem=30.0 + k, claro=VIEJA * (0.95 + 0.1 * (k % 2)), oscuro=VIEJA2, arriba=(1, 0, 0), forma=0.16)
for z in (0.42, 1.58):
    m.bloque((0.58, 0, z), (0.58, 0.052, 0.045), HIERRO, forma=0.2, brillo=0.7)
    for k in range(4):
        for s in (-1, 1):
            m.esfera((0.17 + k * 0.3, s * 0.055, z), (0.024, 0.014, 0.024), HIERRO * 1.5, n=6, m=10, brillo=0.9)
for s in (-1, 1):
    m.aro((1.08, s * 0.085, 1.0), 0.055, 0.012, 0.013, ORO, brillo=1.0, seg=20)
    m.esfera((1.08, s * 0.055, 1.02), (0.04, 0.02, 0.04), ORO, n=8, m=12, brillo=1.0)
m.objeto("hoja", ao=0.5, alcance=0.2, lejos=0)

m = Figura()  # empalizada
for k in range(6):
    x = -0.84 + k * 0.336
    h, lean = rng.uniform(1.2, 1.5), rng.uniform(-0.05, 0.05)
    tronco(m, (x, 0, -0.12), (x + lean * 0.8, 0.02 * (-1) ** k, h - 0.28), 0.115, sem=40.0 + k)
    a = np.linspace(0, 1, 6)
    m.tubo([(x + lean * (0.8 + 0.2 * v), 0.02 * (-1) ** k, h - 0.3 + 0.34 * v) for v in a], 0.112 * (1 - a) + 0.004, rgb("#d9b483"), seg=14, redondo=False)
for z, y in ((0.45, 0.13), (0.95, 0.12)):
    tronco(m, (-1.0, y, z), (1.0, y, z + 0.03), 0.05, sem=50 + z, corteza=VIEJA, corteza2=VIEJA2)
    for k in range(6):
        for j in range(2):
            m.aro((-0.84 + k * 0.336, 0.05, z - 0.02 + j * 0.035), 0.14, 0.16, 0.017, CUERDA * (0.8 + 0.2 * (j % 2)), seg=12)
m.objeto("estacas", ao=0.7, alcance=0.25, lejos=0)

m = Figura()  # antorcha de pie
for k in range(6):
    a = k * TAU / 6
    canto(m, (0.13 * np.cos(a), 0.13 * np.sin(a), 0.04), (0.09, 0.075, 0.075), sem=60.0 + k, n=10, seg=14)
tronco(m, (0, 0, -0.05), (0.02, 0, 1.42), 0.045, sem=66.0)
for k in range(5):
    a = k * TAU / 5
    d = np.array([np.cos(a), np.sin(a), 0])
    m.tubo([d * 0.04 + [0.02, 0, 1.3], d * 0.12 + [0.02, 0, 1.4], d * 0.14 + [0.02, 0, 1.56], d * 0.19 + [0.02, 0, 1.63]], 0.012, HIERRO, seg=8, brillo=0.7)
m.aro((0.02, 0, 1.47), 0.13, 0.13, 0.014, HIERRO, brillo=0.7)
for k in range(9):
    a = k * 2.4
    m.esfera((0.02 + 0.06 * np.cos(a), 0.06 * np.sin(a), 1.44 + 0.015 * (k % 3)), (0.06, 0.05, 0.06), mezcla(rgb("#2a1510")[None], rgb("#ff7a22")[None] * 3, [(k % 3) / 2])[0], n=8, m=10)
m.objeto("antorcha", ao=0.5, alcance=0.2, lejos=0)

m = Figura()  # taller: banco con herramientas y yunque
for x in (-0.33, 0.27):
    for y in (-0.62, 0.62):
        viga(m, (x, y, 0), (x, y, 0.76), 0.12, 0.12, sem=70 + x + y, arriba=(1, 0, 0))
    viga(m, (x, -0.68, 0.24), (x, 0.68, 0.24), 0.09, 0.09, sem=72 + x)
for k in range(3):
    x = -0.27 + k * 0.24
    viga(m, (x, -0.82, 0.8), (x, 0.82, 0.8), 0.232, 0.1, sem=74.0 + k, claro=ROBLE * (0.9 + 0.1 * k))
viga(m, (-0.4, -0.74, 0.85), (-0.4, -0.74, 1.62), 0.09, 0.09, sem=77.0, arriba=(1, 0, 0))
viga(m, (-0.4, 0.74, 0.85), (-0.4, 0.74, 1.62), 0.09, 0.09, sem=78.0, arriba=(1, 0, 0))
viga(m, (-0.4, -0.82, 1.52), (-0.4, 0.82, 1.52), 0.07, 0.16, sem=79.0)
for y, largo in ((-0.45, 0.42), (-0.2, 0.34), (0.1, 0.46), (0.4, 0.36)):  # herramientas colgadas
    m.tubo([(-0.34, y, 1.5), (-0.34, y, 1.5 - largo * 0.6)], 0.018, VIEJA, seg=8)
    m.bloque((-0.34, y, 1.5 - largo * 0.72), (0.02, 0.07 if largo > 0.4 else 0.035, 0.09), HIERRO * 1.5, forma=0.4, brillo=0.9, n=10, m=14)
m.bloque((0.05, 0.42, 0.93), (0.1, 0.17, 0.05), HIERRO, forma=0.35, brillo=0.8)  # yunque
m.bloque((0.05, 0.42, 0.87), (0.07, 0.09, 0.04), HIERRO, forma=0.4, brillo=0.7)
m.tubo([(0.05, 0.56, 0.94), (0.05, 0.68, 0.955), (0.05, 0.76, 0.965)], [0.045, 0.03, 0.008], HIERRO, seg=12, brillo=0.8)
m.tubo([(0.12, 0.05, 0.875), (-0.12, 0.2, 0.875)], 0.017, VIEJA, seg=8)  # martillo
m.bloque((0.13, 0.04, 0.885), (0.035, 0.07, 0.035), HIERRO * 1.4, forma=0.3, brillo=0.9, ejes=([0.85, -0.53, 0], [0.53, 0.85, 0], [0, 0, 1]))
viga(m, (0.1, -0.62, 0.875), (-0.1, -0.2, 0.875), 0.13, 0.04, sem=81.0, claro=rgb("#d9b483"))
for k in range(9):  # virutas
    a, r = rng.uniform(0, TAU), rng.uniform(0.02, 0.2)
    m.aro((0.05 + r * np.cos(a) * 0.6, -0.42 + r * np.sin(a), 0.862), 0.018, 0.018, 0.006, rgb("#e6c48e"), seg=10)
tronco(m, (-0.1, -0.5, 0.36), (-0.05, 0.5, 0.36), 0.09, sem=83.0)
tronco(m, (0.1, -0.48, 0.35), (0.12, 0.46, 0.35), 0.08, sem=84.0)
m.objeto("taller", ao=0.75, alcance=0.4, lejos=0)

m = Figura()  # hoguera con olla
for k in range(10):
    a = k * TAU / 10
    canto(m, (0.47 * np.cos(a), 0.47 * np.sin(a), 0.07), (0.15, 0.12, 0.13), sem=90.0 + k, n=12, seg=18, musgo=0.1, oscuro=rgb("#4a423a"))
for k in range(5):
    a = k * TAU / 5 + 0.3
    tronco(m, (0.36 * np.cos(a), 0.36 * np.sin(a), 0.05), (0.05 * np.cos(a), 0.05 * np.sin(a), 0.28), 0.05, sem=100.0 + k, corteza=rgb("#3a2a20"), corteza2=rgb("#15100d"), testa=rgb("#ff7a22") * 1.6)
for k in range(14):
    a, r = rng.uniform(0, TAU), 0.3 * np.sqrt(rng.random())
    m.esfera((r * np.cos(a), r * np.sin(a), 0.03), (0.06, 0.05, 0.04), mezcla(rgb("#241410")[None], rgb("#ff6a18")[None] * 2.6, [rng.random()])[0], n=6, m=8)
for k in range(3):
    a = k * TAU / 3 + 0.5
    m.tubo([(0.56 * np.cos(a), 0.56 * np.sin(a), 0.0), (0.02 * np.cos(a), 0.02 * np.sin(a), 1.32)], 0.026, HIERRO, seg=10, brillo=0.6)
m.tubo([(0, 0, 1.3), (0, 0, 0.98)], 0.012, HIERRO * 1.4, seg=8, brillo=0.8)
m.torno([(0.88, 0.20, 0.20), (0.9, 0.235, 0.235), (0.86, 0.215, 0.215), (0.74, 0.25, 0.25), (0.62, 0.2, 0.2), (0.56, 0.05, 0.05)], lambda t, a, P: mezcla(lleno(HIERRO * 0.7, P), lleno(HIERRO * 1.5, P), suave(0.6, 0.92, P[..., 2])), seg=30, anillos=20, brillo=0.55)
m.esfera((0, 0, 0.885), (0.2, 0.2, 0.02), rgb("#9a5a2c"), n=8, m=24, brillo=0.3)
m.tubo([(0.22 * np.cos(q), 0, 0.88 + 0.13 * np.sin(q)) for q in np.linspace(0, np.pi, 12)], 0.011, HIERRO * 1.4, seg=8, brillo=0.8)
m.objeto("hoguera", ao=0.7, alcance=0.35, lejos=0)


def arcon(nombre, k, claro, oscuro, metal, brillo, joyas=False):
    """Arcón de tapa curva; se abre hacia +X."""
    m = Figura()
    a, b, h = 0.36 * k, 0.58 * k, 0.42 * k
    for j in range(3):
        z = 0.07 + (j + 0.5) * (h / 3)
        for s in (-1, 1):
            viga(m, (s * a, -b, z), (s * a, b, z), 0.07, h / 3 - 0.006, sem=110 + j + s, claro=claro, oscuro=oscuro)
            viga(m, (-a, s * b, z), (a, s * b, z), 0.07, h / 3 - 0.006, sem=114 + j + s, claro=claro, oscuro=oscuro)
    m.bloque((0, 0, 0.09), (a, b, 0.05), oscuro, forma=0.2)
    n = 7
    for j in range(n):  # duelas de la tapa
        q = np.pi * (j + 0.5) / n
        c = np.array([np.cos(q) * a * 1.02, 0, 0.09 + h + np.sin(q) * a * 0.62])
        nrm = np.array([np.cos(q) * 0.62, 0, np.sin(q)])
        viga(m, c - [0, b * 1.04, 0], c + [0, b * 1.04, 0], a * 0.47, 0.06, sem=120.0 + j, claro=claro * (0.92 + 0.12 * (j % 2)), oscuro=oscuro, arriba=nrm)
    for s in (-1, 1):  # testeros de la tapa
        q = np.linspace(0, np.pi, 14)
        r = np.linspace(0, 1, 5)
        P = np.stack([np.outer(r, np.cos(q)) * a, np.full((5, 14), s * b * 0.98), 0.09 + h + np.outer(r, np.sin(q)) * a * 0.62], -1)
        m.lamina(P, 0.025, oscuro * 1.4, reves=1.0)
    for y in (-b * 0.62, b * 0.62):  # herrajes
        q = np.linspace(0, np.pi, 16)
        x, z = np.cos(q) * a * 1.1, 0.09 + h + np.sin(q) * a * 0.72
        linea = np.concatenate([[[a * 1.13, 0.06]], np.stack([x, z], 1), [[-a * 1.13, 0.06]]])
        P = np.stack([np.stack([linea[:, 0], np.full(len(linea), y + w), linea[:, 1]], 1) for w in (-0.05, 0.0, 0.05)], 1)
        m.lamina(P, 0.014, metal, brillo=brillo)
        for j in (2, 5, 8, 11, 14):
            m.esfera((linea[j, 0], y, linea[j, 1]), 0.024, metal * 1.3, n=8, m=10, brillo=brillo)
    m.bloque((a * 1.14, 0, 0.09 + h * 0.92), (0.03, 0.09, 0.11), metal * 1.2, forma=0.35, brillo=brillo)
    m.esfera((a * 1.2, 0, 0.09 + h * 0.9), (0.02, 0.022, 0.03), rgb("#120c0a"), n=8, m=10)
    if joyas:
        for s in (-1, 1):
            m.esfera((a * 1.12, s * b * 0.32, 0.3 * k), (0.04, 0.07, 0.07), rgb("#a3221c") * 1.4, n=12, m=16, brillo=0.9)
            for q in range(4):
                m.esfera((s * a, (1 if q < 2 else -1) * b, 0.04), 0.06, metal, n=8, m=12, brillo=brillo)
    m.objeto(nombre, ao=0.7, alcance=0.3, lejos=0)


arcon("cofre", 1.0, ROBLE, ROBLE2, HIERRO, 0.7)
arcon("arca", 1.18, rgb("#7a2f22"), rgb("#3a1512"), ORO, 1.0, joyas=True)

m = Figura()  # cama: bastidor, colchón, manta y almohada; la cabecera en -X
for y in (-0.52, 0.52):
    viga(m, (-0.92, y, 0.24), (0.92, y, 0.24), 0.09, 0.16, sem=130 + y)
for x, h in ((-0.93, 0.86), (0.93, 0.5)):
    for y in (-0.53, 0.53):
        viga(m, (x, y, 0), (x, y, h), 0.11, 0.11, sem=132 + x + y, arriba=(1, 0, 0))
        m.esfera((x, y, h + 0.04), 0.07, ROBLE, n=10, m=14)
    viga(m, (x, -0.52, h - 0.14), (x, 0.52, h - 0.14), 0.07, 0.2, sem=136 + x)
m.bloque((0, 0, 0.35), (0.88, 0.48, 0.12), rgb("#d9cdb0"), forma=0.25, n=16, m=28)
u, v = np.meshgrid(np.linspace(-0.32, 0.9, 40), np.linspace(-1, 1, 36), indexing="ij")
Q = np.stack([u, v, 0 * u], -1)
cae = suave(0.82, 1.0, np.abs(v))
P = np.stack([u, v * 0.56 - np.sign(v) * cae * 0.02, 0.49 - 0.2 * cae + 0.02 * ruido(Q, 2.6, 2) + 0.012 * np.sin(u * 9 + v * 2)], -1)
franja = suave(0.03, 0.02, np.abs(np.abs(u - 0.29) - 0.45)) + suave(0.012, 0.006, np.abs(np.abs(u - 0.29) - 0.38))
C = mezcla(mezcla(lleno(rgb("#8a2a20"), P), lleno(rgb("#b5402c"), P), suave(-0.3, 0.3, ruido(Q, 5, 2))), lleno(rgb("#e0b660"), P), np.clip(franja, 0, 1))
m.lamina(P, 0.022, C)
m.bloque((-0.62, 0, 0.52), (0.2, 0.36, 0.09), rgb("#efe6d0"), forma=0.6, n=16, m=26)
m.objeto("cama", ao=0.7, alcance=0.3, lejos=0)
