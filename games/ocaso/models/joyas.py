"""Collares y abalorios. Solo se ven en su icono: en el cuerpo, a la distancia de la cámara, no se distinguirían."""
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
