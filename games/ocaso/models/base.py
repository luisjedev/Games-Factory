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


def arcon(nombre, k, claro, oscuro, metal, brillo, joyas=False, abierto=False, parte=None):
    """Arcón de tapa curva; se abre hacia +X. `parte`: solo "base" o solo "tapa", esta con la bisagra en el origen."""
    m = Figura()
    a, b, h = 0.36 * k, 0.58 * k, 0.42 * k
    suelto = m.rejilla

    def vuelca(P, *r, **o):  # la tapa gira sobre la bisagra de atrás
        x, z, q = P[..., 0] + a, P[..., 2] - 0.09 - h, 1.85
        suelto(np.stack([x * np.cos(q) - z * np.sin(q) - a, P[..., 1], x * np.sin(q) + z * np.cos(q) + 0.09 + h], -1), *r, **o)
    for j in range(3):
        z = 0.07 + (j + 0.5) * (h / 3)
        for s in (-1, 1):
            viga(m, (s * a, -b, z), (s * a, b, z), 0.07, h / 3 - 0.006, sem=110 + j + s, claro=claro, oscuro=oscuro)
            viga(m, (-a, s * b, z), (a, s * b, z), 0.07, h / 3 - 0.006, sem=114 + j + s, claro=claro, oscuro=oscuro)
    m.bloque((0, 0, 0.09), (a, b, 0.05), oscuro, forma=0.2)
    nada = lambda *r, **o: None
    if abierto:
        m.rejilla = vuelca
    elif parte == "base":
        m.rejilla = nada
    elif parte == "tapa":
        m = Figura()
        suelto = m.rejilla
        m.rejilla = lambda P, *r, **o: suelto(P + np.array([a, 0, -0.09 - h]), *r, **o)
    abierto = abierto or parte is not None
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
        linea = np.stack([x, z], 1) if abierto else np.concatenate([[[a * 1.13, 0.06]], np.stack([x, z], 1), [[-a * 1.13, 0.06]]])
        P = np.stack([np.stack([linea[:, 0], np.full(len(linea), y + w), linea[:, 1]], 1) for w in (-0.05, 0.0, 0.05)], 1)
        m.lamina(P, 0.014, metal, brillo=brillo)
        for j in (2, 5, 8, 11, 14):
            m.esfera((linea[j, 0], y, linea[j, 1]), 0.024, metal * 1.3, n=8, m=10, brillo=brillo)
    if parte == "tapa":
        m.objeto(nombre, ao=0.7, alcance=0.3, lejos=0)
        return
    m.rejilla = suelto
    if abierto:
        for y in (-b * 0.62, b * 0.62):
            m.bloque((a * 1.12, y, 0.09 + h / 2), (0.016, 0.05, h / 2 + 0.03), metal, forma=0.2, brillo=brillo)
    m.bloque((a * 1.14, 0, 0.09 + h * 0.92), (0.03, 0.09, 0.11), metal * 1.2, forma=0.35, brillo=brillo)
    m.esfera((a * 1.2, 0, 0.09 + h * 0.9), (0.02, 0.022, 0.03), rgb("#120c0a"), n=8, m=10)
    if joyas:
        for s in (-1, 1):
            m.esfera((a * 1.12, s * b * 0.32, 0.3 * k), (0.04, 0.07, 0.07), rgb("#a3221c") * 1.4, n=12, m=16, brillo=0.9)
            for q in range(4):
                m.esfera((s * a, (1 if q < 2 else -1) * b, 0.04), 0.06, metal, n=8, m=12, brillo=brillo)
    m.objeto(nombre, ao=0.7, alcance=0.3, lejos=0)


arcon("cofre", 1.0, ROBLE, ROBLE2, HIERRO, 0.7)
for parte in ("base", "tapa"):
    arcon(f"cofre_{parte}", 1.0, ROBLE, ROBLE2, HIERRO, 0.7, parte=parte)
