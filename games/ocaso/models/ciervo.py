"""Ciervo: mismas articulaciones que el lobo, con patas altas, cuello erguido y cornamenta."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura
from malla import cuerpo, mezcla, rgb, ruido, suave

LOMO, FLANCO, PANZA = rgb("#5a3520"), rgb("#9a6238"), rgb("#ead9b8")
NEGRO, ASTA, PUNTA = rgb("#1d1512"), rgb("#8d6b48"), rgb("#efe2c4")
m = Figura()
rng = np.random.default_rng(4)
de = lambda c, P: np.broadcast_to(c, P.shape)


def pelaje(z, P):
    z = np.asarray(z) + 0.16 * ruido(P, 5, 2)
    c = mezcla(de(PANZA, P), de(FLANCO, P), suave(-0.7, -0.3, z))
    c = mezcla(c, de(LOMO, P), suave(0.35, 0.95, z))
    motas = suave(0.42, 0.55, ruido(P, 11, 1)) * suave(0.0, 0.3, z) * suave(0.35, 0.1, P[..., 0])
    return mezcla(c, de(PANZA, P), motas * 0.75)


def tronco(P):
    t = suave(-0.22, 0.16, P[:, 0])
    n = suave(0.34, 0.5, P[:, 0]) * suave(1.05, 1.22, P[:, 2])
    return [("hips", 1 - t), ("chest", t * (1 - n)), ("neck", t * n)]


m.hueso(tronco)
arriba = [(0, 1.06), (0.1, 1.26), (0.3, 1.27), (0.55, 1.2), (0.8, 1.24), (0.95, 1.13), (1, 1.04)]
abajo = [(0, 1.06), (0.12, 0.84), (0.3, 0.76), (0.55, 0.82), (0.8, 0.86), (0.95, 0.95), (1, 1.04)]
ancho = [(0, 0), (0.12, 0.17), (0.3, 0.2), (0.55, 0.175), (0.8, 0.175), (0.95, 0.1), (1, 0)]
piel = cuerpo(m, arriba, abajo, ancho, lambda t, z, P: pelaje(z, P), largo=(0.52, -0.6), anillos=60, seg=40, brillo=0.0)
for t in np.linspace(0.12, 0.9, 18):  # pelo corto
    for a in np.linspace(-2.2, 2.2, 12):
        a = a + rng.uniform(-0.1, 0.1)
        p = piel(t, a)
        n = np.array([0, np.sin(a), np.cos(a)])
        m.mechon(p - n * 0.022, n * 0.07 + [-1, 0, -0.1], rng.uniform(0.06, 0.085), 0.026, pelaje(np.array(np.cos(a)), p[None])[0], cae=0.08)

m.hueso("neck")
cu = np.array([(0.28, 0, 1.06), (0.4, 0, 1.2), (0.5, 0, 1.4), (0.57, 0, 1.6), (0.62, 0, 1.7)])
m.tubo(cu, [0.17, 0.145, 0.108, 0.09, 0.085], mezcla(de(FLANCO, cu), de(LOMO, cu), [0.2, 0.2, 0.3, 0.3, 0.3]), seg=26)
for k in range(48):  # gorguera clara
    t, y = rng.uniform(0, 0.8), rng.uniform(-1, 1)
    c = np.array([np.interp(t, np.linspace(0, 1, 5), cu[:, i]) for i in range(3)])
    m.mechon(c + [0.085 - 0.03 * abs(y), y * 0.07, -0.02], (0.35, y * 0.3, -1), 0.13 - 0.04 * t, 0.024, mezcla(PANZA[None], FLANCO[None], [abs(y) * 0.5])[0], cae=0.1)

# --- Cabeza ---
m.hueso("head")


def cabeza(t, z, P):
    c = mezcla(de(PANZA, P), de(FLANCO, P), suave(-0.5, 0.0, z))
    c = mezcla(c, de(LOMO, P), suave(0.35, 0.85, z))
    return mezcla(c, de(PANZA, P), suave(0.2, 0.1, t) * suave(0.03, 0.08, t))


cuerpo(m, [(0, 1.585), (0.1, 1.645), (0.4, 1.7), (0.62, 1.79), (0.82, 1.82), (1, 1.74)], [(0, 1.585), (0.12, 1.545), (0.4, 1.56), (0.65, 1.57), (0.85, 1.6), (1, 1.69)],
       [(0, 0), (0.1, 0.05), (0.4, 0.062), (0.62, 0.098), (0.82, 0.1), (1, 0.02)], cabeza, largo=(1.0, 0.52), anillos=44, seg=30, brillo=0.0)
m.bloque((0.99, 0, 1.612), (0.026, 0.038, 0.026), NEGRO, forma=0.8, brillo=0.5, n=10, m=14)
for s in (1, -1):
    m.esfera((0.735, s * 0.088, 1.715), (0.027, 0.017, 0.026), NEGRO, n=10, m=14, brillo=0.9)
    # Orejas anchas, hacia los lados.
    m.mechon((0.6, s * 0.085, 1.78), (-0.35, s * 1, 0.42), 0.23, 0.062, FLANCO, LOMO, cae=0.1, plano=0.45, seg=12)
    m.mechon((0.615, s * 0.1, 1.78), (-0.33, s * 1, 0.42), 0.17, 0.036, PANZA, cae=0.1, plano=0.4, seg=8)
    # Cornamenta: una vara curva y tres puntas.
    vara = np.array([(0.62, s * 0.045, 1.8), (0.56, s * 0.12, 1.95), (0.47, s * 0.23, 2.1), (0.49, s * 0.3, 2.27), (0.58, s * 0.29, 2.4)])
    m.tubo(vara, [0.026, 0.022, 0.02, 0.016, 0.006], mezcla(de(ASTA, vara), de(PUNTA, vara), [0, 0, 0.1, 0.5, 1]), seg=10, brillo=0.2)
    for i, d, k in ((1, (0.16, s * 0.0, 0.09), 0.015), (2, (0.15, s * 0.05, 0.1), 0.014), (3, (-0.12, s * 0.05, 0.1), 0.012)):
        a, d = vara[i], np.array(d)
        m.tubo([a, a + d * 0.6 + [0, 0, -0.012], a + d + [0, 0, 0.02]], [k, k * 0.8, 0.004], mezcla(de(ASTA, np.ones((3, 3))), de(PUNTA, np.ones((3, 3))), [0, 0.5, 1]), seg=8, brillo=0.2)
m.hueso("jaw")
cuerpo(m, [(0, 1.56), (0.5, 1.58), (1, 1.6)], [(0, 1.56), (0.3, 1.53), (1, 1.54)], [(0, 0), (0.3, 0.04), (1, 0.065)], lambda t, z, P: de(PANZA, P), largo=(0.965, 0.66), anillos=14, seg=18, brillo=0.0)

# --- Cola corta, clara por debajo ---
for i, x in enumerate(np.linspace(-0.56, -0.68, 4)):
    m.hueso("tail1" if i < 2 else "tail2")
    for k in range(7):
        a = k / 7 * 2 * np.pi + i
        m.mechon((x, 0.025 * np.sin(a), 1.13 - 0.05 * i), (-0.6, 0.35 * np.sin(a), 0.35 * np.cos(a) - 0.8), 0.15, 0.04, LOMO if np.cos(a) > 0.2 else PANZA, cae=0.1, plano=0.7)

huesos = {
    "hips": (None, (-0.35, 0, 1.02), (-0.05, 0, 1.02)), "chest": ("hips", (-0.05, 0, 1.02), (0.35, 0, 1.04)),
    "neck": ("chest", (0.36, 0, 1.14), (0.6, 0, 1.68)), "head": ("neck", (0.6, 0, 1.68), (0.95, 0, 1.6)), "jaw": ("head", (0.7, 0, 1.6), (0.95, 0, 1.56)),
    "tail1": ("hips", (-0.56, 0, 1.13), (-0.64, 0, 1.02)), "tail2": ("tail1", (-0.64, 0, 1.02), (-0.72, 0, 0.9)),
}
for n, x, s in (("FL", 0.3, 1), ("FR", 0.3, -1), ("BL", -0.42, 1), ("BR", -0.42, -1)):
    y, atras = s * 0.13, n[0] == "B"
    huesos[f"up{n}"] = ("hips" if atras else "chest", (x, y, 0.92), (x, y, 0.5))
    huesos[f"lo{n}"] = (f"up{n}", (x, y, 0.5), (x, y, 0.05))
    huesos[f"ft{n}"] = (f"lo{n}", (x, y, 0.05), (x + 0.1, y, 0.05))
    m.hueso(f"up{n}", f"lo{n}", 2, 0.5, 0.06)
    z = np.linspace(1.0, 0.05, 26)
    r = np.interp(z, [0.05, 0.1, 0.2, 0.44, 0.5, 0.56, 0.75, 1.0], [0.036, 0.03, 0.025, 0.03, 0.038, 0.036, 0.085 if atras else 0.062, 0.12 if atras else 0.09])
    m.tubo([(x, y, a) for a in z], r, mezcla(mezcla(de(NEGRO, np.ones((26, 3))), de(PANZA * 0.85, np.ones((26, 3))), suave(0.05, 0.14, z)), de(FLANCO, np.ones((26, 3))), suave(0.3, 0.62, z)), seg=16)
    m.hueso(f"ft{n}")
    for k in (-1, 1):  # pezuña partida
        m.bloque((x + 0.03, y + k * 0.019, 0.035), (0.052, 0.018, 0.035), NEGRO, forma=0.6, n=10, m=14, brillo=0.35)
m.terminar("ciervo", huesos, detalle=0.4)
