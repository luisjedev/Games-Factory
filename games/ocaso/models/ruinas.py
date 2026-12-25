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