arcon("arca", 1.18, rgb("#7a2f22"), rgb("#3a1512"), ORO, 1.0, joyas=True)
arcon("arca_abierta", 1.18, rgb("#7a2f22"), rgb("#3a1512"), ORO, 1.0, joyas=True, abierto=True)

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

PIEDRA, PIEDRA2 = rgb("#c4b49a"), rgb("#7a6d5e")
MORTERO = rgb("#4c433a")


def sillares(m, x0, x1, z0, z1, g, alto, sem, ancho=(0.42, 0.62)):
    """Hiladas de sillares almohadillados, a matajunta, sobre un alma de mortero."""
    m.bloque(((x0 + x1) / 2, 0, (z0 + z1) / 2), ((x1 - x0) / 2 - 0.01, g * 0.8, (z1 - z0) / 2 - 0.01), MORTERO, forma=0.12)
    filas = round((z1 - z0) / alto)
    h = (z1 - z0) / filas
    for f in range(filas):
        x = x0
        primero = rng.uniform(*ancho) * (0.55 if f % 2 else 1.0)
        while x < x1 - 0.02:
            w = primero or rng.uniform(*ancho)
            primero = 0
            if x1 - x - w < 0.2:
                w = x1 - x
            tono = rng.uniform(0, 1)
            m.bloque((x + w / 2, rng.uniform(-0.008, 0.008), z0 + (f + 0.5) * h), (w / 2 - 0.007, g, h / 2 - 0.007),
                     (PIEDRA * (0.78 + 0.3 * tono)) * [1, 0.985 + 0.02 * tono, 0.96 + 0.05 * tono], forma=0.24, n=12, m=22)
            x += w


m = Figura()  # muro de piedra
sillares(m, -0.97, 0.97, 0.0, 2.24, 0.17, 0.32, 1)
for x in (-0.66, 0.0, 0.66):  # albardilla
    m.bloque((x, 0, 2.31), (0.325, 0.215, 0.075), PIEDRA * (0.92 + 0.1 * abs(x)), forma=0.2, n=12, m=22)
for k in range(5):  # hiedra seca al pie
    canto(m, (-0.8 + k * 0.4, 0.17 * (-1) ** k, 0.03), (0.09, 0.07, 0.06), sem=200.0 + k, n=10, seg=14)
m.objeto("sillar", ao=0.8, alcance=0.3, lejos=0)

m = Figura()  # pilar de esquina
for k in range(7):
    w = 0.2 if k % 2 else 0.215
    m.bloque((0, 0, 0.18 + k * 0.335), (w, w, 0.16), PIEDRA * rng.uniform(0.85, 1.08), forma=0.2, n=12, m=22)
m.bloque((0, 0, 2.47), (0.26, 0.26, 0.09), PIEDRA * 1.05, forma=0.2, n=12, m=22)
m.bloque((0, 0, 2.6), (0.15, 0.15, 0.06), PIEDRA, forma=0.35, n=12, m=22)
m.objeto("pilar", ao=0.6, alcance=0.25, lejos=0)

m = Figura()  # escorpión: trípode
viga(m, (0, 0, 0.1), (0, 0, 0.98), 0.17, 0.17, sem=210.0, arriba=(1, 0, 0))
for k in range(4):
    a = k * TAU / 4 + TAU / 8
    d = np.array([np.cos(a), np.sin(a), 0])
    viga(m, d * 0.05 + [0, 0, 0.1], d * 0.62 + [0, 0, 0.06], 0.13, 0.12, sem=211.0 + k)
    viga(m, d * 0.5 + [0, 0, 0.1], d * 0.07 + [0, 0, 0.66], 0.08, 0.08, sem=215.0 + k)
    m.esfera(d * 0.62 + [0, 0, 0.07], (0.075, 0.075, 0.075), HIERRO, n=8, m=12, brillo=0.7)
m.aro((0, 0, 0.93), 0.1, 0.1, 0.022, HIERRO, brillo=0.8)
m.aro((0, 0, 0.7), 0.1, 0.1, 0.016, HIERRO, brillo=0.8)
m.objeto("escorpion", ao=0.7, alcance=0.3, lejos=0)

