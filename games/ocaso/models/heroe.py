"""El colono que lleva cada jugador y todo lo que se puede poner. Lo teñido (v = 1) se pinta casi blanco: el color lo pone el juego.

Mallas: `heroe` (el cuerpo) y `<ranura>_<familia>`, `collar_*` y `abalorio_*`, todas con el mismo esqueleto. El juego une las que lleva puestas."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura, falda, humano
from malla import TAU, mezcla, rgb, suave

PIEL, PIEL2 = rgb("#e2a27a"), rgb("#c97f5c")
TELA, TELA2 = rgb("#f4ece0"), rgb("#b8a898")
CUERO, CUERO2 = rgb("#6d3f26"), rgb("#4a2a1b")
BRONCE, HIERRO, ORO = rgb("#c98a43"), rgb("#aab0ba"), rgb("#f0b64a")
LINO, LINO2 = rgb("#f0e0b8"), rgb("#c9ab74")
m = Figura()
HUESOS = humano(capa=True)
rig = None


def pieza(nombre, detalle=0.5):
    """Cierra lo modelado hasta aquí como una malla y empieza otra."""
    global m, rig
    rig = m.terminar(nombre, HUESOS, detalle=detalle, rig=rig)
    m = Figura()


def tela(t, ang, P):
    """Más clara en las crestas de los pliegues y más oscura hacia el bajo."""
    c = mezcla(np.broadcast_to(TELA, P.shape), np.broadcast_to(TELA2, P.shape), 0.25 + 0.3 * t - 0.25 * np.cos(ang * 9 + 0.6 * np.sin(ang * 2)) * t)
    return c


# --- Cuerpo: túnica corta, piel, pelo, bufanda y capa ---
m.regla = lambda P: [("hips", 1 - suave(0.84, 0.96, P[:, 2])), ("chest", suave(0.84, 0.96, P[:, 2]))]
m.torno([(1.26, 0.09, 0.10), (1.22, 0.15, 0.22), (1.12, 0.185, 0.25), (0.96, 0.17, 0.215), (0.82, 0.165, 0.2), (0.68, 0.18, 0.21)], tela, peso=1.0)
m.hueso("hips")
m.aro((0, 0, 0.835), 0.178, 0.21, 0.018, CUERO, alto=0.028)
m.bloque((0.198, 0, 0.835), (0.014, 0.042, 0.036), ORO, brillo=1.0, forma=0.5)
m.hueso(falda(0.8, 0.5))
m.torno([(0.83, 0.17, 0.2), (0.72, 0.21, 0.245), (0.6, 0.25, 0.285), (0.515, 0.275, 0.305), (0.505, 0.26, 0.29), (0.56, 0.23, 0.26)], tela, peso=1.0, pliegues=9, hondo=0.05, seg=72, anillos=22, tapa=False)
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


m.hueso("chest")
for k, (r, zz) in enumerate(((0.135, 1.245), (0.12, 1.285))):
    m.aro((0.01, 0, zz), r, r * 1.12, 0.042, TELA * (0.95 - 0.12 * k), alto=0.036, peso=1.0, incl=-0.025)

for lado, s in (("L", 1), ("R", -1)):
    U, L, H = f"armU{lado}", f"armL{lado}", f"hand{lado}"
    m.hueso(U, L, 1, s * 0.49, 0.05)
    y = np.linspace(0.2, 0.73, 16)
    m.tubo([(0, s * a, 1.17) for a in y], np.interp(y, [0.2, 0.32, 0.46, 0.55, 0.73], [0.075, 0.08, 0.066, 0.07, 0.05]), PIEL, seg=18)
    m.hueso(U)
    y = np.linspace(0.2, 0.40, 8)
    m.tubo([(0, s * a, 1.168) for a in y], np.interp(y, [0.2, 0.33, 0.4], [0.07, 0.088, 0.104]), TELA * 0.85, seg=22, peso=1.0, redondo=False)
    m.hueso(H)
    m.bloque((0.005, s * 0.765, 1.17), (0.058, 0.06, 0.05), PIEL, forma=0.75, n=12, m=18)
    for k in range(4):  # dedos cerrados sobre la empuñadura, que cruza la mano a lo largo de X
        x = 0.043 - 0.029 * k
        m.tubo([(x, s * 0.79, 1.205), (x, s * 0.838, 1.195), (x, s * 0.845, 1.15), (x, s * 0.80, 1.128)], 0.017, PIEL * 0.97, seg=8)
    m.tubo([(0.05, s * 0.745, 1.15), (0.072, s * 0.785, 1.135), (0.05, s * 0.815, 1.125)], 0.018, PIEL, seg=8)
    U, L, F = f"legU{lado}", f"legL{lado}", f"foot{lado}"
    y = s * 0.115
    m.hueso(U, L, 2, 0.39, 0.05)
    zz = np.linspace(0.7, 0.08, 18)
    m.tubo([(0, y, a) for a in zz], np.interp(zz, [0.08, 0.3, 0.4, 0.6, 0.7], [0.052, 0.075, 0.074, 0.098, 0.1]), PIEL, seg=20)
    m.hueso(F)
    m.bloque((0.045, y, 0.045), (0.118, 0.06, 0.042), PIEL2, forma=0.7, n=14, m=26)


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

pieza("heroe")

# --- Pelo: aparte, porque bajo un casco no se pinta ---
m.hueso("head")
PELO, PELO2 = rgb("#3a2115"), rgb("#5b3622")
m.esfera((-0.022, 0, 1.507), (0.213, 0.212, 0.21), PELO, n=24, m=34, corte=1.75, eje=(-0.42, 0, 0.9))
az = np.random.default_rng(3)
for i in range(46):  # mechones cortos hacia delante, pegados al cráneo para caber bajo cualquier casco
    a, b = az.uniform(0, TAU), az.uniform(0.05, 1.45)
    d = np.array([np.sin(b) * np.cos(a), np.sin(b) * np.sin(a), np.cos(b)])
    if d[0] > 0.72:
        continue
    q = np.array([-0.022, 0, 1.507]) + d * np.array([0.208, 0.207, 0.205])
    hacia = np.array([0.8, 0, -0.35]) - d * np.dot([0.8, 0, -0.35], d) + d * 0.12
    m.mechon(q, hacia, 0.1, 0.03, PELO, PELO2, cae=0.1, plano=0.35)
for fila in range(4):  # nuca y lados, de abajo arriba para que cada fila tape el nacimiento de la siguiente
    for a in np.linspace(np.pi - 1.75, np.pi + 1.75, 13) + 0.13 * (fila % 2):
        b = 1.72 - 0.33 * fila
        d = np.array([np.sin(b) * np.cos(a), np.sin(b) * np.sin(a), np.cos(b)])
        m.mechon(np.array([-0.022, 0, 1.507]) + d * np.array([0.2, 0.2, 0.2]), d * 0.22 + np.array([0, 0, -1]), 0.12, 0.036, PELO, PELO2, cae=0.05, plano=0.4)
for y in np.linspace(-0.13, 0.13, 6):
    m.mechon((0.12 - y * y * 2, y, 1.655 - y * y * 2.2), (0.75, y * 2.2, -0.12), 0.09, 0.03, PELO, PELO2, cae=0.45, plano=0.4)
pieza("pelo")

# --- Pecho ---
CINTURA = lambda P: [("hips", 1 - suave(0.84, 0.96, P[:, 2])), ("chest", suave(0.84, 0.96, P[:, 2]))]
m.regla = CINTURA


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
m.aro((0, 0, 0.835), 0.187, 0.219, 0.022, CUERO, alto=0.034)
m.bloque((0.21, 0, 0.835), (0.016, 0.05, 0.042), ORO, brillo=1.0, forma=0.5)
m.esfera((0.227, 0, 0.835), (0.012, 0.022, 0.022), rgb("#8c2418"), n=8, m=12, brillo=0.8)
pieza("pecho_hierro")

m.regla = CINTURA


def cuero(t, ang, P):
    """Coraza musculada de cuero: pectorales y vientre marcados con luz y sombra."""
    d = P[..., 0] > 0
    y, z = P[..., 1], P[..., 2]
    linea = np.exp(-(y / 0.012) ** 2) * suave(0.87, 0.92, z) + np.exp(-((z - 1.04 - 0.25 * np.abs(y) ** 1.3) / 0.012) ** 2) * (np.abs(y) < 0.17)
    c = mezcla(np.broadcast_to(CUERO * 1.25, P.shape), np.broadcast_to(CUERO2, P.shape), np.clip(linea, 0, 1) * d)
    return mezcla(c, np.broadcast_to(CUERO2, P.shape), suave(0.9, 0.97, t) + suave(0.08, 0.02, t))


m.torno(np.stack([z, rx * 1.02, ry * 1.01], 1), cuero, brillo=0.25, anillos=44, seg=56)
for s in (1, -1):  # tirantes con hebilla
    m.tubo([(0.17, s * 0.13, 1.14), (0.12, s * 0.15, 1.235), (0.0, s * 0.155, 1.262), (-0.12, s * 0.15, 1.23), (-0.18, s * 0.13, 1.14)], 0.026, CUERO2, seg=10)
    m.esfera((0.195, s * 0.13, 1.125), 0.022, BRONCE, n=8, m=12, brillo=1.0)
m.hueso("hips")
m.aro((0, 0, 0.85), 0.19, 0.222, 0.018, CUERO2, alto=0.044)
m.aro((0.0, 0, 0.85), 0.2, 0.232, 0.01, BRONCE, alto=0.014, brillo=1.0)
pieza("pecho_cuero")

m.regla = CINTURA


def bordado(t, ang, P):
    c = mezcla(np.broadcast_to(LINO, P.shape), np.broadcast_to(LINO2, P.shape), 0.3 + 0.3 * np.cos(ang * 8))
    franja = suave(0.034, 0.026, np.abs(np.abs(P[..., 1]) - 0.1)) * (P[..., 0] > 0)
    return mezcla(c, np.broadcast_to(ORO * 0.9, P.shape), np.maximum(franja, suave(0.06, 0.02, t)))


m.torno(np.stack([z, rx * 0.985, ry * 0.985], 1), bordado, anillos=26, seg=64)
b = np.linspace(0, TAU, 40)  # banda cruzada del hombro a la cadera
m.tubo(np.stack([0.212 * np.cos(b), 0.262 * np.sin(b), 1.045 + 0.15 * np.sin(b)], 1), 0.02, TELA, seg=9, peso=1.0)
m.hueso("hips")
m.aro((0, 0, 0.845), 0.185, 0.217, 0.02, TELA * 0.9, alto=0.04, peso=1.0)
m.bloque((0.2, 0.09, 0.79), (0.016, 0.026, 0.06), TELA * 0.9, peso=1.0)
pieza("pecho_lino")

# --- Faldares ---
m.hueso(falda(0.8, 0.5))
for i in range(14):
    a = (i + 0.5) / 14 * 2 * np.pi
    d = np.array([np.cos(a), np.sin(a), 0])
    baja = np.array([d[0] * 0.27, d[1] * 0.27, -1])
    c = np.array([d[0] * 0.222, d[1] * 0.252, 0.735])
    lado = np.cross(d, [0, 0, 1])
    m.bloque(c, (0.011, 0.036, 0.095), CUERO if i % 2 else CUERO * 1.25, forma=0.5, ejes=(d + [0, 0, 0.27], lado, -baja), n=10, m=16)
    m.esfera(c + baja * 0.075 + d * 0.012, 0.015, ORO, n=7, m=10, brillo=1.0)
pieza("pantalones_cuero")

m.hueso(falda(0.8, 0.5))
for i in range(12):
    a = (i + 0.5) / 12 * TAU
    d = np.array([np.cos(a), np.sin(a), 0])
    baja, lado = np.array([d[0] * 0.27, d[1] * 0.27, -1]), np.cross(d, [0, 0, 1])
    for k in range(3):
        c = np.array([d[0] * 0.226, d[1] * 0.256, 0.79]) + baja * (0.075 * k) + d * 0.004 * k
        m.bloque(c, (0.011, 0.054, 0.046), HIERRO * (1.02 - 0.1 * k), forma=0.45, ejes=(d + [0, 0, 0.27], lado, -baja), n=9, m=16, brillo=1.0)
        m.esfera(c + d * 0.013 + np.array([0, 0, 0.022]), 0.01, ORO, n=6, m=8, brillo=1.0)
    m.bloque(np.array([d[0] * 0.228, d[1] * 0.258, 0.775]) + baja * 0.23, (0.009, 0.03, 0.05), CUERO, forma=0.5, ejes=(d + [0, 0, 0.27], lado, -baja), n=8, m=14)
pieza("pantalones_hierro")

m.hueso(falda(0.8, 0.45))


def cenefa_baja(t, ang, P):
    c = mezcla(np.broadcast_to(LINO, P.shape), np.broadcast_to(LINO2, P.shape), 0.3 + 0.25 * t - 0.3 * np.cos(ang * 11) * t)
    return mezcla(c, np.broadcast_to(ORO * 0.9, P.shape), suave(0.475, 0.485, P[..., 2]) * suave(0.53, 0.52, P[..., 2]))


m.torno([(0.835, 0.186, 0.216), (0.72, 0.24, 0.275), (0.6, 0.295, 0.33), (0.45, 0.325, 0.355), (0.44, 0.31, 0.34), (0.5, 0.27, 0.3)], cenefa_baja, pliegues=11, hondo=0.045, seg=88, anillos=30, tapa=False)
pieza("pantalones_lino")

# --- Cascos ---
m.hueso("head")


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
pieza("casco_hierro")

m.hueso("head")


def gorro(D):
    costura = np.minimum(np.abs(D[..., 1]), np.abs(D[..., 0]))
    c = mezcla(np.broadcast_to(CUERO * 1.2, D.shape), np.broadcast_to(CUERO2, D.shape), suave(0.05, 0.02, costura))
    return mezcla(c, np.broadcast_to(CUERO2, D.shape), suave(1.35, 1.5, np.arccos(np.clip(D[..., 2], -1, 1))))


m.esfera((0.0, 0, 1.525), (0.246, 0.24, 0.25), gorro, n=26, m=48, brillo=0.2, corte=1.6)
m.aro((0, 0, 1.53), 0.246, 0.24, 0.016, BRONCE, alto=0.022, brillo=1.0)
m.esfera((0, 0, 1.778), 0.03, BRONCE, n=9, m=14, brillo=1.0)
for k in range(12):
    a = k / 12 * TAU
    m.esfera((0.264 * np.cos(a), 0.257 * np.sin(a), 1.53), 0.012, ORO, n=6, m=8, brillo=1.0)
for s in (1, -1):  # orejeras
    m.bloque((0.02, s * 0.222, 1.43), (0.065, 0.018, 0.1), CUERO, forma=0.6, ejes=((1, 0, 0), (0, 1, s * 0.12), (0, 0, 1)), n=12, m=20)
    m.esfera((0.02, s * 0.243, 1.46), 0.016, BRONCE, n=7, m=10, brillo=1.0)
pieza("casco_cuero")

m.hueso("head")
u, v = np.meshgrid(np.linspace(-1, 1, 34), np.linspace(0, 1, 26), indexing="ij")  # capucha: abierta por delante, con punta hacia atrás
a = np.pi + u * (2.25 - 0.35 * v)
b = 0.015 + v * 2.155
r = 0.247 + 0.05 * suave(0.55, 1, v) + 0.012 * np.cos(a * 7) * v
punta = 0.1 * np.exp(-((b - 0.75) / 0.45) ** 2) * suave(0.5, 0.0, np.abs(u))
P = np.stack([(r + punta) * np.sin(b) * np.cos(a) + 0.01, (r - 0.005) * np.sin(b) * np.sin(a), 1.5 + 0.262 * np.cos(b) - 0.02 * v], -1)
oro = suave(0.93, 0.97, np.abs(u))
C = mezcla(mezcla(np.broadcast_to(LINO, P.shape), np.broadcast_to(LINO2, P.shape), 0.3 + 0.3 * np.cos(a * 7) * v), np.broadcast_to(ORO * 0.9, P.shape), oro)
m.lamina(P, 0.013, C, reves=0.5)
pieza("casco_lino")

# --- Hombreras, guantes y botas ---
def lados():
    for lado, s in (("L", 1), ("R", -1)):
        yield lado, s


def hombro(lado):
    U = f"armU{lado}"
    m.regla = lambda P: [("chest", np.full(len(P), 0.35)), (U, np.full(len(P), 0.65))]


for lado, s in lados():
    hombro(lado)
    for k in range(3):
        m.esfera((0, s * (0.235 + 0.05 * k), 1.185 - 0.012 * k), (0.15 - 0.012 * k, 0.125 - 0.004 * k, 0.135 - 0.01 * k), BRONCE * (1.0 - 0.1 * k), n=14, m=26, brillo=1.0, eje=(0, s * 0.55, 0.83), corte=1.35)
    m.esfera((0, s * 0.275, 1.318), 0.022, ORO, n=8, m=12, brillo=1.0)
pieza("hombreras_hierro")

for lado, s in lados():
    hombro(lado)
    for k in range(2):
        m.esfera((0, s * (0.245 + 0.065 * k), 1.18 - 0.016 * k), (0.142 - 0.012 * k, 0.118, 0.128 - 0.01 * k), CUERO * (1.25 - 0.3 * k), n=14, m=26, brillo=0.2, eje=(0, s * 0.55, 0.83), corte=1.3)
    for a in np.linspace(-0.9, 0.9, 4):
        m.esfera((0.125 * np.sin(a), s * 0.35, 1.17 + 0.115 * np.cos(a)), 0.013, BRONCE, n=6, m=9, brillo=1.0)
pieza("hombreras_cuero")

m.hueso("chest")


def esclavina(t, ang, P):
    c = mezcla(np.broadcast_to(LINO, P.shape), np.broadcast_to(LINO2, P.shape), 0.3 - 0.3 * np.cos(ang * 10) * t)
    return mezcla(c, np.broadcast_to(ORO * 0.9, P.shape), suave(1.095, 1.102, P[..., 2]) * suave(1.135, 1.128, P[..., 2]))


m.regla = lambda P: [("chest", 1 - 0.55 * suave(0.2, 0.33, np.abs(P[:, 1]))), ("armUL", 0.55 * suave(0.2, 0.33, P[:, 1])), ("armUR", 0.55 * suave(-0.2, -0.33, P[:, 1]))]
m.torno([(1.275, 0.12, 0.14), (1.25, 0.17, 0.24), (1.18, 0.205, 0.335), (1.085, 0.225, 0.365), (1.08, 0.21, 0.35), (1.14, 0.19, 0.3)], esclavina, pliegues=10, hondo=0.04, seg=80, anillos=22, tapa=False)
pieza("hombreras_lino")

for lado, s in lados():
    m.hueso(f"armL{lado}")
    y = np.linspace(0.535, 0.70, 7)
    m.tubo([(0, s * a, 1.17) for a in y], np.interp(y, [0.535, 0.7], [0.08, 0.066]), CUERO, seg=20, redondo=False)
    for a, r in ((0.54, 0.079), (0.695, 0.066)):
        t = np.arange(25) / 24 * TAU
        m.tubo([(r * np.cos(q), s * a, 1.17 + r * np.sin(q)) for q in t], 0.011, ORO, seg=7, brillo=1.0)
pieza("guantes_cuero")

for lado, s in lados():
    m.hueso(f"armL{lado}")
    for k in range(3):  # lamas que se solapan hacia la muñeca
        y = np.linspace(0.51 + 0.065 * k, 0.585 + 0.065 * k, 5)
        m.tubo([(0, s * a, 1.17) for a in y], np.interp(y, [y[0], y[-1]], [0.094 - 0.009 * k, 0.082 - 0.008 * k]), HIERRO * (1.05 - 0.08 * k), seg=22, redondo=False, brillo=1.0)
    t = np.arange(25) / 24 * TAU
    m.tubo([(0.094 * np.cos(q), s * 0.512, 1.17 + 0.094 * np.sin(q)) for q in t], 0.011, ORO, seg=7, brillo=1.0)
    m.hueso(f"hand{lado}")
    m.bloque((0.005, s * 0.768, 1.183), (0.066, 0.06, 0.046), HIERRO, forma=0.6, n=12, m=18, brillo=1.0)
    for k in range(4):
        x = 0.043 - 0.029 * k
        m.tubo([(x, s * 0.795, 1.212), (x, s * 0.845, 1.2), (x, s * 0.853, 1.16)], 0.0195, HIERRO * 0.92, seg=8, brillo=1.0)
pieza("guantes_hierro")

for lado, s in lados():
    m.hueso(f"armL{lado}")
    t = np.linspace(0, 1, 90)
    q = t * TAU * 6
    y = 0.54 + 0.17 * t
    r = np.interp(y, [0.53, 0.72], [0.074, 0.058])
    m.tubo(np.stack([r * np.cos(q), s * y, 1.17 + r * np.sin(q)], 1), 0.018, LINO, seg=7)
    m.hueso(f"hand{lado}")
    m.bloque((0.005, s * 0.76, 1.172), (0.062, 0.036, 0.055), LINO2, forma=0.7, n=10, m=18)
pieza("guantes_lino")


def bota(y, F, L):
    m.hueso(F)
    m.bloque((0.05, y, 0.052), (0.135, 0.076, 0.052), CUERO2, forma=0.6, n=14, m=26)
    m.bloque((0.055, y, 0.014), (0.142, 0.083, 0.016), rgb("#2b1912"), forma=0.5, n=8, m=26)
    m.esfera((0.012, y, 0.1), (0.074, 0.07, 0.055), CUERO, n=12, m=20)
    m.hueso(L)
    m.torno([(0.37, 0.092, 0.084), (0.3, 0.092, 0.086), (0.2, 0.076, 0.072), (0.1, 0.072, 0.068)], CUERO, centro=(0, y), seg=24, anillos=10)


for lado, s in lados():
    y = s * 0.115
    bota(y, f"foot{lado}", f"legL{lado}")
    m.torno([(0.395, 0.03, 0.06), (0.36, 0.06, 0.082), (0.27, 0.07, 0.08), (0.14, 0.056, 0.064), (0.12, 0.03, 0.05)], lambda t, a, P: np.broadcast_to(BRONCE, P.shape) * (0.85 + 0.25 * np.exp(-(P[..., 1:2] - y) ** 2 / 0.0006)), centro=(0.04, y), seg=24, anillos=14, brillo=1.0)
pieza("botas_hierro")

for lado, s in lados():
    y = s * 0.115
    bota(y, f"foot{lado}", f"legL{lado}")
    m.aro((0, y, 0.365), 0.092, 0.085, 0.017, CUERO2, alto=0.028)
    for zz in (0.17, 0.27):
        r = np.interp(zz, [0.1, 0.2, 0.3], [0.072, 0.076, 0.091])
        m.aro((0, y, zz), r, r * 0.94, 0.012, CUERO2)
        m.esfera((r + 0.008, y, zz), 0.016, BRONCE, n=7, m=10, brillo=1.0)
pieza("botas_cuero")

for lado, s in lados():
    y = s * 0.115
    m.hueso(f"foot{lado}")
    m.bloque((0.05, y, 0.012), (0.135, 0.076, 0.014), CUERO2, forma=0.5, n=8, m=26)
    for x, zz in ((0.1, 0.068), (0.04, 0.09)):
        a = np.linspace(-0.2, np.pi + 0.2, 12)
        m.tubo(np.stack([np.full(12, x), y + 0.066 * np.cos(a), 0.012 + (zz - 0.005) * np.sin(a)], 1), 0.011, CUERO, seg=7)
    m.hueso(f"legL{lado}")
    for giro in (1, -1):  # cordones cruzados
        t = np.linspace(0, 1, 46)
        q = giro * t * TAU * 1.5
        r = np.interp(0.09 + 0.24 * t, [0.08, 0.3, 0.4], [0.056, 0.079, 0.078])
        m.tubo(np.stack([r * np.cos(q), y + r * np.sin(q), 0.09 + 0.24 * t], 1), 0.009, CUERO, seg=6)
pieza("botas_lino")

# --- Joyas: algo mayores de lo real, para que se vean desde la cámara ---
def cadena(col, brillo=1.0):
    m.hueso("chest")
    b = np.linspace(-1.25, 1.25, 26)
    x = np.stack([0.06 + 0.2 * np.cos(b) ** 0.8, 0.165 * np.sin(b), 1.27 - 0.12 * np.cos(b) ** 1.5], 1)
    m.tubo(x, 0.013, col, seg=8, brillo=brillo)
    return x


x = cadena(CUERO2, 0.0)
for k in (4, 7, 10, 13, 16, 19, 22):
    q = x[k - 1]
    largo = 0.085 - 0.006 * abs(k - 13)
    m.tubo([q + [0.012, 0, 0], q + [0.026, 0, -largo * 0.5], q + [0.018, 0, -largo]], [0.018, 0.013, 0.002], rgb("#f2e8cf"), seg=9, brillo=0.2)
pieza("collar_colmillos")

cadena(ORO)
c = np.array([0.268, 0, 1.115])
m.bloque(c, (0.014, 0.05, 0.05), ORO, forma=1.0, n=12, m=24, brillo=1.0)
for k in range(12):
    a = k / 12 * TAU
    d = np.array([0, np.cos(a), np.sin(a)])
    m.tubo([c + d * 0.045, c + d * (0.09 if k % 2 else 0.075)], [0.013, 0.002], ORO, seg=7, brillo=1.0)
m.esfera(c + [0.012, 0, 0], (0.012, 0.024, 0.024), rgb("#e2531f"), n=9, m=14, brillo=0.7)
pieza("collar_sol")

cadena(CUERO2, 0.0)  # sello del centurión: disco grabado sobre cinta roja
c = np.array([0.268, 0, 1.11])
m.bloque(c - [0.004, 0, 0], (0.012, 0.075, 0.075), rgb("#8e2418"), forma=1.0, n=12, m=26, brillo=0.2)
m.bloque(c + [0.004, 0, 0], (0.014, 0.06, 0.06), rgb("#c9ced6"), forma=1.0, n=12, m=26, brillo=1.0)
for s in (-1, 1):
    m.tubo([c + [0.02, 0.0, -0.03], c + [0.022, 0.022 * s, 0.0], c + [0.02, 0.036 * s, 0.032]], [0.008, 0.009, 0.002], ORO, seg=7, brillo=1.0)
m.tubo([c + [0.021, 0, -0.035], c + [0.021, 0, 0.035]], [0.009, 0.004], ORO, seg=7, brillo=1.0)
pieza("collar_sello")

x = cadena(ORO)  # collar de Celeno: garras oscuras y una amatista
for k in (5, 8, 18, 21):
    q = x[k]
    m.tubo([q + [0.012, 0, 0], q + [0.032, 0, -0.035], q + [0.016, 0, -0.08]], [0.015, 0.012, 0.002], rgb("#2c2440"), seg=9, brillo=0.6)
c = np.array([0.27, 0, 1.105])
m.bloque(c, (0.012, 0.042, 0.056), ORO, forma=0.8, n=12, m=24, brillo=1.0)
m.esfera(c + [0.012, 0, 0], (0.016, 0.028, 0.042), rgb("#8a4fe0"), n=10, m=14, brillo=0.7)
pieza("collar_celeno")

m.hueso("hips")
u, v = np.meshgrid(np.linspace(0, 1, 16), np.linspace(-1, 1, 9), indexing="ij")
ancho = 0.042 * np.sin(np.pi * (0.12 + 0.88 * u)) ** 0.6
P = np.stack([0.16 + ancho * v + 0.03 * u, 0.2 + 0.055 * u ** 1.3 + 0.012 * (1 - v ** 2), 0.8 - 0.21 * u + 0.025 * np.abs(v)], -1)
m.lamina(P, 0.005, mezcla(np.broadcast_to(rgb("#f6f0e2"), P.shape), np.broadcast_to(rgb("#3c78c8"), P.shape), suave(0.55, 0.85, u)), reves=0.85)
m.tubo([(0.16 + 0.03 * a, 0.216 + 0.055 * a ** 1.3, 0.835 - 0.25 * a) for a in np.linspace(0, 0.95, 8)], 0.006, ORO, seg=6, brillo=1.0)
m.esfera((0.16, 0.215, 0.825), 0.021, ORO, n=8, m=12, brillo=1.0)
pieza("abalorio_pluma")

m.hueso("hips")  # punta de cuerno del Minotauro, colgada del cinto
k = np.linspace(0, 1, 18)
c, d, lado = np.array([0.165, 0.19, 0.76]), np.array([0.66, 0.75, 0.0]), np.array([0.75, -0.66, 0.0])
m.tubo([c + [0, 0, 0.09], c + d * 0.02 + [0, 0, 0.02]], 0.01, CUERO2, seg=7)
m.tubo(c + d * 0.02 + np.outer(0.09 * np.sin(k * 1.7), lado) + np.outer(-0.02 - 0.17 * k, [0, 0, 1.0]), 0.036 * (1 - k) ** 0.65 + 0.003, mezcla(np.broadcast_to(rgb("#ead9b0"), (18, 3)), np.broadcast_to(rgb("#2c211b"), (18, 3)), suave(0.55, 0.95, k)), seg=12)
m.tubo([c + d * 0.02 + [0, 0, 0.01], c + d * 0.02 + [0, 0, -0.04]], 0.041, ORO, seg=14, brillo=1.0)
pieza("abalorio_cuerno")

m.hueso("hips")  # colmillo de Erimanto: curvo, con anilla
k = np.linspace(0, 1, 20)
c, d, lado = np.array([0.165, 0.19, 0.76]), np.array([0.66, 0.75, 0.0]), np.array([0.75, -0.66, 0.0])
m.tubo([c + [0, 0, 0.09], c + d * 0.02 + [0, 0, 0.02]], 0.01, CUERO2, seg=7)
m.tubo(c + d * 0.02 + np.outer(0.12 * np.sin(k * 2.6), lado) + np.outer(-0.02 - 0.15 * np.sin(k * 1.9), [0, 0, 1.0]), 0.032 * (1 - k) ** 0.6 + 0.003, mezcla(np.broadcast_to(rgb("#fff6df"), (20, 3)), np.broadcast_to(rgb("#c9a878"), (20, 3)), suave(0.5, 0.0, k)), seg=12, brillo=0.4)
m.tubo([c + d * 0.02 + [0, 0, 0.01], c + d * 0.02 + [0, 0, -0.035]], 0.037, rgb("#a62f22"), seg=14, brillo=0.4)
pieza("abalorio_erimanto")

m.hueso("hips")
c, d = np.array([0.175, 0.2, 0.745]), np.array([0.66, 0.75, 0.0])
lado = np.cross(d, [0, 0, 1])
m.tubo([c + [0, 0, 0.1], c + [0.005, 0.005, 0.05]], 0.009, CUERO2, seg=7)
m.bloque(c, (0.013, 0.054, 0.054), ORO, forma=1.0, ejes=(d, lado, (0, 0, 1)), n=12, m=26, brillo=1.0)
t = np.arange(29) / 28 * TAU
m.tubo([c + d * 0.01 + lado * 0.05 * np.cos(q) + np.array([0, 0, 0.05 * np.sin(q)]) for q in t], 0.008, BRONCE, seg=7, brillo=1.0)
m.esfera(c + d * 0.012, (0.016, 0.016, 0.022), BRONCE, n=8, m=12, brillo=1.0)
pieza("abalorio_fortuna")
