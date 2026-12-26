"""Restos romanos: columnas, sillares, braseros y ánforas. Origen en el suelo."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura
from malla import TAU, mezcla, rgb, ruido, suave

MARMOL, MARMOL2, SOMBRA = rgb("#e9dcc3"), rgb("#bfa98a"), rgb("#7d6a58")
MUSGO, MUSGO2 = rgb("#8a8a56"), rgb("#5f6a3c")
TERRA, TERRA2 = rgb("#c4683c"), rgb("#7f3a22")
HIERRO, ORO = rgb("#4a4542"), rgb("#c79a4c")
lleno = lambda c, P: np.broadcast_to(c, P.shape)


def piedra(P, musgo=1.0, sem=0.0, vetas=True):
    """Mármol viejo: manchas cálidas, vetas, suciedad en el pie y musgo en manchas."""
    c = mezcla(lleno(MARMOL, P), lleno(MARMOL2, P), suave(-0.25, 0.4, ruido(P, 1.6, 3, sem)))
    if vetas:
        c = mezcla(c, lleno(SOMBRA, P), 0.5 * np.exp(-(ruido(P, 1.3, 4, sem + 5) / 0.035) ** 2))
    c = mezcla(c, lleno(SOMBRA, P), 0.55 * suave(0.45, 0.0, P[..., 2]))
    verde = mezcla(lleno(MUSGO, P), lleno(MUSGO2, P), suave(-0.3, 0.3, ruido(P, 6, 2, sem)))
    return mezcla(c, verde, 0.8 * musgo * suave(0.02, 0.22, ruido(P, 2.2, 3, sem + 11) + 0.32 * suave(0.7, 0.0, P[..., 2]) - 0.12))


def fuste(m, z0, z1, r, roto=0.0, sem=0.0, centro=(0, 0), eje=None):
    """Tambor estriado. roto: cuánto sube y baja el borde superior partido."""
    n, seg = 26, 96
    t, a = np.meshgrid(np.linspace(0, 1, n), np.arange(seg) / seg * TAU, indexing="ij")
    D = np.stack([np.cos(a), np.sin(a), np.zeros_like(a)], -1)
    alto = (z1 - z0) + roto * (ruido(D[0] * 1.1, 0.8, 2, sem + 3) * 0.55 + 0.3 * np.cos(a[0] - sem))
    z = z0 + alto[None] * t
    estria = 0.055 * np.abs(np.sin(a * 8)) ** 0.7 * suave(0, 0.05, t) * suave(1, 0.95, t)
    R = r * (1.0 - 0.13 * (z - z0) / 2.6) * (0.955 + estria)
    mella = suave(0.2, 0.5, ruido(D * r + np.stack([0 * z, 0 * z, z], -1), 1.7, 3, sem + 8))
    R = R * (1 - 0.13 * mella)
    P = np.stack([R * np.cos(a), R * np.sin(a), z], -1)
    # Tapa: rota e irregular, o plana.
    tapas = []
    for k in (0.92, 0.6, 0.3, 0.0):
        Q = P[-1] * [k, k, 1]
        Q[:, 2] = P[-1, :, 2] * k + (P[-1, :, 2].mean() - 0.12 * bool(roto)) * (1 - k)
        if roto and 0 < k < 0.9:
            Q[:, 2] += 0.35 * roto * ruido(Q * [1, 1, 0], 5, 2, sem)
        tapas.append(Q)
    P = np.concatenate([P[:1] * [0, 0, 1], P, np.array(tapas)])
    C = piedra(P, 0.9, sem)
    C[-4:] = mezcla(C[-4:], lleno(MARMOL * 1.05, C[-4:]), 0.6)
    if eje is not None:
        P = P @ np.array(eje)
    m.rejilla(P + [*centro, 0] if len(centro) == 2 else P + np.array(centro), C, 0.0, 0.0, cerrar=True)


def sillar(m, c, r, giro=0.0, incl=0.0, sem=0.0, forma=0.16, musgo=0.8, n=26, seg=44):
    """Bloque tallado con cantos gastados."""
    th, ph = np.meshgrid(np.linspace(0, np.pi, n), np.arange(seg) / seg * TAU, indexing="ij")
    p = lambda v: np.sign(v) * np.abs(v) ** forma
    P = np.stack([p(np.sin(th)) * p(np.cos(ph)), p(np.sin(th)) * p(np.sin(ph)), p(np.cos(th))], -1) * np.array(r, float)
    P = P * (1 - 0.07 * suave(0.0, 0.4, ruido(P, 2.2, 3, sem)))[..., None]
    cg, sg, ci, si = np.cos(giro), np.sin(giro), np.cos(incl), np.sin(incl)
    P = P @ np.array([[ci, 0, si], [0, 1, 0], [-si, 0, ci]]) @ np.array([[cg, sg, 0], [-sg, cg, 0], [0, 0, 1]]) + np.array(c, float)
    m.rejilla(P, piedra(P, musgo, sem), 0.0, 0.0, cerrar=True)


def basa(m, sem):
    sillar(m, (0, 0, 0.1), (0.68, 0.68, 0.14), sem=sem, forma=0.12)
    perfil = [(0.42, 0.50, 0.50), (0.385, 0.56, 0.56), (0.33, 0.54, 0.54), (0.30, 0.60, 0.60), (0.24, 0.63, 0.63), (0.2, 0.6, 0.6)]
    m.torno(perfil, lambda t, a, P: piedra(P, 0.9, sem), seg=48, anillos=18)


m = Figura()
basa(m, 1.0)
fuste(m, 0.4, 2.75, 0.47, sem=1.0)
m.torno([(3.07, 0.60, 0.60), (3.0, 0.68, 0.68), (2.9, 0.60, 0.60), (2.8, 0.47, 0.47), (2.74, 0.48, 0.48), (2.7, 0.44, 0.44)], lambda t, a, P: piedra(P, 0.3, 1.0), seg=48, anillos=20)
sillar(m, (0, 0, 3.14), (0.68, 0.68, 0.1), sem=2.0, musgo=1.2, forma=0.12)
m.objeto("columna", ao=0.8, alcance=0.6, lejos=0)
for i, (alto, roto) in enumerate(((1.25, 0.5), (1.75, 0.65), (0.85, 0.35))):
    m = Figura()
    basa(m, 3.0 + i * 4)
    fuste(m, 0.4, 0.4 + alto, 0.47, roto=roto, sem=3.0 + i * 4)
    rng = np.random.default_rng(i)
    for k in range(5):
        a = rng.uniform(0, TAU)
        s = rng.uniform(0.07, 0.16)
        sillar(m, (0.95 * np.cos(a), 0.95 * np.sin(a), s * 0.5), (s, s * 0.8, s * 0.7), giro=a * 3, incl=0.4, sem=k + i, forma=0.45, n=10, seg=14)
    m.objeto(f"columna_rota{i + 1}", ao=0.8, alcance=0.6, lejos=0)

for i in range(2):  # fuste caído y sillares
    m = Figura()
    fuste(m, -0.85, 0.85, 0.46, roto=0.25, sem=20.0 + i, centro=(0.0, -0.12 + 0.2 * i, 0.4), eje=[[0, 0, -1], [0.3 - 0.6 * i, 0.95, 0], [0.95, -0.3 + 0.6 * i, 0]])
    sillar(m, (0.35 - 0.7 * i, 0.78, 0.22), (0.44, 0.3, 0.26), giro=0.6 + i, incl=0.12, sem=22.0 + i)
    if i:
        sillar(m, (0.75, -0.6, 0.18), (0.3, 0.26, 0.22), giro=2.0, incl=-0.2, sem=25.0)
    m.objeto(f"caida{i + 1}", ao=0.8, alcance=0.5, lejos=0)

for i in range(3):  # piedras sueltas
    m = Figura()
    r = np.array([(0.2, 0.15, 0.12), (0.13, 0.16, 0.09), (0.3, 0.24, 0.2)][i])
    m.esfera((0, 0, r[2] * 0.5), r, lambda D: piedra(D * r, 1.0, i * 2.0), n=16, m=22, deforma=lambda D: 1 + 0.3 * ruido(D, 0.9, 2, i * 5.0))
    m.objeto(f"piedra{i + 1}", ao=0.5, alcance=0.3, lejos=0)

m = Figura()  # brasero de tres patas
for k in range(3):
    a = k * TAU / 3
    d = np.array([np.cos(a), np.sin(a), 0])
    m.tubo([d * 0.42 + [0, 0, 0.02], d * 0.3 + [0, 0, 0.35], d * 0.2 + [0, 0, 0.75], d * 0.34 + [0, 0, 1.2]], [0.035, 0.03, 0.03, 0.035], HIERRO, seg=10, brillo=0.7)
    m.bloque(d * 0.45 + [0, 0, 0.035], (0.07, 0.07, 0.04), HIERRO, brillo=0.7, n=8, m=12)
m.aro((0, 0, 0.7), 0.2, 0.2, 0.02, ORO, brillo=1.0)
m.torno([(1.42, 0.36, 0.36), (1.45, 0.47, 0.47), (1.41, 0.5, 0.5), (1.3, 0.43, 0.43), (1.17, 0.26, 0.26), (1.12, 0.06, 0.06)], lambda t, a, P: mezcla(lleno(HIERRO, P), lleno(ORO, P), suave(1.38, 1.42, P[..., 2])), seg=36, anillos=22, brillo=0.8)
rng = np.random.default_rng(1)
for k in range(16):  # brasas
    a, r = rng.uniform(0, TAU), 0.33 * np.sqrt(rng.random())
    m.esfera((r * np.cos(a), r * np.sin(a), 1.43), (0.075, 0.06, 0.05), mezcla(rgb("#3a1a10")[None], rgb("#ff7a22")[None] * 3, [rng.random()])[0], n=6, m=8)
m.objeto("brasero", ao=0.6, alcance=0.3, lejos=0)


def anfora(m, k=1.0, rota=False):
    perfil = [(0.78, 0.09, 0.09), (0.76, 0.115, 0.115), (0.72, 0.08, 0.08), (0.62, 0.075, 0.075), (0.54, 0.17, 0.17), (0.42, 0.225, 0.225), (0.25, 0.18, 0.18), (0.08, 0.09, 0.09), (0.0, 0.1, 0.1)]
    if rota:
        perfil = perfil[4:]
    def pinta(t, a, P):
        c = mezcla(lleno(TERRA, P), lleno(TERRA2, P), suave(-0.2, 0.4, ruido(P, 4, 3)))
        greca = suave(0.012, 0.004, np.abs(P[..., 2] - 0.47)) + suave(0.012, 0.004, np.abs(P[..., 2] - 0.33)) + suave(0.03, 0.02, np.abs(P[..., 2] - 0.40 - 0.03 * np.sign(np.sin(a * 9)))) * 0.8
        return mezcla(c, lleno(rgb("#2f1a14"), P), np.clip(greca, 0, 1))
    m.torno(perfil, pinta, seg=36, anillos=44, brillo=0.12)
    if not rota:
        for s in (1, -1):
            m.tubo([(0, s * 0.075, 0.7), (0, s * 0.17, 0.72), (0, s * 0.2, 0.62), (0, s * 0.165, 0.52)], 0.019, TERRA2 * 1.3, seg=9)


m = Figura()
anfora(m)
m.objeto("anfora", ao=0.6, alcance=0.3, lejos=0)
m = Figura()
anfora(m, rota=True)
for k in range(4):
    a = 1.0 + k * 1.3
    m.bloque((0.33 * np.cos(a), 0.33 * np.sin(a), 0.02), (0.07, 0.05, 0.014), TERRA, forma=0.6, ejes=([np.cos(a), np.sin(a), 0.1], [-np.sin(a), np.cos(a), 0], [0, 0, 1]), n=8, m=10)
m.objeto("anfora_rota", ao=0.6, alcance=0.3, lejos=0)

m = Figura()  # arco en ruinas para el fondo
for s in (1, -1):
    alto = 6 if s > 0 else 4
    for k in range(alto):
        sillar(m, (0.03 * np.sin(k * 5), s * 1.75, 0.3 + k * 0.56), (0.55, 0.52, 0.275), sem=50.0 + k + s, n=16, seg=28, musgo=0.9 if k < 2 else 0.4)
for k in range(8):  # dovelas
    a = 0.12 + k * 0.29
    c = np.array([0, np.cos(a) * 1.75, 3.45 + np.sin(a) * 1.75])
    th, ph = np.meshgrid(np.linspace(0, np.pi, 14), np.arange(24) / 24 * TAU, indexing="ij")
    p = lambda v: np.sign(v) * np.abs(v) ** 0.16
    L = np.stack([p(np.sin(th)) * p(np.cos(ph)) * 0.5, p(np.sin(th)) * p(np.sin(ph)) * 0.42, p(np.cos(th)) * 0.245 * (1 + 0.28 * p(np.sin(th)) * p(np.sin(ph)))], -1)
    P = L @ np.array([[1, 0, 0], [0, np.cos(a), np.sin(a)], [0, -np.sin(a), np.cos(a)]]) + c
    m.rejilla(P, piedra(P + [0, 0, 1], 0.5, 60.0 + k), 0.0, 0.0, cerrar=True)
sillar(m, (0.9, -1.0, 0.25), (0.5, 0.36, 0.28), giro=0.7, incl=0.2, sem=70.0)
sillar(m, (1.0, 0.1, 0.18), (0.32, 0.4, 0.22), giro=1.7, incl=-0.15, sem=71.0)
m.objeto("arco_ruina", ao=0.8, alcance=0.8, lejos=0)


# --- Lo que distingue a cada ruina (src/ruinas.ts) ---
MADERA, MADERA2, HUESO, HUESO2, ROJO = rgb("#8a6238"), rgb("#4a3019"), rgb("#efe4c8"), rgb("#a8946c"), rgb("#a62f22")
veteado = lambda P, a=MADERA, b=MADERA2, s=0: mezcla(lleno(b, P), lleno(a, P), suave(-0.35, 0.4, ruido(P, 7, 2, s)))

def arco(m, pts, radios, *a, **k):
    """Tubo con las esquinas redondeadas (dos pasadas de Chaikin)."""
    P = np.column_stack([np.array(pts, float), radios])
    for _ in range(2):
        P = np.concatenate([P[:1], np.stack([0.75 * P[:-1] + 0.25 * P[1:], 0.25 * P[:-1] + 0.75 * P[1:]], 1).reshape(-1, 4), P[-1:]])
    m.tubo(P[:, :3], P[:, 3], *a, **k)


m = Figura()  # insignia de la legión clavada, con dos escudos apoyados
m.tubo([(0, 0, 0), (0.02, 0, 1.3), (0, 0, 2.45)], [0.05, 0.042, 0.035], MADERA, seg=12)
for z, r in ((1.35, 0.17), (1.72, 0.17), (2.05, 0.14)):
    m.esfera((0.05, 0, z), (0.04, r, r), lambda D: mezcla(lleno(ORO, D), lleno(rgb("#7a5a28"), D), suave(0.72, 0.62, np.hypot(D[..., 1], D[..., 2]))), n=16, m=28, brillo=0.9)
m.tubo([(0, -0.34, 2.3), (0, 0.34, 2.3)], 0.028, ORO, seg=10, brillo=0.9)
for s in (-1, 1):  # águila: alas y cuerpo
    arco(m, [(0, 0.02 * s, 2.56), (0, 0.2 * s, 2.72), (0, 0.36 * s, 2.9)], [0.07, 0.06, 0.012], ORO, seg=10, brillo=0.9)
    arco(m, [(0, 0.02 * s, 2.52), (0, 0.18 * s, 2.6), (0, 0.32 * s, 2.7)], [0.05, 0.05, 0.012], ORO, seg=10, brillo=0.9)
m.esfera((0, 0, 2.55), (0.07, 0.07, 0.13), ORO, n=12, m=16, brillo=0.9)
m.esfera((0.04, 0, 2.72), (0.06, 0.045, 0.05), ORO, n=10, m=14, brillo=0.9)
v, u = np.meshgrid(np.linspace(0, 1, 22), np.linspace(-1, 1, 16), indexing="ij")  # paño roto que cuelga
largo = 0.72 - 0.16 * np.abs(np.sin(u * 5.1)) * (v > 0.5)
P = np.stack([0.04 + 0.05 * np.sin(u * 4 + v * 3), 0.27 * u, 2.27 - largo * v], -1)
m.lamina(P, 0.012, mezcla(lleno(ROJO, P), lleno(rgb("#5e1812"), P), suave(-0.3, 0.4, ruido(P, 5, 2))), reves=0.8)
for s, incl in ((-1, 0.32), (1, 0.42)):
    t, a = np.meshgrid(np.linspace(-1, 1, 18), np.linspace(-1, 1, 14), indexing="ij")
    x0 = 0.1 + incl * 0.5 * (1 - t) + 0.12 * np.cos(a * 1.3)
    P = np.stack([x0, s * 0.42 + 0.27 * np.sin(a * 1.3) / np.sin(1.3), 0.5 + 0.48 * t], -1)
    borde = np.maximum(np.abs(t), np.abs(a))
    C = mezcla(mezcla(lleno(ROJO, P), lleno(rgb("#6d1f16"), P), suave(-0.2, 0.4, ruido(P, 4, 2, s))), lleno(ORO, P), suave(0.86, 0.92, borde))
    m.lamina(P, 0.025, C, reves=0.7)
    m.esfera((0.25 + incl * 0.5, s * 0.42, 0.5), (0.06, 0.09, 0.09), ORO, n=12, m=18, brillo=0.8)
m.objeto("signum", ao=0.6, alcance=0.3, lejos=0)

m = Figura()  # osario: cráneo de toro, costillas y huesos roídos sobre tierra oscura
m.esfera((0, 0, -0.06), (0.95, 0.85, 0.17), lambda D: mezcla(lleno(rgb("#4a3524"), D), lleno(rgb("#75573a"), D), suave(-0.3, 0.4, ruido(D, 4, 3))), n=16, m=36, deforma=lambda D: 1 + 0.18 * ruido(D, 2.5, 2))
hueso = lambda P: mezcla(lleno(HUESO, P), lleno(HUESO2, P), suave(-0.1, 0.5, ruido(P, 6, 2)))
for k in range(5):  # costillar
    x, h = -0.5 + 0.2 * k, 0.5 - 0.05 * abs(k - 1.5)
    for s in (-1, 1):
        q = np.linspace(0, 2.5, 12)
        m.tubo(np.stack([x + 0.03 * q, 0.22 + s * 0.3 * np.sin(q), 0.1 + h * 0.5 * (1 - np.cos(q)) * (1 - 0.1 * q)], 1), np.linspace(0.036, 0.014, 12), HUESO, seg=8)
m.tubo([(-0.6, 0.22, 0.12), (0.45, 0.22, 0.1)], 0.045, HUESO2, seg=10)
m.esfera((0.42, -0.38, 0.24), (0.27, 0.17, 0.17), lambda D: hueso(D), n=22, m=30, deforma=lambda D: 1 - 0.3 * suave(0.2, 1.0, D[..., 0]))
m.esfera((0.68, -0.38, 0.17), (0.24, 0.115, 0.1), lambda D: hueso(D), n=14, m=20)
for s in (-1, 1):
    m.esfera((0.52, -0.38 + s * 0.125, 0.28), (0.05, 0.035, 0.045), rgb("#1c120c"), n=10, m=12)
    arco(m, [(0.28, -0.38 + s * 0.13, 0.32), (0.22, -0.38 + s * 0.34, 0.4), (0.34, -0.38 + s * 0.48, 0.6)], [0.055, 0.042, 0.008], rgb("#5d4a35"), seg=12)
for k, (x, y, g) in enumerate(((-0.25, -0.5, 0.5), (0.05, -0.62, 2.1), (-0.62, -0.2, 1.2), (0.62, 0.35, 0.2))):
    d = np.array([np.cos(g), np.sin(g), 0.12]) * 0.2
    a, b = np.array([x, y, 0.13]) - d, np.array([x, y, 0.13]) + d
    m.tubo([a, (a + b) / 2, b], [0.036, 0.024, 0.036], HUESO, seg=10)
    for e in (a, b):
        for s in (-1, 1):
            m.esfera(e + np.array([-np.sin(g), np.cos(g), 0]) * 0.03 * s, 0.038, HUESO, n=8, m=10)
m.objeto("osario", ao=0.7, alcance=0.4, lejos=0)

m = Figura()  # crátera de vino, con copas y racimos
def pintada(t, a, P):
    c = mezcla(lleno(TERRA, P), lleno(TERRA2, P), suave(-0.3, 0.4, ruido(P, 4, 2)))
    for z in (0.52, 0.98):
        c = mezcla(c, lleno(rgb("#1f1412"), P), suave(0.03, 0.02, np.abs(P[..., 2] - z)))
    greca = (np.abs(P[..., 2] - 0.75) < 0.13) & (np.sin(a * 9) > -0.2)
    return mezcla(c, lleno(rgb("#1f1412"), P), 0.85 * greca)
m.torno([(1.02, 0.4, 0.4), (1.16, 0.52, 0.52), (1.19, 0.58, 0.58), (1.12, 0.55, 0.55), (0.98, 0.46, 0.46), (0.75, 0.47, 0.47), (0.48, 0.36, 0.36), (0.26, 0.14, 0.14), (0.12, 0.13, 0.13), (0.05, 0.26, 0.26), (0.0, 0.28, 0.28)], pintada, seg=54, anillos=52, brillo=0.25)
m.esfera((0, 0, 1.08), (0.47, 0.47, 0.012), rgb("#4d0f26"), n=8, m=36, brillo=0.9)
for s in (-1, 1):
    arco(m, [(0, s * 0.42, 0.55), (0, s * 0.66, 0.66), (0, s * 0.72, 0.92), (0, s * 0.54, 1.12)], [0.045, 0.04, 0.04, 0.045], TERRA2, seg=12)
for x, y, g in ((0.62, 0.3, 0.0), (0.55, -0.45, 1.0)):  # copas de bronce, una caída
    if g == 0:
        m.torno([(0.2, 0.09, 0.09), (0.3, 0.12, 0.12), (0.31, 0.13, 0.13), (0.2, 0.1, 0.1), (0.14, 0.025, 0.025), (0.03, 0.025, 0.025), (0.0, 0.08, 0.08)], lambda t, a, P: lleno(ORO, P), centro=(x, y), seg=20, anillos=20, brillo=0.9)
    else:
        m.tubo([(x, y, 0.08), (x + 0.1, y, 0.09), (x + 0.2, y, 0.1), (x + 0.32, y, 0.11)], [0.07, 0.03, 0.09, 0.12], ORO, seg=16, brillo=0.9)
        m.esfera((x + 0.52, y, 0.0), (0.26, 0.17, 0.02), rgb("#4d0f26"), n=8, m=24, brillo=0.9)
for k in range(26):  # uvas al pie
    a, r = k * 2.4, 0.13 * np.sqrt((k % 13 + 0.5) / 13)
    cx, cy = ((-0.52, 0.35), (-0.46, -0.42))[k // 13]
    m.esfera((cx + r * np.cos(a), cy + r * np.sin(a), 0.06 + 0.07 * (1 - r / 0.13)), 0.05, rgb("#5b2a63") if k // 13 else rgb("#7f9440"), n=10, m=12, brillo=0.5)
m.objeto("cratera", ao=0.7, alcance=0.35, lejos=0)

m = Figura()  # nido de arpía: ramas trenzadas, huevos y plumas
rng = np.random.default_rng(21)
for k in range(110):
    a, z = rng.uniform(0, TAU), rng.uniform(0, 1)
    r, w = 0.52 + 0.24 * z + rng.uniform(-0.05, 0.05), rng.uniform(0.35, 0.75)
    q = np.linspace(-w, w, 6)
    tono = mezcla(rgb("#5a4028")[None], rgb("#a07d50")[None], [rng.uniform(0, 1)])[0]
    m.tubo(np.stack([(r + 0.06 * q ** 2 * rng.uniform(-1, 2)) * np.cos(a + q), r * np.sin(a + q), 0.05 + 0.34 * z + q * rng.uniform(-0.12, 0.12)], 1), [0.012, 0.024, 0.026, 0.025, 0.021, 0.008], tono, seg=6)
m.esfera((0, 0, 0.1), (0.6, 0.6, 0.1), lambda D: veteado(D, rgb("#8d7048"), rgb("#4d3821")), n=12, m=30, deforma=lambda D: 1 + 0.1 * ruido(D, 6, 2))
for x, y, g in ((0.16, 0.1, 0.3), (-0.2, 0.12, 1.5), (0.0, -0.2, 2.6)):
    d = np.array([np.cos(g) * 0.3, np.sin(g) * 0.3, 1.0])
    m.esfera((x, y, 0.32), (0.13, 0.13, 0.18), lambda D: mezcla(lleno(rgb("#cfe0d6"), D), lleno(rgb("#5f7f86"), D), suave(0.12, 0.3, ruido(D, 7, 2, x * 9))), n=18, m=24, brillo=0.35, eje=d / np.linalg.norm(d))
for a in (0.4, 2.2, 3.9, 5.3):  # plumas
    c, s = np.cos(a), np.sin(a)
    arco(m, [(0.66 * c, 0.66 * s, 0.3), (0.82 * c, 0.82 * s, 0.56), (0.86 * c, 0.86 * s, 0.86)], [0.012, 0.06, 0.006], rgb("#3b3552"), seg=8)
m.objeto("nido", ao=0.7, alcance=0.35, lejos=0)


# --- Cuevas ---
ROCA, ROCA2, ROCA3 = rgb("#8f8172"), rgb("#4d443d"), rgb("#6d7048")


def pena(m, c, r, sem, n=34, seg=48, musgo=0.6):
    """Peñasco con caras partidas y musgo arriba."""
    def col(D):
        k = mezcla(lleno(ROCA2, D), lleno(ROCA, D), suave(-0.35, 0.4, ruido(D, 2.6, 4, sem)))
        return mezcla(k, lleno(ROCA3, D), musgo * suave(0.35, 0.8, D[..., 2] + 0.5 * ruido(D, 3.5, 2, sem + 2)))
    m.esfera(c, r, col, n=n, m=seg, brillo=0.0, deforma=lambda D: 1 + 0.2 * ruido(D, 1.5, 2, sem) + 0.16 * np.abs(ruido(D, 2.7, 3, sem + 4)) - 0.05)


m = Figura()  # boca de cueva: arco de peñas con el hueco negro hacia +X
for k, (x, y, z, a, b, c) in enumerate(((0.1, -1.75, 0.7, 1.0, 0.85, 1.25), (0.0, 1.75, 0.65, 1.05, 0.9, 1.2), (-0.1, -1.15, 2.0, 0.95, 0.95, 0.75), (-0.1, 1.2, 1.95, 0.95, 0.95, 0.8), (-0.15, 0.0, 2.55, 1.0, 1.15, 0.65), (-1.3, 0.0, 1.0, 1.1, 1.9, 1.6), (0.75, -2.2, 0.2, 0.55, 0.5, 0.45), (0.85, 2.15, 0.22, 0.5, 0.6, 0.45), (1.15, 1.75, 0.08, 0.28, 0.25, 0.2))):
    pena(m, (x, y, z), (a, b, c), 500.0 + k * 3)
m.esfera((-0.1, 0, 0.75), (0.62, 1.12, 1.35), rgb("#050404"), n=24, m=32, brillo=0.0)
for k in range(5):  # escalones que bajan
    m.bloque((0.95 - 0.14 * k, 0.02 * (-1) ** k, 0.05 - 0.004 * k), (0.12, 0.72 - 0.03 * k, 0.05), ROCA * (0.95 - 0.17 * k), forma=0.2, n=12, m=22)
for s in (-1, 1):  # antorchas a los lados
    m.tubo([(0.95, 1.28 * s, 0.0), (1.0, 1.28 * s, 1.45)], [0.05, 0.04], MADERA2, seg=10)
    m.torno([(1.42, 0.002, 0.002), (1.43, 0.05, 0.05), (1.5, 0.1, 0.1), (1.58, 0.115, 0.115), (1.52, 0.08, 0.08), (1.4, 0.05, 0.05)], lambda t, a, P: lleno(HIERRO, P), centro=(1.0, 1.28 * s), seg=18, anillos=14, brillo=0.6)
rng = np.random.default_rng(8)
for k in range(16):  # hiedra que cuelga sobre el hueco
    y = rng.uniform(-1.0, 1.0)
    z = 2.35 - 0.35 * y * y
    x, L = 0.72 + rng.uniform(-0.05, 0.08), rng.uniform(0.3, 0.75)
    m.tubo([(x - 0.3, y, z + 0.15), (x, y, z), (x + 0.04, y + 0.03, z - L * 0.5), (x, y, z - L)], [0.02, 0.018, 0.014, 0.004], rgb("#4b5a2c"), seg=6)
    for j in range(5):
        m.esfera((x + 0.04, y + 0.05 * (-1) ** j, z - L * j / 5), (0.03, 0.06, 0.055), [rgb("#6f8a3c"), rgb("#55702f")][j % 2], n=6, m=8)
m.objeto("boca", ao=0.8, alcance=0.6, lejos=0)

m = Figura()  # estalagmitas
for k, (x, y, h, r) in enumerate(((0, 0, 1.9, 0.5), (0.45, 0.25, 1.05, 0.32), (-0.35, 0.4, 0.8, 0.3), (-0.1, -0.5, 0.65, 0.27), (0.45, -0.35, 0.45, 0.22))):
    def gota(t, a, P, k=k):
        c = mezcla(lleno(rgb("#584f49"), P), lleno(rgb("#a5988a"), P), suave(-0.35, 0.4, ruido(P * [1, 1, 0.45], 5, 3, k)))
        return mezcla(c, lleno(rgb("#d8ccb8"), P), 0.5 * suave(0.6, 1.0, P[..., 2] / h))
    m.torno([(h, 0.015, 0.015), (h * 0.93, r * 0.16, r * 0.16), (h * 0.72, r * 0.3, r * 0.3), (h * 0.62, r * 0.4, r * 0.37), (h * 0.4, r * 0.5, r * 0.52), (h * 0.27, r * 0.72, r * 0.68), (h * 0.1, r * 0.9, r * 0.95), (-0.05, r * 1.25, r * 1.2)], gota, centro=(x, y), seg=30, anillos=44, brillo=0.0)
m.objeto("estalagmita", ao=0.7, alcance=0.4, lejos=0)

m = Figura()  # racimo de cristales
for k in range(7):
    a, inc, h, r = k * 2.4, 0.15 + 0.55 * (k / 7), 0.85 - 0.09 * k, 0.11 - 0.008 * k
    d = np.array([np.cos(a) * inc, np.sin(a) * inc, 1.0])
    d /= np.linalg.norm(d)
    b = np.array([0.13 * np.cos(a), 0.13 * np.sin(a), -0.05]) * (k > 0)
    tono = [rgb("#3f9fd6") * 1.5, rgb("#7a5fd0") * 1.4][k % 2]
    P = [b, b + d * h * 0.1, b + d * h * 0.75, b + d * h]
    m.tubo(P, [r * 0.8, r, r * 0.9, 0.006], np.array([tono * 0.35, tono * 0.5, tono, tono * 1.5]), seg=6, brillo=0.0, redondo=False)
m.objeto("cristal", ao=0.3, alcance=0.2, lejos=0)

for k in range(3):  # peñascos de las paredes de una cueva
    m = Figura()
    pena(m, (0, 0, 0.75), ((0.95, 0.8, 1.35), (0.85, 1.0, 1.0), (1.0, 0.85, 1.15))[k], 600.0 + k * 7, n=26, seg=36, musgo=0.0)
    pena(m, ((0.7, -0.5, 0.3), (-0.6, 0.6, 0.35), (0.55, 0.65, 0.25))[k], (0.45, 0.5, 0.5), 640.0 + k * 7, n=16, seg=24, musgo=0.0)
    m.objeto(f"pena{k + 1}", ao=0.7, alcance=0.5, lejos=0)