m = Figura()  # escorpión: cabeza giratoria, apunta a +X con el eje en el origen
viga(m, (-0.72, 0, 0.1), (0.62, 0, 0.1), 0.15, 0.12, sem=220.0)
m.bloque((0, 0, 0.02), (0.11, 0.11, 0.05), HIERRO, forma=0.3, brillo=0.8)
for z in (-0.1, 0.36):
    viga(m, (0.42, -0.4, z), (0.42, 0.4, z), 0.16, 0.055, sem=222.0 + z)
    for s in (-1, 1):
        m.torno([(z - 0.045, 0.078, 0.078), (z, 0.092, 0.092), (z + 0.045, 0.078, 0.078)], lambda t, a, P: lleno(ORO, P), centro=(0.42, s * 0.28), seg=18, anillos=6, brillo=1.0)
for s in (-1, 1):
    for y in (0.17, 0.38):
        viga(m, (0.42, s * y, -0.1), (0.42, s * y, 0.36), 0.05, 0.13, sem=224.0 + s + y, arriba=(1, 0, 0))
    for k in range(6):  # haz de tendón retorcido
        a = k * TAU / 6
        m.tubo([(0.42 + 0.038 * np.cos(a + t * 2.2), s * 0.28 + 0.038 * np.sin(a + t * 2.2), -0.08 + 0.42 * t) for t in np.linspace(0, 1, 8)], 0.02, CUERDA * (0.8 + 0.25 * (k % 2)), seg=8)
    brazo = [(0.42, s * 0.28, 0.13), (0.4, s * 0.5, 0.13), (0.3, s * 0.72, 0.13), (0.16, s * 0.86, 0.13)]
    m.tubo(brazo, [0.045, 0.042, 0.034, 0.022], VIEJA, seg=12)
    m.tubo([(0.16, s * 0.85, 0.13), (-0.36, 0, 0.19)], 0.009, rgb("#eadcb8"), seg=6)
    m.aro((0.32, s * 0.68, 0.13), 0.045, 0.045, 0.012, CUERDA, seg=12)
m.tubo([(-0.4, 0, 0.19), (0.72, 0, 0.19)], 0.017, rgb("#d9b483"), seg=8)  # el dardo
m.tubo([(0.7, 0, 0.19), (0.76, 0, 0.19), (0.92, 0, 0.19)], [0.02, 0.042, 0.003], HIERRO * 1.8, seg=10, brillo=1.0)
for a in (0.5, 2.6, 4.7):
    m.lamina(np.array([[[-0.36, 0.02 * np.cos(a), 0.19 + 0.02 * np.sin(a)], [-0.2, 0.02 * np.cos(a), 0.19 + 0.02 * np.sin(a)]], [[-0.4, 0.075 * np.cos(a), 0.19 + 0.075 * np.sin(a)], [-0.26, 0.075 * np.cos(a), 0.19 + 0.075 * np.sin(a)]]]), 0.006, rgb("#b5402c"))
m.tubo([(-0.62, -0.24, 0.1), (-0.62, 0.24, 0.1)], 0.025, HIERRO, seg=10, brillo=0.7)  # torno
for s in (-1, 1):
    for q in range(4):
        a = q * TAU / 4
        m.tubo([(-0.62, s * 0.22, 0.1), (-0.62 + 0.15 * np.cos(a), s * 0.22, 0.1 + 0.15 * np.sin(a))], 0.013, VIEJA, seg=8)
m.objeto("escorpion_alto", ao=0.6, alcance=0.25, lejos=0)

m = Figura()  # huerto: bancal con surcos
for s in (-1, 1):
    for z in (0.09, 0.24):
        viga(m, (-0.9, s * 0.86, z), (0.9, s * 0.86, z), 0.08, 0.15, sem=230.0 + s + z)
        viga(m, (s * 0.86, -0.9, z), (s * 0.86, 0.9, z), 0.08, 0.15, sem=234.0 + s + z)
    for t in (-1, 1):
        viga(m, (s * 0.86, t * 0.86, 0), (s * 0.86, t * 0.86, 0.4), 0.13, 0.13, sem=238.0 + s + 2 * t, arriba=(1, 0, 0))
