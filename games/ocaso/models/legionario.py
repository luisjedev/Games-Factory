"""Legionario muerto: huesos, coraza corroída y manto hecho jirones."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura, falda, humano
from malla import mezcla, rgb, ruido, suave

HUESO, HUESO2 = rgb("#e3d8b8"), rgb("#9c8a63")
HIERRO, OXIDO, VERDE = rgb("#7d8087"), rgb("#7a4a2a"), rgb("#5f8577")
TRAPO, TRAPO2, CUERO, ORO = rgb("#6e2130"), rgb("#33121c"), rgb("#3f2a20"), rgb("#a07c3c")
m = Figura()
lleno = lambda c, P: np.broadcast_to(c, P.shape)


def corroido(base):
    def f(t, ang, P):
        n = ruido(P, 7, 3)
        c = mezcla(lleno(base, P), lleno(OXIDO, P), suave(-0.05, 0.35, n))
        return mezcla(c, lleno(VERDE, P), suave(0.15, 0.45, ruido(P, 5, 2, 9.0)) * 0.8)
    return f


def hueso(a, b, r, nudo=1.7):
    """Hueso largo con cabezas en los extremos."""
    t = np.linspace(0, 1, 14)
    P = np.array(a) + (np.array(b) - np.array(a)) * t[:, None]
    k = 1 + (nudo - 1) * (np.exp(-(t / 0.1) ** 2) + np.exp(-((1 - t) / 0.1) ** 2))
    m.tubo(P, r * k, mezcla(np.broadcast_to(HUESO, (14, 3)), np.broadcast_to(HUESO2, (14, 3)), 0.5 * (np.abs(t - 0.5) * 2) ** 2), seg=12)


# --- Tronco: columna y costillas asoman bajo una coraza rota ---
m.regla = lambda P: [("hips", 1 - suave(0.84, 0.96, P[:, 2])), ("chest", suave(0.84, 0.96, P[:, 2]))]
for i in range(9):
    m.esfera((-0.05, 0, 0.72 + i * 0.062), (0.045, 0.05, 0.036), HUESO * 0.9, n=8, m=12)
m.hueso("hips")
m.bloque((0, 0, 0.72), (0.09, 0.15, 0.07), HUESO2, forma=0.7)
m.hueso("chest")
for k, z in enumerate((0.93, 0.985)):
    a = np.linspace(-2.7, 2.7, 26)
    m.tubo([(0.0 + 0.135 * np.cos(q), 0.175 * np.sin(q), z - 0.03 * np.cos(q)) for q in a], 0.017, HUESO, seg=8)
z = np.linspace(1.22, 1.0, 14)
rx = np.interp(z, [1.0, 1.12, 1.22], [0.2, 0.215, 0.13])
ry = np.interp(z, [1.0, 1.12, 1.22], [0.25, 0.285, 0.21])
m.torno(np.stack([z, rx + 0.01 * np.abs(np.sin(np.linspace(0, 9.4, 14))), ry + 0.01 * np.abs(np.sin(np.linspace(0, 9.4, 14)))], 1), corroido(HIERRO), brillo=0.7, anillos=36, seg=36)
for s in (1, -1):
    for x, zz in ((0.2, 1.08), (0.215, 1.14)):
        m.esfera((x, s * 0.09, zz), 0.016, ORO, n=7, m=10, brillo=0.8)

# --- Cinto, faldón de tiras y jirones ---
m.hueso("hips")
m.aro((0, 0, 0.83), 0.165, 0.2, 0.024, CUERO, alto=0.036)
m.bloque((0.19, 0, 0.83), (0.016, 0.055, 0.045), ORO, brillo=0.8, forma=0.5)
m.hueso(falda(0.8, 0.5))
rng = np.random.default_rng(4)
for capa in range(2):
    for i in range(13):
        a = (i + 0.5 * capa) / 13 * 2 * np.pi
        d = np.array([np.cos(a), np.sin(a), 0])
        l = (0.24 if capa else 0.34) * rng.uniform(0.75, 1.1)
        u, v = np.meshgrid(np.linspace(-1, 1, 7), np.linspace(0, 1, 9), indexing="ij")
        r = 0.175 + 0.02 * capa + v * l * 0.32
        w = 0.055 * (1 - 0.55 * v ** 3)
        lado = np.array([-d[1], d[0], 0])
        P = d * (r * np.array([1, 1.15, 1]).dot(np.abs(d)))[..., None] + lado * (u * w)[..., None]
        P[..., 2] = 0.82 - v * l + 0.03 * np.abs(u) * v
        C = mezcla(lleno(CUERO if capa else TRAPO, P), lleno(CUERO * 0.6 if capa else TRAPO2, P), v)
        m.lamina(P, 0.009, C)

# --- Cráneo ---
m.hueso("head")
hueso((-0.03, 0, 1.2), (0.0, 0, 1.36), 0.045, 1.2)


def craneo(D):
    c = mezcla(lleno(HUESO, D), lleno(HUESO2, D), suave(0.1, 0.5, ruido(D, 2.5, 3)) * 0.6)
    for s in (1, -1):  # cuencas
        o = np.arccos(np.clip(D @ (np.array([0.86, s * 0.42, -0.04]) / np.linalg.norm([0.86, 0.42, 0.04])), -1, 1))
        c = mezcla(c, lleno(rgb("#140d0c"), D), 1 - suave(0.2, 0.3, o))
    return c


def hundido(D):
    k = np.ones(D.shape[:-1])
    for s in (1, -1):
        o = np.arccos(np.clip(D @ (np.array([0.86, s * 0.42, -0.04]) / np.linalg.norm([0.86, 0.42, 0.04])), -1, 1))
        k -= 0.13 * (1 - suave(0.12, 0.32, o))
        o = np.arccos(np.clip(D @ (np.array([0.72, s * 0.52, -0.45]) / np.linalg.norm([0.72, 0.52, 0.45])), -1, 1))
        k += 0.05 * (1 - suave(0.0, 0.3, o))
    return k


m.esfera((0.01, 0, 1.49), (0.205, 0.185, 0.2), craneo, n=44, m=64, deforma=hundido)
m.bloque((0.105, 0, 1.36), (0.085, 0.09, 0.05), HUESO * 0.93, forma=0.7)
m.bloque((0.09, 0, 1.31), (0.09, 0.085, 0.028), HUESO2, forma=0.6)
for i in range(7):
    y = (i - 3) * 0.024
    m.bloque((0.186 - abs(y) * 0.35, y, 1.337), (0.011, 0.0098, 0.021), HUESO * 1.06, forma=0.6, n=6, m=10)
for s in (1, -1):
    m.esfera((0.212, s * 0.013, 1.432), (0.01, 0.011, 0.022), rgb("#140d0c"), n=6, m=8)

# --- Casco con cresta de lado a lado ---
m.torno([(1.80, 0.01, 0.01), (1.785, 0.09, 0.085), (1.72, 0.19, 0.178), (1.63, 0.24, 0.228), (1.555, 0.25, 0.236), (1.54, 0.24, 0.226)], corroido(HIERRO), brillo=0.75, seg=44, anillos=22)
m.aro((0.0, 0, 1.55), 0.248, 0.235, 0.018, ORO * 0.9, alto=0.024, brillo=0.8)
u, v = np.meshgrid(np.linspace(np.pi - 1.2, np.pi + 1.2, 18), np.linspace(0, 1, 6), indexing="ij")
r = 0.238 + 0.11 * v ** 1.6
P = np.stack([r * np.cos(u), r * np.sin(u), 1.54 - 0.16 * v], -1)
m.lamina(P, 0.01, corroido(HIERRO)(0, 0, P), brillo=0.7)
for s in (1, -1):
    u, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 10), indexing="ij")
    x = 0.02 + (u - 0.4) * 0.14 * (1 - 0.4 * v) + 0.05 * v
    P = np.stack([x, s * (0.225 - 0.04 * v ** 2), 1.55 - (0.2 if s > 0 else 0.12) * v], -1)
    m.lamina(P, 0.01, corroido(HIERRO)(0, 0, P), brillo=0.7)
a = np.linspace(-1.35, 1.35, 12)
base = [(-0.01, 0.23 * np.sin(q), 1.55 + 0.25 * np.cos(q)) for q in a]
punta = [(-0.03, 0.36 * np.sin(q), 1.55 + (0.40 - 0.03 * (i % 3 == 1)) * np.cos(q)) for i, q in enumerate(a)]


def crin(u, v):
    c = mezcla(np.broadcast_to(TRAPO2, (*u.shape, 3)), np.broadcast_to(TRAPO * 1.2, (*u.shape, 3)), v)
    return c * (0.8 + 0.2 * np.cos(u * 2 * np.pi * 20))[..., None]


m.aleta(base, punta, crin, grosor=0.05, nu=62, nv=6)

# --- Brazos ---
for lado, s in (("L", 1), ("R", -1)):
    U, L, H = f"armU{lado}", f"armL{lado}", f"hand{lado}"
    m.hueso(U)
    hueso((0, s * 0.25, 1.17), (0, s * 0.485, 1.17), 0.034)
    m.regla = lambda P, U=U: [("chest", np.full(len(P), 0.35)), (U, np.full(len(P), 0.65))]
    for k in range(3):
        m.esfera((0, s * (0.245 + 0.055 * k), 1.19 - 0.014 * k), (0.16 - 0.014 * k, 0.13, 0.145 - 0.012 * k), lambda D, k=k: corroido(HIERRO * (1 - 0.1 * k))(0, 0, D * 0.3 + k), n=12, m=26, brillo=0.7, eje=(0, s * 0.55, 0.83), corte=1.35)
    m.hueso(L)
    hueso((0.02, s * 0.5, 1.17), (0.018, s * 0.72, 1.17), 0.022)
    hueso((-0.022, s * 0.5, 1.17), (-0.018, s * 0.72, 1.17), 0.02)
    y = np.linspace(0.56, 0.68, 5)
    m.tubo([(0, s * q, 1.17) for q in y], 0.062, CUERO, seg=16, redondo=False)
    m.hueso(H)
    m.bloque((0, s * 0.755, 1.17), (0.05, 0.04, 0.035), HUESO2, forma=0.8, n=8, m=12)
    for k in range(4):
        x = 0.042 - 0.028 * k
        m.tubo([(x, s * 0.775, 1.2), (x, s * 0.835, 1.195), (x, s * 0.845, 1.15), (x, s * 0.80, 1.128)], [0.012, 0.015, 0.014, 0.01], HUESO, seg=7)

# --- Piernas ---
for lado, s in (("L", 1), ("R", -1)):
    y = s * 0.115
    m.hueso(f"legU{lado}")
    hueso((0, y, 0.69), (0, y, 0.41), 0.038)
    m.hueso(f"legL{lado}")
    m.esfera((0.035, y, 0.395), (0.035, 0.042, 0.045), HUESO, n=8, m=12)
    hueso((0.012, y, 0.38), (0.0, y, 0.12), 0.03)
    hueso((-0.03, y - s * 0.03, 0.36), (-0.02, y - s * 0.02, 0.12), 0.015)
    m.torno([(0.36, 0.05, 0.07), (0.27, 0.065, 0.078), (0.14, 0.05, 0.06)], corroido(ORO * 0.8), centro=(0.03, y), seg=18, anillos=10, brillo=0.7)
    m.hueso(f"foot{lado}")
    m.bloque((0.045, y, 0.045), (0.125, 0.068, 0.045), CUERO, forma=0.6)
    m.bloque((0.05, y, 0.012), (0.135, 0.075, 0.014), CUERO * 0.5, forma=0.5, n=8)

# --- Manto roto ---


def tira(P):
    a, b = suave(1.02, 0.84, P[:, 2]), suave(0.76, 0.58, P[:, 2])
    pecho = suave(1.08, 1.2, P[:, 2])
    return [("chest", pecho), ("cape1", (1 - pecho) * (1 - a)), ("cape2", a * (1 - b)), ("cape3", b)]


m.hueso(tira)
for i, largo in enumerate((0.55, 0.86, 0.7, 0.92, 0.62)):
    u, v = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 1, 18), indexing="ij")
    y0 = (i - 2) * 0.105
    w = 0.068 * (1 - 0.75 * suave(0.55, 1.0, v)) + 0.01 * np.sin(v * 17 + i)
    P = np.stack([-0.25 - 0.14 * v + 0.02 * np.cos(u * 3 + i) + 0.012 * (i % 2), y0 * (1 + 0.4 * v) + u * w, 1.22 - 0.03 * abs(i - 2) ** 1.5 - largo * v], -1)
    C = mezcla(lleno(TRAPO, P), lleno(TRAPO2, P), 0.2 + 0.7 * v + 0.2 * np.cos(u * 3 + i))
    m.lamina(P, 0.009, C)
m.hueso("chest")
m.aro((-0.01, 0, 1.235), 0.13, 0.17, 0.045, TRAPO * 0.9, alto=0.035, incl=-0.02)
huesos = humano(capa=True)
rig = m.terminar("legionario", huesos, detalle=0.4)

ojos = Figura().hueso("head")
for s in (1, -1):
    ojos.esfera((0.166, s * 0.079, 1.483), 0.026, rgb("#ffffff"), n=8, m=12)
ojos.terminar("legionario_ojos", huesos, ao=0, rig=rig)
