"""Lobo de las ruinas: cuerpo por secciones y pelaje de mechones."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura
from malla import cuerpo, mezcla, rgb, ruido, suave

LOMO, FLANCO, PANZA = rgb("#2f3444"), rgb("#626a7e"), rgb("#b3b0aa")
NEGRO, BOCA, DIENTE = rgb("#15161c"), rgb("#8e2f35"), rgb("#f3ead2")
m = Figura()
rng = np.random.default_rng(8)


def pelaje(z, P):
    """Del vientre (-1) al lomo (1), con transición irregular."""
    z = np.asarray(z) + 0.22 * ruido(P, 6, 2)
    c = mezcla(np.broadcast_to(PANZA, P.shape), np.broadcast_to(FLANCO, P.shape), suave(-0.75, -0.2, z))
    return mezcla(c, np.broadcast_to(LOMO, P.shape), suave(0.05, 0.65, z))


def tronco(P):
    t = suave(-0.22, 0.16, P[:, 0])
    n = suave(0.38, 0.56, P[:, 0]) * suave(0.6, 0.8, P[:, 2])
    return [("hips", 1 - t), ("chest", t * (1 - n)), ("neck", t * n)]


m.hueso(tronco)
arriba = [(0, 0.86), (0.12, 0.99), (0.3, 0.97), (0.55, 0.88), (0.78, 0.87), (0.95, 0.78), (1, 0.7)]
abajo = [(0, 0.62), (0.12, 0.47), (0.3, 0.41), (0.55, 0.5), (0.78, 0.56), (0.95, 0.62), (1, 0.68)]
ancho = [(0, 0.1), (0.12, 0.21), (0.3, 0.245), (0.55, 0.19), (0.78, 0.2), (0.95, 0.13), (1, 0.02)]
piel = cuerpo(m, arriba, abajo, ancho, lambda t, z, P: pelaje(z, P), largo=(0.5, -0.62), anillos=44, seg=30, brillo=0.0)
# Cuello y melena.
m.hueso("neck")
cu = np.array([(0.3, 0, 0.8), (0.42, 0, 0.9), (0.54, 0, 1.0), (0.64, 0, 1.05)])
m.tubo(cu, [0.2, 0.185, 0.16, 0.13], mezcla(np.broadcast_to(FLANCO, (4, 3)), np.broadcast_to(LOMO, (4, 3)), [0.4, 0.4, 0.3, 0.2]), seg=24)
for fila, t in enumerate(np.linspace(0, 1, 6)):
    c = cu[0] + (cu[3] - cu[0]) * t
    R = 0.2 - 0.06 * t
    for i in range(15):
        a = (i + 0.5 * (fila % 2)) / 15 * 2 * np.pi
        n = np.array([-0.55 * np.cos(a) * 0.7, np.sin(a), np.cos(a) * 0.75])
        p = c + n * R * 0.85
        m.mechon(p, n * 0.55 + [-0.95, 0, -0.25], rng.uniform(0.19, 0.27), 0.055, pelaje(np.array(np.cos(a)), p[None])[0], cae=0.15, plano=0.5)
# Pelo del lomo y de los flancos.
m.hueso(tronco)
for t in np.linspace(0.16, 0.92, 13):
    for a in np.linspace(-2.0, 2.0, 11):
        a = a + rng.uniform(-0.1, 0.1)
        p = piel(t, a)
        n = np.array([0, np.sin(a), np.cos(a)])
        m.mechon(p - n * 0.02, n * 0.3 + [-1, 0, -0.15], rng.uniform(0.13, 0.19), 0.042, pelaje(np.array(np.cos(a)), p[None])[0], cae=0.12)
for a in np.linspace(-1, 1, 7):
    m.mechon((0.42 - abs(a) * 0.05, a * 0.15, 0.58), (0.15, a * 0.3, -1), 0.17, 0.05, PANZA, cae=0)

# --- Cabeza ---
m.hueso("head")


def cabeza(t, z, P):
    c = mezcla(np.broadcast_to(PANZA * 1.05, P.shape), np.broadcast_to(FLANCO, P.shape), suave(-0.45, 0.15, z))
    c = mezcla(c, np.broadcast_to(LOMO, P.shape), suave(0.35, 0.8, z) * suave(0.1, 0.5, t))
    return c


cuerpo(m, [(0, 0.99), (0.12, 1.035), (0.4, 1.065), (0.55, 1.15), (0.8, 1.19), (1, 1.1)], [(0, 0.955), (0.12, 0.93), (0.4, 0.92), (0.6, 0.9), (0.85, 0.92), (1, 1.05)],
       [(0, 0.03), (0.1, 0.065), (0.4, 0.085), (0.6, 0.15), (0.8, 0.16), (1, 0.03)], cabeza, largo=(1.1, 0.55), anillos=40, seg=28, brillo=0.0)
m.bloque((1.09, 0, 1.0), (0.034, 0.042, 0.03), NEGRO, forma=0.8, brillo=0.3, n=10, m=14)
for s in (1, -1):
    m.tubo([(0.9, s * 0.055, 1.105), (0.83, s * 0.105, 1.125), (0.77, s * 0.135, 1.115)], [0.014, 0.022, 0.012], LOMO * 0.7, seg=8)  # ceño
    # Oreja: cono hueco.
    P = [(0.64, s * 0.095, 1.15), (0.625, s * 0.115, 1.25), (0.61, s * 0.13, 1.36)]
    m.mechon(P[0], np.array(P[2]) - P[0], 0.24, 0.072, LOMO, LOMO * 0.7, cae=-0.05, plano=0.5, seg=12)
    m.mechon((0.665, s * 0.1, 1.17), np.array(P[2]) - P[0], 0.16, 0.042, rgb("#8d6f70"), cae=0, plano=0.4, seg=8)
    for i in range(6):  # carrillos
        z = 1.1 - i * 0.035
        m.mechon((0.7, s * 0.135, z), (-0.8, s * 0.6, -0.25), 0.17, 0.042, FLANCO if i < 3 else PANZA, cae=0.2)
    m.mechon((1.02, s * 0.047, 0.945), (0.05, 0, -1), 0.06, 0.014, DIENTE, cae=0, plano=1, seg=6)
    for i in range(4):
        m.mechon((0.975 - 0.04 * i, s * 0.062, 0.935), (0, 0, -1), 0.028, 0.012, DIENTE, cae=0, plano=1, seg=5)

m.hueso("jaw")
cuerpo(m, [(0, 0.935), (0.5, 0.93), (1, 0.95)], [(0, 0.905), (0.3, 0.885), (1, 0.89)], [(0, 0.03), (0.3, 0.056), (1, 0.09)], lambda t, z, P: mezcla(np.broadcast_to(PANZA, P.shape), np.broadcast_to(BOCA, P.shape), suave(0.3, 0.7, z)), largo=(1.05, 0.7), anillos=16, seg=20, brillo=0.0)
for s in (1, -1):
    m.mechon((1.02, s * 0.036, 0.925), (0, 0, 1), 0.05, 0.012, DIENTE, cae=0, plano=1, seg=6)

# --- Cola ---
for i, x in enumerate(np.linspace(-0.6, -1.0, 9)):
    z = 0.8 - 0.32 * ((-0.6 - x) / 0.4) ** 1.3
    m.hueso("tail1" if x > -0.79 else "tail2")
    for k in range(7):
        a = k / 7 * 2 * np.pi + i
        m.mechon((x, 0.03 * np.sin(a), z + 0.03 * np.cos(a)), (-0.9, 0.45 * np.sin(a), 0.45 * np.cos(a) - 0.55), 0.22 - 0.008 * i, 0.055, LOMO if np.cos(a) > 0.1 else FLANCO, NEGRO if i > 5 else None, cae=0.2, plano=0.7)

# --- Patas ---
huesos = {
    "hips": (None, (-0.35, 0, 0.72), (-0.05, 0, 0.72)), "chest": ("hips", (-0.05, 0, 0.72), (0.35, 0, 0.74)),
    "neck": ("chest", (0.38, 0, 0.84), (0.62, 0, 1.03)), "head": ("neck", (0.62, 0, 1.03), (0.95, 0, 1.03)), "jaw": ("head", (0.74, 0, 0.94), (1.0, 0, 0.92)),
    "tail1": ("hips", (-0.6, 0, 0.8), (-0.79, 0, 0.72)), "tail2": ("tail1", (-0.79, 0, 0.72), (-1.0, 0, 0.5)),
}
for n, x, s in (("FL", 0.3, 1), ("FR", 0.3, -1), ("BL", -0.42, 1), ("BR", -0.42, -1)):
    y, atras = s * 0.13, n[0] == "B"
    huesos[f"up{n}"] = ("hips" if atras else "chest", (x, y, 0.62), (x, y, 0.33))
    huesos[f"lo{n}"] = (f"up{n}", (x, y, 0.33), (x, y, 0.05))
    huesos[f"ft{n}"] = (f"lo{n}", (x, y, 0.05), (x + 0.12, y, 0.05))
    m.hueso(f"up{n}", f"lo{n}", 2, 0.33, 0.05)
    z = np.linspace(0.68, 0.05, 18)
    r = np.interp(z, [0.05, 0.2, 0.33, 0.5, 0.68], [0.046, 0.046, 0.06, 0.115 if atras else 0.095, 0.12])
    m.tubo([(x, y, a) for a in z], r, mezcla(np.broadcast_to(PANZA * 0.8, (18, 3)), np.broadcast_to(FLANCO, (18, 3)), suave(0.2, 0.5, z)), seg=16)
    m.hueso(f"up{n}")
    for fila, zz in enumerate((0.6, 0.52, 0.44)):
        for k in range(6):
            a = k / 6 * 2 * np.pi + fila
            d = np.array([np.cos(a), np.sin(a), 0])
            m.mechon(np.array([x, y, zz]) + d * 0.075, d * 0.35 + [-0.3, 0, -1], 0.15, 0.042, FLANCO, cae=0)
    m.hueso(f"ft{n}")
    m.bloque((x + 0.04, y, 0.04), (0.095, 0.068, 0.04), PANZA * 0.75, forma=0.8, n=10, m=18)
    for k in (-1, 0, 1):
        m.esfera((x + 0.115, y + k * 0.04, 0.034), (0.036, 0.024, 0.03), PANZA * 0.8, n=8, m=10)
        m.mechon((x + 0.135, y + k * 0.04, 0.032), (1, 0, -0.4), 0.05, 0.011, NEGRO, cae=0.2, plano=1, seg=5)
rig = m.terminar("lobo", huesos, detalle=0.55)

ojos = Figura().hueso("head")
for s in (1, -1):
    ojos.esfera((0.84, s * 0.1, 1.088), (0.03, 0.022, 0.018), rgb("#ffffff"), n=8, m=12)
ojos.terminar("lobo_ojos", huesos, ao=0, rig=rig)