u, v = np.meshgrid(np.linspace(-0.83, 0.83, 44), np.linspace(-0.83, 0.83, 44), indexing="ij")
Q = np.stack([u, v, 0 * u], -1)
z = 0.24 + 0.045 * np.cos(v * TAU / 0.55) + 0.025 * ruido(Q, 9, 3)
m.rejilla(np.stack([u, v, z], -1), mezcla(lleno(rgb("#2e1d13"), Q), lleno(rgb("#6b4629"), Q), suave(0.18, 0.31, z)), 0.0, 0.0)
m.objeto("huerto", ao=0.6, alcance=0.2, lejos=0)

m = Figura()  # lo que crece en él: coles en los lados e higuera enana en medio
for y in (-0.55, 0.55):
    for i, x in enumerate((-0.55, 0.0, 0.55)):
        for vuelta, (cuantas, largo, alza) in enumerate(((7, 0.27, 0.35), (6, 0.2, 0.8), (4, 0.12, 1.6))):
            for k in range(cuantas):
                a = k * TAU / cuantas + vuelta * 0.5 + i
                d = np.array([np.cos(a), np.sin(a), alza])
                c = rgb("#4f8a3a") * (0.75 + 0.35 * vuelta) * rng.uniform(0.9, 1.1)
                m.mechon((x + 0.03 * np.cos(a), y + 0.03 * np.sin(a), 0.27), d / np.linalg.norm(d), largo, 0.1, c, punta=c * 1.35, cae=0.35, plano=0.2)
for x in (-0.3, 0.32):
    m.tubo([(x, 0, 0.24), (x + 0.03, 0.02, 0.5), (x, -0.02, 0.74)], [0.03, 0.024, 0.012], VIEJA, seg=8)
    for k in range(22):
        a, h = k * 2.4, 0.4 + 0.42 * (k / 22)
        d = np.array([np.cos(a), np.sin(a), 0.25 + 0.9 * (k / 22)])
        c = rgb("#5f8f34") * rng.uniform(0.75, 1.2)
        m.mechon((x, 0, h), d / np.linalg.norm(d), 0.24, 0.12, c, punta=c * 1.3, cae=0.4, plano=0.2)
    for k in range(6):
        a = k * TAU / 6 + 0.4
        m.esfera((x + 0.19 * np.cos(a), 0.19 * np.sin(a), 0.5 + 0.07 * (k % 3)), (0.045, 0.045, 0.055), rgb("#6a2f58") * 1.3, n=8, m=12, brillo=0.2)
m.objeto("cosecha", ao=0.5, alcance=0.2, lejos=0)

m = Figura()  # estandarte de la legión
for k in range(5):
    a = k * TAU / 5
    canto(m, (0.13 * np.cos(a), 0.13 * np.sin(a), 0.04), (0.09, 0.08, 0.08), sem=250.0 + k, n=10, seg=14)
m.tubo([(0, 0, 0), (0, 0, 2.5)], 0.032, VIEJA, seg=12)
m.tubo([(0.03, -0.42, 2.2), (0.03, 0.42, 2.2)], 0.024, ORO, seg=10, brillo=1.0)
for s in (-1, 1):
    m.esfera((0.03, s * 0.44, 2.2), 0.04, ORO, n=10, m=14, brillo=1.0)
