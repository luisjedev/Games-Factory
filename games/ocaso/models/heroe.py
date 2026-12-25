"""El colono que lleva cada jugador. Lo teñido (v = 1) se pinta casi blanco: el color lo pone el juego."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura, falda, humano
from malla import mezcla, rgb, suave

PIEL, PIEL2 = rgb("#e2a27a"), rgb("#c97f5c")
TELA, TELA2 = rgb("#f4ece0"), rgb("#b8a898")
CUERO, CUERO2 = rgb("#6d3f26"), rgb("#4a2a1b")
BRONCE, HIERRO, ORO = rgb("#c98a43"), rgb("#aab0ba"), rgb("#f0b64a")
m = Figura()


def tela(t, ang, P):
    """Más clara en las crestas de los pliegues y más oscura hacia el bajo."""
    c = mezcla(np.broadcast_to(TELA, P.shape), np.broadcast_to(TELA2, P.shape), 0.25 + 0.3 * t - 0.25 * np.cos(ang * 9 + 0.6 * np.sin(ang * 2)) * t)
    return c


# --- Tronco ---
m.hueso("hips", "chest", 2, 0.9, 0.06)
m.regla = lambda P: [("hips", 1 - suave(0.84, 0.96, P[:, 2])), ("chest", suave(0.84, 0.96, P[:, 2]))]
m.torno([(1.26, 0.09, 0.10), (1.22, 0.15, 0.22), (1.12, 0.185, 0.25), (0.96, 0.17, 0.215), (0.82, 0.165, 0.2), (0.68, 0.18, 0.21)], tela, peso=1.0)


def coraza(t, ang, P):
    lama = 0.5 + 0.5 * np.cos(t * 5 * 2 * np.pi)
    c = mezcla(np.broadcast_to(BRONCE * 0.5, P.shape), np.broadcast_to(BRONCE, P.shape), suave(0.0, 0.3, lama))
    centro = 1 - suave(0.012, 0.028, np.abs(P[..., 1]))
    return mezcla(c, np.broadcast_to(CUERO2, P.shape), centro * (P[..., 0] > 0))


z = np.linspace(1.2, 0.86, 21)
lamas = 0.012 * np.abs(np.sin(np.linspace(0, 5 * np.pi, 21))) ** 0.5
rx = np.interp(z, [0.86, 1.0, 1.12, 1.2], [0.182, 0.195, 0.208, 0.15])
ry = np.interp(z, [0.86, 1.0, 1.12, 1.2], [0.216, 0.235, 0.262, 0.215])
m.torno(np.stack([z, rx + lamas, ry + lamas], 1), coraza, brillo=1.0, anillos=61, seg=40)
for y in (-0.055, 0.055):
    for zz in (0.93, 1.0, 1.07):
        m.esfera((0.205 + (zz - 0.93) * 0.06, y, zz), 0.013, ORO, n=8, m=10, brillo=1.0)

m.hueso("hips")
m.aro((0, 0, 0.835), 0.183, 0.215, 0.022, CUERO, alto=0.034)
m.bloque((0.205, 0, 0.835), (0.016, 0.05, 0.042), ORO, brillo=1.0, forma=0.5)
m.esfera((0.222, 0, 0.835), (0.012, 0.022, 0.022), rgb("#8c2418"), n=8, m=12, brillo=0.8)

# --- Falda y tiras de cuero ---
m.hueso(falda(0.8, 0.5))
m.torno([(0.83, 0.17, 0.2), (0.72, 0.21, 0.245), (0.6, 0.255, 0.29), (0.505, 0.285, 0.315), (0.495, 0.27, 0.30), (0.56, 0.23, 0.26)], tela, peso=1.0, pliegues=9, hondo=0.05, seg=72, anillos=22, tapa=False)
for i in range(14):
    a = (i + 0.5) / 14 * 2 * np.pi
    d = np.array([np.cos(a), np.sin(a), 0])
    baja = np.array([d[0] * 0.27, d[1] * 0.27, -1])
    c = np.array([d[0] * 0.222, d[1] * 0.252, 0.735])
    lado = np.cross(d, [0, 0, 1])
    m.bloque(c, (0.011, 0.036, 0.095), CUERO if i % 2 else CUERO * 1.25, forma=0.5, ejes=(d + [0, 0, 0.27], lado, -baja), n=10, m=16)
    m.esfera(c + baja * 0.075 + d * 0.012, 0.015, ORO, n=7, m=10, brillo=1.0)

# --- Cabeza ---
m.hueso("head")


def cara(D):
    c = mezcla(np.broadcast_to(PIEL, D.shape), np.broadcast_to(PIEL2, D.shape), suave(-0.2, -0.9, D[..., 2]))
    rubor = np.exp(-((np.abs(D[..., 1]) - 0.55) ** 2 + (D[..., 2] + 0.28) ** 2) / 0.03) * (D[..., 0] > 0)
    return mezcla(c, np.broadcast_to(rgb("#dd6f55"), D.shape), rubor * 0.55)


m.torno([(1.34, 0.085, 0.085), (1.2, 0.1, 0.1)], PIEL2, anillos=4, seg=20)
m.esfera((0.02, 0, 1.475), (0.212, 0.205, 0.215), cara, n=28, m=36)
m.esfera((0.045, 0, 1.40), (0.165, 0.15, 0.13), cara, n=18, m=28)
m.esfera((0.232, 0, 1.445), (0.03, 0.028, 0.026), PIEL * 1.03, n=10, m=14)
for s in (1, -1):
    m.ojo((0.174, s * 0.082, 1.462), 0.058, (1, s * 0.12, 0.02), iris="#4a2c18", n=9)
    m.tubo([(0.232, s * 0.03, 1.512), (0.226, s * 0.085, 1.532), (0.19, s * 0.135, 1.535)], [0.008, 0.013, 0.007], rgb("#3a2115"), seg=7)
m.tubo([(0.202, 0.05, 1.373), (0.215, 0.01, 1.36), (0.21, -0.03, 1.36), (0.2, -0.055, 1.378)], 0.0065, rgb("#8e4636"), seg=6)

# --- Casco ---


def casco(D):
    borde = suave(1.42, 1.5, np.arccos(np.clip(D[..., 2], -1, 1)))
    return mezcla(np.broadcast_to(HIERRO, D.shape), np.broadcast_to(ORO, D.shape), borde)


m.esfera((0.0, 0, 1.53), (0.248, 0.24, 0.262), casco, n=26, m=40, brillo=1.0, corte=1.6)
m.aro((0.0, 0, 1.535), 0.247, 0.239, 0.015, ORO, alto=0.02, brillo=1.0)
# Visera, carrilleras y cubrenuca.
u, v = np.meshgrid(np.linspace(-1.05, 1.05, 22), np.linspace(0, 1, 5), indexing="ij")


def lamina(P, g, col):
    m.lamina(P, g, col, brillo=1.0)


r = 0.245 + 0.07 * v * np.cos(u * 0.9) ** 2
lamina(np.stack([r * np.cos(u), r * np.sin(u) * 0.97, 1.545 + 0.03 * v], -1), 0.008, HIERRO * 1.05)
u, v = np.meshgrid(np.linspace(np.pi - 1.15, np.pi + 1.15, 22), np.linspace(0, 1, 7), indexing="ij")
r = 0.238 + 0.1 * v ** 1.6
lamina(np.stack([r * np.cos(u), r * np.sin(u), 1.50 - 0.15 * v], -1), 0.009, HIERRO)
for s in (1, -1):
    u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 12), indexing="ij")
    ancho = 0.075 * (1 - 0.35 * v) * (1 - 0.25 * np.sin(v * np.pi))
    x = 0.045 + (u - 0.35) * 2 * ancho + 0.05 * v
    lamina(np.stack([x, s * (0.232 - 0.05 * v ** 2 - 0.3 * np.clip(x - 0.06, 0, 1) ** 1.3), 1.505 - 0.2 * v], -1), 0.009, HIERRO * 0.95)
    m.esfera((0.045, s * 0.243, 1.5), 0.022, ORO, n=8, m=12, brillo=1.0)
# Penacho de crin, del color del jugador.
th = np.linspace(-0.62, 2.0, 12)
base = [(0.235 * np.sin(-a) * -1 * -1, 0, 1.51 + 0.25 * np.cos(a)) for a in th]
punta = [((0.235 + 0.15 + 0.03 * np.sin(a * 3)) * np.sin(-a) * -1 * -1, 0, 1.51 + (0.25 + 0.155) * np.cos(a)) for a in th]


def crin(u, v):
    c = mezcla(np.broadcast_to(TELA2 * 0.75, (*u.shape, 3)), np.broadcast_to(TELA, (*u.shape, 3)), suave(0, 0.8, v))
    return c * (0.86 + 0.14 * np.cos(u * 2 * np.pi * 24))[..., None]


for lado in (-0.012, 0.012):
    m.aleta([(x, lado * 0.6, zz) for x, _, zz in base], [(x, lado * 1.3, zz) for x, _, zz in punta], crin, grosor=0.055, nu=74, nv=7, peso=0.0)
    n_ant = m.uv[-1]
    n_ant[:, 0], n_ant[:, 1] = 0.0, 1.0
m.tubo([(x * 1.03, 0, 1.51 + (zz - 1.51) * 1.03) for x, _, zz in base], 0.017, ORO, seg=8, brillo=1.0)

# --- Bufanda ---
m.hueso("chest")
for k, (r, zz) in enumerate(((0.135, 1.245), (0.12, 1.285))):
    m.aro((0.01, 0, zz), r, r * 1.12, 0.042, TELA * (0.95 - 0.12 * k), alto=0.036, peso=1.0, incl=-0.025)

# --- Brazos en T ---
for lado, s in (("L", 1), ("R", -1)):
    U, L, H = f"armU{lado}", f"armL{lado}", f"hand{lado}"
    m.hueso(U, L, 1, s * 0.49, 0.05)
    y = np.linspace(0.2, 0.73, 16)
    m.tubo([(0, s * a, 1.17) for a in y], np.interp(y, [0.2, 0.32, 0.46, 0.55, 0.73], [0.075, 0.08, 0.066, 0.07, 0.05]), PIEL, seg=18)
    m.hueso(U)
    y = np.linspace(0.2, 0.40, 8)
    m.tubo([(0, s * a, 1.168) for a in y], np.interp(y, [0.2, 0.33, 0.4], [0.07, 0.088, 0.104]), TELA * 0.85, seg=22, peso=1.0, redondo=False)
    # Hombrera de tres lamas.
    m.regla = lambda P, U=U: [("chest", np.full(len(P), 0.35)), (U, np.full(len(P), 0.65))]
    for k in range(3):
        m.esfera((0, s * (0.235 + 0.05 * k), 1.185 - 0.012 * k), (0.15 - 0.012 * k, 0.125 - 0.004 * k, 0.135 - 0.01 * k), BRONCE * (1.0 - 0.1 * k), n=14, m=26, brillo=1.0, eje=(0, s * 0.55, 0.83), corte=1.35)
    m.esfera((0, s * 0.275, 1.318), 0.022, ORO, n=8, m=12, brillo=1.0)
    m.hueso(L)
    y = np.linspace(0.535, 0.70, 7)
    m.tubo([(0, s * a, 1.17) for a in y], np.interp(y, [0.535, 0.7], [0.08, 0.066]), CUERO, seg=20, redondo=False)
    for a, r in ((0.54, 0.079), (0.695, 0.066)):
        t = np.arange(25) / 24 * 2 * np.pi
        m.tubo([(r * np.cos(q), s * a, 1.17 + r * np.sin(q)) for q in t], 0.011, ORO, seg=7, brillo=1.0)
    m.hueso(H)
    m.bloque((0.005, s * 0.765, 1.17), (0.058, 0.06, 0.05), PIEL, forma=0.75, n=12, m=18)
    for k in range(4):  # dedos cerrados sobre la empuñadura, que cruza la mano a lo largo de X
        x = 0.043 - 0.029 * k
        m.tubo([(x, s * 0.79, 1.205), (x, s * 0.838, 1.195), (x, s * 0.845, 1.15), (x, s * 0.80, 1.128)], 0.017, PIEL * 0.97, seg=8)
    m.tubo([(0.05, s * 0.745, 1.15), (0.072, s * 0.785, 1.135), (0.05, s * 0.815, 1.125)], 0.018, PIEL, seg=8)

# --- Piernas ---
for lado, s in (("L", 1), ("R", -1)):
    U, L, F = f"legU{lado}", f"legL{lado}", f"foot{lado}"
    y = s * 0.115
    m.hueso(U, L, 2, 0.39, 0.05)
    zz = np.linspace(0.7, 0.12, 18)
    m.tubo([(0, y, a) for a in zz], np.interp(zz, [0.12, 0.3, 0.4, 0.6, 0.7], [0.055, 0.075, 0.074, 0.098, 0.1]), PIEL, seg=20)
    m.hueso(L)
    m.torno([(0.37, 0.092, 0.084), (0.3, 0.092, 0.086), (0.2, 0.076, 0.072), (0.1, 0.072, 0.068)], CUERO, centro=(0, y), seg=24, anillos=10)
    m.torno([(0.395, 0.03, 0.06), (0.36, 0.06, 0.082), (0.27, 0.07, 0.08), (0.14, 0.056, 0.064), (0.12, 0.03, 0.05)], lambda t, a, P: np.broadcast_to(BRONCE, P.shape) * (0.85 + 0.25 * np.exp(-(P[..., 1:2] - y) ** 2 / 0.0006)), centro=(0.04, y), seg=24, anillos=14, brillo=1.0)
    m.hueso(F)
    m.bloque((0.05, y, 0.052), (0.135, 0.076, 0.052), CUERO2, forma=0.6, n=14, m=26)
    m.bloque((0.055, y, 0.014), (0.142, 0.083, 0.016), rgb("#2b1912"), forma=0.5, n=8, m=26)
    m.esfera((0.012, y, 0.1), (0.074, 0.07, 0.055), CUERO, n=12, m=20)

# --- Capa ---


def tira(P):
    a, b = suave(1.02, 0.84, P[:, 2]), suave(0.76, 0.58, P[:, 2])
    pecho = suave(1.08, 1.2, P[:, 2])
    return [("chest", pecho), ("cape1", (1 - pecho) * (1 - a)), ("cape2", a * (1 - b)), ("cape3", b)]


m.hueso(tira)
u, v = np.meshgrid(np.linspace(-1, 1, 40), np.linspace(0, 1, 26), indexing="ij")
ancho = 0.235 + 0.12 * v
onda = np.cos(u * 11 + 0.5) * 0.028 * (0.25 + v)
P = np.stack([-0.235 - 0.15 * v + 0.10 * np.abs(u) ** 2.5 * (1 - 0.5 * v) + onda, u * ancho, 1.23 - 0.05 * np.abs(u) ** 3 - 0.87 * v - 0.02 * np.cos(u * 11 + 0.5) * v], -1)
C = mezcla(np.broadcast_to(TELA, P.shape), np.broadcast_to(TELA2 * 0.7, P.shape), 0.15 + 0.35 * v - 0.3 * np.cos(u * 11 + 0.5))
cenefa = suave(0.93, 0.945, v) * (1 - suave(0.975, 0.985, v))
C = mezcla(C, np.broadcast_to(ORO, P.shape), cenefa)
m.lamina(P, 0.009, C, peso=1 - cenefa)
m.hueso("chest")
for s in (1, -1):
    m.esfera((0.1, s * 0.17, 1.235), 0.034, ORO, n=10, m=16, brillo=1.0)

m.terminar("heroe", humano(capa=True), detalle=0.5)
