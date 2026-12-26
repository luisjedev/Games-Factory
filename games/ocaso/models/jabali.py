"""Jabalí: mismas articulaciones que el lobo, con joroba, cabeza baja, crin de cerdas y colmillos."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura
from malla import cuerpo, mezcla, rgb, ruido, suave

LOMO, FLANCO, PANZA = rgb("#2a1d18"), rgb("#644432"), rgb("#8d6c52")
NEGRO, HOCICO, MARFIL = rgb("#171210"), rgb("#a2705f"), rgb("#f3e6c6")
m = Figura()
rng = np.random.default_rng(11)
de = lambda c, P: np.broadcast_to(c, P.shape)


def pelaje(z, P):
    z = np.asarray(z) + 0.25 * ruido(P, 6, 2)
    return mezcla(mezcla(de(PANZA, P), de(FLANCO, P), suave(-0.8, -0.2, z)), de(LOMO, P), suave(0.1, 0.75, z))


def tronco(P):
    t = suave(-0.22, 0.16, P[:, 0])
    n = suave(0.42, 0.6, P[:, 0])
    return [("hips", 1 - t), ("chest", t * (1 - n)), ("neck", t * n)]


m.hueso(tronco)
arriba = [(0, 0.82), (0.1, 0.96), (0.25, 1.1), (0.42, 1.13), (0.65, 0.98), (0.85, 0.87), (0.96, 0.76), (1, 0.66)]
abajo = [(0, 0.8), (0.1, 0.5), (0.25, 0.36), (0.42, 0.34), (0.65, 0.38), (0.85, 0.46), (0.96, 0.56), (1, 0.66)]
ancho = [(0, 0), (0.1, 0.2), (0.25, 0.28), (0.42, 0.3), (0.65, 0.27), (0.85, 0.23), (0.96, 0.13), (1, 0)]
piel = cuerpo(m, arriba, abajo, ancho, lambda t, z, P: pelaje(z, P), largo=(0.66, -0.64), anillos=56, seg=36, brillo=0.0)
for t in np.linspace(0.12, 0.92, 19):  # cerdas
    for a in np.linspace(-2.1, 2.1, 15):
        a = a + rng.uniform(-0.1, 0.1)
        p = piel(t, a)
        n = np.array([0, np.sin(a), np.cos(a)])
        m.mechon(p - n * 0.022, n * 0.22 + [-1, 0, -0.18], rng.uniform(0.1, 0.15), 0.028, pelaje(np.array(np.cos(a)), p[None])[0] * rng.uniform(0.85, 1.2), cae=0.12)
for t in np.linspace(0.06, 0.72, 26):  # crin erizada
    for k in (-1, 0, 1):
        p = piel(t, k * 0.14)
        m.mechon(p - [0, 0, 0.03], (-0.55 + rng.uniform(-0.12, 0.12), k * 0.22, 1), (0.23 - 0.12 * abs(t - 0.25)) * rng.uniform(0.85, 1.15), 0.026, NEGRO, LOMO * 1.5, cae=0.1, seg=6)

# --- Cabeza: cuña baja y larga ---
m.hueso("head")


def cabeza(t, z, P):
    c = mezcla(mezcla(de(PANZA, P), de(FLANCO, P), suave(-0.5, 0.1, z)), de(LOMO, P), suave(0.3, 0.85, z) * suave(0.15, 0.5, t))
    return mezcla(c, de(HOCICO, P), suave(0.13, 0.05, t))


cuerpo(m, [(0, 0.79), (0.08, 0.815), (0.35, 0.86), (0.6, 0.98), (0.82, 1.06), (1, 0.98)], [(0, 0.64), (0.1, 0.62), (0.35, 0.6), (0.6, 0.54), (0.85, 0.52), (1, 0.62)],
       [(0, 0.062), (0.08, 0.068), (0.35, 0.09), (0.6, 0.16), (0.82, 0.2), (1, 0.1)], cabeza, largo=(1.16, 0.5), anillos=44, seg=32, brillo=0.0)
m.bloque((1.165, 0, 0.715), (0.022, 0.082, 0.085), HOCICO, forma=0.75, brillo=0.35, n=12, m=22)
for s in (1, -1):
    m.bloque((1.185, s * 0.032, 0.72), (0.008, 0.016, 0.024), NEGRO, forma=0.9, n=8, m=12)
    # Colmillos: salen de la mandíbula y se curvan hacia arriba.
    m.tubo([(1.0, s * 0.06, 0.64), (1.05, s * 0.125, 0.665), (1.07, s * 0.15, 0.75), (1.03, s * 0.145, 0.84)], [0.026, 0.023, 0.017, 0.003], MARFIL, seg=10, brillo=0.5)
    m.tubo([(0.94, s * 0.07, 0.65), (0.97, s * 0.115, 0.68), (0.965, s * 0.125, 0.74)], [0.02, 0.016, 0.003], MARFIL * 0.94, seg=8, brillo=0.5)
    m.tubo([(0.91, s * 0.07, 0.865), (0.85, s * 0.108, 0.9), (0.77, s * 0.14, 0.92)], [0.012, 0.022, 0.012], LOMO, seg=8)  # ceño
    m.mechon((0.62, s * 0.12, 1.02), (-0.45, s * 0.45, 1), 0.2, 0.062, LOMO, NEGRO, cae=-0.05, plano=0.45, seg=12)
    m.mechon((0.637, s * 0.125, 1.03), (-0.42, s * 0.45, 1), 0.13, 0.036, HOCICO * 0.7, cae=0, plano=0.4, seg=8)
    for i in range(30):  # carrillos
        z, x = rng.uniform(0.6, 0.97), rng.uniform(0.6, 0.72)
        m.mechon((x, s * (0.185 - 0.25 * max(0, z - 0.82)), z), (-1, s * 0.25, -0.35), rng.uniform(0.09, 0.15), 0.026, pelaje(np.array((z - 0.8) * 4), np.array([[x, s, z]]))[0], cae=0.15)
for k in range(26):  # cerdas entre la cabeza y la joroba
    a = -1.2 + 2.4 * k / 25
    m.mechon((0.56, 0.17 * np.sin(a), 0.86 + 0.18 * np.cos(a)), (-1, 0.4 * np.sin(a), 0.6 * np.cos(a)), 0.2, 0.034, LOMO, cae=0.1)
m.hueso("jaw")
cuerpo(m, [(0, 0.615), (0.5, 0.62), (1, 0.62)], [(0, 0.615), (0.3, 0.565), (1, 0.52)], [(0, 0), (0.3, 0.06), (1, 0.12)], lambda t, z, P: de(PANZA, P), largo=(1.09, 0.7), anillos=16, seg=20, brillo=0.0)

# --- Cola fina con borla ---
m.hueso("tail1")
m.tubo([(-0.62, 0, 0.8), (-0.7, 0, 0.74), (-0.74, 0, 0.66)], [0.024, 0.018, 0.014], LOMO, seg=8)
m.hueso("tail2")
m.tubo([(-0.74, 0, 0.66), (-0.75, 0, 0.56)], [0.014, 0.01], LOMO, seg=8)
for k in range(6):
    a = k * np.pi / 3
    m.mechon((-0.75, 0, 0.57), (0.3 * np.cos(a), 0.3 * np.sin(a), -1), 0.13, 0.022, NEGRO, cae=0)

huesos = {
    "hips": (None, (-0.35, 0, 0.72), (-0.05, 0, 0.72)), "chest": ("hips", (-0.05, 0, 0.72), (0.35, 0, 0.74)),
    "neck": ("chest", (0.38, 0, 0.82), (0.58, 0, 0.84)), "head": ("neck", (0.58, 0, 0.84), (0.95, 0, 0.76)), "jaw": ("head", (0.72, 0, 0.6), (1.0, 0, 0.59)),
    "tail1": ("hips", (-0.62, 0, 0.8), (-0.74, 0, 0.66)), "tail2": ("tail1", (-0.74, 0, 0.66), (-0.75, 0, 0.5)),
}
for n, x, s in (("FL", 0.3, 1), ("FR", 0.3, -1), ("BL", -0.42, 1), ("BR", -0.42, -1)):
    y, atras = s * 0.13, n[0] == "B"
    huesos[f"up{n}"] = ("hips" if atras else "chest", (x, y, 0.62), (x, y, 0.33))
    huesos[f"lo{n}"] = (f"up{n}", (x, y, 0.33), (x, y, 0.05))
    huesos[f"ft{n}"] = (f"lo{n}", (x, y, 0.05), (x + 0.12, y, 0.05))
    m.hueso(f"up{n}", f"lo{n}", 2, 0.33, 0.05)
    z = np.linspace(0.7, 0.06, 20)
    r = np.interp(z, [0.06, 0.12, 0.24, 0.33, 0.48, 0.7], [0.05, 0.04, 0.042, 0.058, 0.115, 0.17])
    m.tubo([(x, y * (1 + 0.25 * a), a) for a in z], r, mezcla(de(NEGRO, np.ones((20, 3))), de(FLANCO, np.ones((20, 3))), suave(0.16, 0.42, z)), seg=18)
    m.hueso(f"up{n}")
    for fila, zz in enumerate((0.6, 0.53, 0.46, 0.39)):
        for k in range(8):
            a = k / 8 * 2 * np.pi + fila
            d = np.array([np.cos(a), np.sin(a), 0])
            m.mechon(np.array([x, y * 1.12, zz]) + d * (0.05 + 0.17 * (zz - 0.3)), d * 0.3 + [-0.3, 0, -1], 0.12, 0.028, FLANCO * rng.uniform(0.75, 1.1), cae=0)
    m.hueso(f"ft{n}")
    for k in (-1, 1):
        m.bloque((x + 0.035, y + k * 0.027, 0.036), (0.062, 0.025, 0.036), NEGRO, forma=0.6, n=10, m=14, brillo=0.35)
rig = m.terminar("jabali", huesos, detalle=0.42)

ojos = Figura().hueso("head")
for s in (1, -1):
    ojos.esfera((0.862, s * 0.112, 0.858), (0.026, 0.018, 0.018), rgb("#ffffff"), n=8, m=12)
ojos.terminar("jabali_ojos", huesos, ao=0, rig=rig)