u, v = np.meshgrid(np.linspace(-0.36, 0.36, 34), np.linspace(0, 1, 40), indexing="ij")
P = np.stack([0.06 + 0.035 * np.sin(u * 13) * (0.3 + v) + 0.05 * v * v, u * (1 - 0.05 * v), 2.18 - 1.05 * v * (1 - 0.05 * np.cos(u * 26))], -1)
borde = suave(0.05, 0.035, 0.36 - np.abs(u)) + suave(0.93, 0.95, v)
r = np.hypot(u, (v - 0.42) * 1.05)
laurel = suave(0.035, 0.02, np.abs(r - 0.2)) * (0.55 + 0.45 * np.sign(np.sin(np.arctan2(u, v - 0.42) * 14))) * (np.abs(np.arctan2(u, -(v - 0.42))) > 0.4)
barras = suave(0.022, 0.014, np.abs(np.abs(u) - 0.05)) * (np.abs(v - 0.42) < 0.09) + suave(0.022, 0.014, np.abs(np.abs(v - 0.42) - 0.09)) * (np.abs(u) < 0.1)
C = mezcla(mezcla(lleno(rgb("#7a1a14"), P), lleno(rgb("#b3281c"), P), suave(-1, 1, np.sin(u * 13))), lleno(rgb("#e3b04c"), P), np.clip(borde + laurel + barras, 0, 1))
m.lamina(P, 0.014, C)
m.bloque((0, 0, 2.5), (0.05, 0.13, 0.035), ORO, forma=0.3, brillo=1.0)  # peana y águila
m.esfera((0, 0, 2.64), (0.05, 0.055, 0.1), ORO, n=12, m=16, brillo=1.0)
m.esfera((0.03, 0, 2.77), (0.042, 0.034, 0.04), ORO, n=10, m=14, brillo=1.0)
m.tubo([(0.06, 0, 2.775), (0.1, 0, 2.765), (0.115, 0, 2.74)], [0.016, 0.011, 0.002], ORO, seg=8, brillo=1.0)
for s in (-1, 1):
    for k in range(5):
        d = np.array([-0.1, s * (0.95 - 0.13 * k), 0.75 - 0.32 * k])
        m.mechon((0, s * 0.03, 2.68 - 0.02 * k), d / np.linalg.norm(d), 0.3 - 0.03 * k, 0.05, ORO * (0.85 + 0.08 * k), cae=0.1, plano=0.35)
m.objeto("estandarte", ao=0.6, alcance=0.2, lejos=0)

m = Figura()  # mesa puesta, con dos bancos
for y in (-0.52, 0.52):
    for s in (-1, 1):
        viga(m, (s * 0.27, y, 0), (-s * 0.27, y, 0.66), 0.09, 0.07, sem=300 + y + s, arriba=(0, 1, 0))
viga(m, (0, -0.55, 0.33), (0, 0.55, 0.33), 0.07, 0.07, sem=302.0)
for k in range(3):
    viga(m, (-0.23 + k * 0.23, -0.82, 0.7), (-0.23 + k * 0.23, 0.82, 0.7), 0.222, 0.08, sem=304.0 + k, claro=ROBLE * (0.92 + 0.08 * k))
for s in (-1, 1):
    viga(m, (s * 0.66, -0.7, 0.38), (s * 0.66, 0.7, 0.38), 0.25, 0.07, sem=308.0 + s)
    for y in (-0.52, 0.52):
        viga(m, (s * 0.66, y, 0), (s * 0.66, y, 0.35), 0.2, 0.08, sem=310.0 + s + y, arriba=(1, 0, 0))
u, v = np.meshgrid(np.linspace(-0.3, 0.3, 24), np.linspace(-0.47, 0.47, 60), indexing="ij")  # camino de mesa, cae por los lados
P = np.stack([np.clip(v, -0.36, 0.36) + 0.0 * u, u, 0.752 - np.maximum(0, np.abs(v) - 0.36) * 1.6 + 0.004 * np.sin(u * 30)], -1)
P[..., 0] += np.sign(v) * np.minimum(0.02, np.maximum(0, np.abs(v) - 0.36))
franja = suave(0.03, 0.02, np.abs(np.abs(u) - 0.23)) + suave(0.41, 0.43, np.abs(v))
m.lamina(P, 0.01, mezcla(lleno(rgb("#a5291d"), P), lleno(rgb("#e3b04c"), P), np.clip(franja, 0, 1)))
barro = lambda t, a, P: mezcla(lleno(rgb("#a8522c"), P), lleno(rgb("#cf7f4c"), P), suave(-0.3, 0.3, ruido(P * [1, 1, 5], 6, 2)))
m.torno([(1.0, 0.03, 0.03), (1.08, 0.055, 0.055), (1.06, 0.05, 0.05), (0.99, 0.035, 0.035), (0.92, 0.085, 0.085), (0.84, 0.09, 0.09), (0.77, 0.055, 0.055), (0.76, 0.06, 0.06)], barro, centro=(0.02, 0.0), seg=28, anillos=28)
for y, x in ((-0.5, 0.05), (0.46, -0.12)):  # hogazas con cortes
    m.esfera((x, y, 0.79), (0.12, 0.13, 0.07), lambda D: mezcla(lleno(rgb("#b9763a"), D), lleno(rgb("#efcf96"), D), suave(0.75, 0.95, np.abs(np.sin(D[..., 1] * 6))) * suave(0.2, 0.6, D[..., 2])), n=20, m=30)
m.torno([(0.8, 0.12, 0.12), (0.815, 0.145, 0.145), (0.79, 0.145, 0.145), (0.75, 0.07, 0.07), (0.74, 0.07, 0.07)], barro, centro=(0.12, 0.5), seg=28, anillos=16)
for k in range(6):  # higos
    a = k * TAU / 5
    q = 0.07 if k < 5 else 0
    m.esfera((0.12 + q * np.cos(a), 0.5 + q * np.sin(a), 0.82 + (0.03 if k == 5 else 0)), 0.045, rgb("#5d3059"), n=12, m=16, brillo=0.4)
for x, y in ((-0.22, -0.2), (0.24, 0.22), (0.24, -0.24)):  # vasos
    m.torno([(0.84, 0.03, 0.03), (0.845, 0.042, 0.042), (0.8, 0.04, 0.04), (0.755, 0.026, 0.026), (0.745, 0.034, 0.034)], barro, centro=(x, y), seg=18, anillos=12)
m.objeto("mesa", ao=0.6, alcance=0.2, lejos=0)

BARRO, BARRO2 = rgb("#b06a44"), rgb("#5e3523")
m = Figura()  # horno de fundición: torre de barro sobre piedra, con la boca hacia +X
for k in range(13):
    a = k * TAU / 13
    if abs(np.angle(np.exp(1j * a))) > 0.45:
        canto(m, (0.62 * np.cos(a), 0.62 * np.sin(a), 0.09), (0.2, 0.17, 0.17), sem=300.0 + k, n=14, seg=20, musgo=0.1)


def barro(t, a, P):
    c = mezcla(lleno(BARRO2, P), lleno(BARRO, P), suave(-0.35, 0.35, ruido(P, 5, 3)))
    c = mezcla(c, lleno(rgb("#231713"), P), 0.85 * suave(1.25, 1.75, P[..., 2] + 0.12 * ruido(P, 6, 2)))
    return mezcla(c, lleno(rgb("#231713"), P), 0.8 * suave(0.62, 0.3, np.hypot(P[..., 1] / 1.0, P[..., 2] - 0.45)) * (P[..., 0] > 0.2))


m.torno([(1.2, 0.05, 0.05), (1.3, 0.15, 0.15), (1.7, 0.19, 0.19), (1.76, 0.235, 0.235), (1.7, 0.28, 0.28), (1.5, 0.29, 0.29), (1.15, 0.38, 0.38), (0.75, 0.53, 0.53), (0.4, 0.6, 0.6), (0.0, 0.63, 0.63)], barro, seg=54, anillos=50, brillo=0.12)
for z, r in ((1.42, 0.325), (0.98, 0.465)):  # aros de hierro
    m.tubo([(r * np.cos(q), r * np.sin(q), z) for q in np.linspace(0, TAU, 40)], 0.022, HIERRO, seg=8, brillo=0.7)
m.esfera((0.5, 0, 0.32), (0.17, 0.2, 0.27), rgb("#140b08"), n=16, m=22, brillo=0.05)
for k in range(12):  # brasas
    m.esfera((rng.uniform(0.56, 0.74), rng.uniform(-0.15, 0.15), 0.06 + rng.uniform(0, 0.05)), (0.05, 0.045, 0.04), mezcla(rgb("#241410")[None], rgb("#ff6a18")[None] * 2.4, [rng.random()])[0], n=8, m=10)
for k in range(7):  # arco de la boca
    q = np.pi * (k + 0.5) / 7
    L = np.array([[1.0, 0, 0], [0, -np.sin(q), np.cos(q)], [0, np.cos(q), np.sin(q)]])
    m.bloque((0.6, 0.29 * np.cos(q), 0.32 + 0.29 * np.sin(q)), (0.13, 0.06, 0.075), PIEDRA * rng.uniform(0.62, 0.85), forma=0.25, ejes=L, n=12, m=20)
for s in (-1, 1):
    m.bloque((0.6, 0.3 * s, 0.17), (0.14, 0.08, 0.16), PIEDRA * rng.uniform(0.62, 0.82), forma=0.22, n=12, m=22)
for k, (y, z) in enumerate(((0.55, 0.05), (0.7, 0.05), (0.62, 0.14))):  # lingotes al lado
    m.bloque((0.45, y, z), (0.15, 0.06, 0.042), mezcla(rgb("#8d929c")[None], rgb("#c9ced6")[None], [k / 2])[0], forma=0.22, brillo=0.95, n=12, m=22)
m.objeto("horno", ao=0.75, alcance=0.35, lejos=0)


m = Figura()  # puesto del mercader: mostrador delante (+X), toldo detrás y mercancía
TELA, TELA2, MORADO = rgb("#efe2c2"), rgb("#b23a26"), rgb("#6b3f86")
for s in (-1, 1):
    tronco(m, (-1.15, 1.2 * s, 0), (-1.15, 1.2 * s, 1.95), 0.05, sem=400.0 + s)
    tronco(m, (-0.15, 1.2 * s, 0), (-0.15, 1.2 * s, 2.45), 0.05, sem=404.0 + s)
v, u = np.meshgrid(np.linspace(0, 1, 26), np.linspace(-1, 1, 57), indexing="ij")
x = -1.42 + 1.4 * v
z = 1.92 + 0.58 * v - 0.13 * np.sin(np.pi * np.clip((v - 0.15) / 0.75, 0, 1)) * (1 - 0.5 * u ** 2)
P = np.stack([x, 1.36 * u, z], -1)
raya = (np.floor((u + 1) * 4.5).astype(int) % 2)[..., None]
m.lamina(P, 0.014, (TELA * (1 - raya) + TELA2 * raya) * (0.93 + 0.08 * ruido(P, 5, 2))[..., None], reves=0.75)
v, u = np.meshgrid(np.linspace(0, 1, 9), np.linspace(-1, 1, 73), indexing="ij")  # faldón con ondas
P = np.stack([-0.02 + 0.03 * np.sin(u * 20) * v, 1.36 * u, 2.5 - v * (0.17 + 0.09 * np.abs(np.sin((u + 1) * 4.5 * np.pi)))], -1)
raya = (np.floor((u + 1) * 4.5).astype(int) % 2)[..., None]
m.lamina(P, 0.012, TELA * (1 - raya) + TELA2 * raya, reves=0.75)
for k in range(3):  # tablero
    viga(m, (0.52 + 0.21 * k, -1.15, 0.84), (0.52 + 0.21 * k, 1.15, 0.84), 0.2, 0.06, sem=410.0 + k)
for s in (-1, 1):
    for x in (0.5, 0.94):
        viga(m, (x, 1.02 * s, 0), (x, 1.02 * s, 0.82), 0.08, 0.08, sem=415.0 + s + x)
v, u = np.meshgrid(np.linspace(0, 1, 20), np.linspace(-1, 1, 60), indexing="ij")  # paño del mostrador
P = np.stack([1.06 + 0.035 * np.sin(u * 17) * v - 0.05 * (1 - v) ** 4, 1.02 * u, 0.885 - 0.68 * v], -1)
orla = suave(0.8, 0.84, v) * suave(0.96, 0.92, v)
m.lamina(P, 0.014, mezcla(mezcla(lleno(MORADO, P), lleno(MORADO * 0.6, P), suave(-0.2, 0.5, ruido(P, 4, 2))), lleno(ORO, P), orla), reves=0.7)
def vasija(x, y, z, e, c):
    m.torno([(z + r[0] * e, r[1] * e, r[1] * e) for r in ((0.5, 0.05), (0.56, 0.1), (0.52, 0.09), (0.44, 0.07), (0.36, 0.15), (0.22, 0.17), (0.08, 0.1), (0.0, 0.07))], lambda t, a, P: mezcla(lleno(c, P), lleno(c * 0.65, P), suave(-0.2, 0.5, ruido(P, 6, 2))), centro=(x, y), seg=26, anillos=26, brillo=0.3)
vasija(0.72, 0.92, 0.87, 0.8, rgb("#b5623a"))
vasija(0.62, 0.62, 0.87, 0.6, rgb("#3f6f78"))
for k in range(3):  # telas enrolladas
    m.tubo([(0.52 + 0.14 * k, -1.02, 0.94), (0.52 + 0.14 * k, -0.62, 0.94)], 0.065, [TELA2, rgb("#d9a441"), rgb("#3f6f78")][k], seg=16, redondo=False)
    m.tubo([(0.52 + 0.14 * k, -1.03, 0.94), (0.52 + 0.14 * k, -0.61, 0.94)], 0.03, TELA, seg=12)
m.bloque((0.8, -0.18, 0.93), (0.17, 0.24, 0.06), ROBLE2, forma=0.15, n=12, m=22)  # bandeja con gemas
for k, c in enumerate(("#ff7a2a", "#8fdcff", "#7dffa6", "#b890ff", "#ff4a5e", "#ffe36a")):
    m.esfera((0.74 + 0.12 * (k % 2), -0.32 + 0.14 * (k // 2), 1.01), (0.045, 0.045, 0.055), rgb(c), n=8, m=10, brillo=0.95)
m.torno([(0.9, 0.02, 0.02), (0.99, 0.17, 0.17), (1.0, 0.18, 0.18), (0.94, 0.12, 0.12), (0.88, 0.08, 0.08)], lambda t, a, P: lleno(ORO, P), centro=(0.72, 0.3), seg=24, anillos=16, brillo=0.8)  # frutero
for k in range(9):
    a, r = k * 2.4, 0.11 * np.sqrt((k % 6) / 6)
    m.esfera((0.72 + r * np.cos(a), 0.3 + r * np.sin(a), 1.02 + 0.06 * (k > 5)), 0.05, [rgb("#6f3a63"), rgb("#c98a2c"), rgb("#8a9c3c")][k % 3], n=10, m=12, brillo=0.4)
for x, y, e, c in ((-0.75, 0.85, 1.0, "#c9ad78"), (-0.45, 1.05, 0.8, "#b3935c"), (-0.95, -0.95, 0.95, "#c9ad78")):  # sacos
    m.esfera((x, y, 0.24 * e), (0.24 * e, 0.22 * e, 0.27 * e), lambda D: mezcla(lleno(rgb(c), D), lleno(rgb(c) * 0.7, D), suave(-0.2, 0.4, ruido(D, 4, 2, x))), n=18, m=26, deforma=lambda D: 1 + 0.08 * ruido(D, 3, 2, y) - 0.1 * (D[..., 2] < -0.6))
    m.tubo([(x, y, 0.47 * e), (x + 0.02, y, 0.56 * e), (x + 0.03, y, 0.63 * e)], [0.06, 0.045, 0.09], rgb(c), seg=14)
    m.tubo([(x + 0.055 * np.cos(q), y + 0.055 * np.sin(q), 0.54 * e) for q in np.linspace(0, TAU, 17)], 0.012, CUERDA, seg=6)
m.objeto("puesto", ao=0.7, alcance=0.3, lejos=0)

