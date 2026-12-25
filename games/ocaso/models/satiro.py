"""Sátiro: torso de hombre, patas de cabra, cuernos y barba."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
from _figura import Figura, humano
from malla import mezcla, rgb, ruido, suave

PIEL, PIEL2 = rgb("#c98358"), rgb("#8f4f33")
PELO, PELO2 = rgb("#6b3f26"), rgb("#3a2017")
CUERNO, CUERNO2, CUERO, ORO = rgb("#e6d6ab"), rgb("#6e5638"), rgb("#5a3422"), rgb("#e0a845")
m = Figura()
rng = np.random.default_rng(2)
lleno = lambda c, P: np.broadcast_to(c, P.shape)


def piel(t, ang, P):
    c = mezcla(lleno(PIEL, P), lleno(PIEL2, P), suave(0.95, 0.8, P[..., 2]) * 0.6)
    surco = np.exp(-(P[..., 1] / 0.012) ** 2) * (P[..., 0] > 0) * suave(1.2, 1.1, P[..., 2])
    return mezcla(c, lleno(PIEL2 * 0.8, P), 0.6 * surco)


# --- Torso ---
m.regla = lambda P: [("hips", 1 - suave(0.84, 0.98, P[:, 2])), ("chest", suave(0.84, 0.98, P[:, 2]))]
m.torno([(1.27, 0.08, 0.09), (1.22, 0.13, 0.2), (1.13, 0.17, 0.245), (1.0, 0.145, 0.19), (0.88, 0.14, 0.17), (0.76, 0.17, 0.19)], piel, seg=36, anillos=30)
m.hueso("chest")
for s in (1, -1):
    m.esfera((0.095, s * 0.085, 1.12), (0.085, 0.1, 0.07), PIEL * 1.04, n=16, m=22)
    m.esfera((0.176, s * 0.105, 1.1), (0.008, 0.014, 0.014), PIEL2, n=6, m=10)
for z in (0.93, 0.98, 1.03):
    for s in (1, -1):
        m.regla = lambda P: [("hips", np.full(len(P), 0.35)), ("chest", np.full(len(P), 0.65))]
        m.esfera((0.108, s * 0.042, z), (0.045, 0.043, 0.03), PIEL * 1.02, n=10, m=14)
# Correa cruzada con hebilla.
m.hueso("chest")
t = np.linspace(0, 1, 26)
m.tubo([(0.0 + 0.195 * np.cos(a), 0.24 * np.sin(a) * (0.98), 1.07 + 0.15 * np.sin(a)) for a in t * 2 * np.pi], 0.021, CUERO, seg=8)
m.bloque((0.19, 0.02, 1.085), (0.014, 0.034, 0.034), ORO, brillo=1.0, forma=0.5)

# --- Cadera peluda ---
m.hueso("hips")
m.torno([(0.86, 0.12, 0.15), (0.8, 0.175, 0.2), (0.7, 0.19, 0.215), (0.62, 0.15, 0.18)], PELO, seg=28, anillos=14)
for fila, z in enumerate((0.84, 0.77, 0.70)):
    for i in range(15):
        a = (i + 0.5 * (fila % 2)) / 15 * 2 * np.pi + rng.uniform(-0.1, 0.1)
        d = np.array([np.cos(a), np.sin(a) * 1.1, 0])
        m.mechon(d * (0.13 + 0.02 * fila) + [0, 0, z], d * 0.5 + [0, 0, -1], rng.uniform(0.13, 0.18), 0.045, PELO if (i + fila) % 3 else PELO2 * 1.4, cae=0.1)
m.mechon((-0.16, 0, 0.8), (-1, 0, 0.35), 0.26, 0.055, PELO, cae=0.5, plano=0.9)

# --- Cabeza ---
m.hueso("head")
m.torno([(1.36, 0.08, 0.08), (1.18, 0.1, 0.115)], PIEL2 * 1.15, anillos=6, seg=20)


def cara(D):
    c = mezcla(lleno(PIEL, D), lleno(PIEL2, D), suave(-0.1, -0.8, D[..., 2]) * 0.7)
    return mezcla(c, lleno(rgb("#b8503a"), D), 0.4 * np.exp(-((np.abs(D[..., 1]) - 0.5) ** 2 + (D[..., 2] + 0.25) ** 2) / 0.04) * (D[..., 0] > 0))


m.esfera((0.02, 0, 1.49), (0.2, 0.185, 0.205), cara, n=26, m=34)
m.bloque((0.135, 0, 1.42), (0.09, 0.09, 0.065), PIEL * 0.97, forma=0.85)
m.bloque((0.225, 0, 1.455), (0.036, 0.042, 0.03), PIEL2, forma=0.8, n=10, m=14)
m.tubo([(0.205, 0.05, 1.392), (0.222, 0, 1.383), (0.205, -0.05, 1.392)], 0.008, rgb("#4b2018"), seg=6)
for s in (1, -1):
    m.tubo([(0.2, s * 0.03, 1.535), (0.195, s * 0.085, 1.56), (0.14, s * 0.14, 1.575)], [0.018, 0.024, 0.012], PELO2, seg=8)
    m.mechon((0.01, s * 0.17, 1.5), (-0.25, s * 1, 0.12), 0.24, 0.055, PIEL, PIEL2, cae=0.35, plano=0.4)
    # Cuerno: espiral hacia atrás y afuera, con anillos.
    q = np.linspace(0, 1, 34)
    a = 0.4 + q * 3.9
    R = 0.155 * (1 - 0.45 * q)
    eje = np.stack([0.0 - R * np.sin(a) * 1.0 + 0.06, s * (0.1 + 0.17 * q), 1.60 + 0.06 - R * np.cos(a) * 1.05 + 0.05], 1)
    anillo = 0.5 + 0.5 * np.cos(q * 2 * np.pi * 10)
    m.tubo(eje, (0.055 * (1 - q) ** 0.75 + 0.006) * (1 + 0.1 * anillo), mezcla(np.broadcast_to(CUERNO2, (34, 3)), np.broadcast_to(CUERNO, (34, 3)), np.clip(0.35 + 0.65 * anillo - 0.5 * q, 0, 1)), seg=14)
# Barba y melena.
for i in range(15):
    a = (i / 14 - 0.5) * 2.5
    m.mechon((0.03 + 0.15 * np.cos(a), 0.15 * np.sin(a), 1.385), (0.45 * np.cos(a), 0.3 * np.sin(a), -1), 0.13 + 0.13 * np.cos(a) ** 4, 0.036, PELO2 * 1.2, PELO * 1.3, cae=0.1, plano=0.6)
for fila in range(4):
    for i in range(11):
        a = np.pi + (i / 10 - 0.5) * (3.6 - fila * 0.2) + 0.13 * (fila % 2)
        z = 1.655 - fila * 0.075
        r = np.sqrt(max(0.01, 1 - ((z - 1.49) / 0.215) ** 2)) * 0.195
        m.mechon((0.02 + r * np.cos(a), r * np.sin(a), z), (np.cos(a) * 0.75, np.sin(a) * 0.75, -0.45), rng.uniform(0.13, 0.19), 0.045, PELO if i % 2 else PELO2 * 1.4, cae=0.5)
for i in range(7):
    m.mechon((0.12 - 0.03 * abs(i - 3), (i - 3) * 0.045, 1.665), (0.6, (i - 3) * 0.12, 0.5), 0.12, 0.04, PELO, cae=1.1)

for i in range(12):  # coronilla
    a = i * 2.4
    m.mechon((0.0 + 0.05 * np.cos(a), 0.05 * np.sin(a), 1.68), (np.cos(a) - 0.4, np.sin(a), 0.12), 0.17, 0.05, PELO if i % 2 else PELO2 * 1.4, cae=0.7)

# --- Brazos ---
for lado, s in (("L", 1), ("R", -1)):
    U, L, H = f"armU{lado}", f"armL{lado}", f"hand{lado}"
    m.hueso(U, L, 1, s * 0.49, 0.05)
    y = np.linspace(0.2, 0.735, 22)
    m.tubo([(0, s * a, 1.17) for a in y], np.interp(y, [0.2, 0.27, 0.36, 0.47, 0.55, 0.735], [0.075, 0.098, 0.083, 0.062, 0.074, 0.048]), PIEL, seg=20)
    m.hueso(L)
    for a in (0.6, 0.64, 0.68):
        q = np.arange(21) / 20 * 2 * np.pi
        r = 0.069 - (a - 0.6) * 0.09
        m.tubo([(r * np.cos(b), s * a, 1.17 + r * np.sin(b)) for b in q], 0.016, CUERO, seg=7)
    m.hueso(H)
    m.bloque((0.005, s * 0.765, 1.17), (0.055, 0.058, 0.048), PIEL, forma=0.75, n=10, m=16)
    for k in range(4):
        x = 0.043 - 0.029 * k
        m.tubo([(x, s * 0.79, 1.205), (x, s * 0.838, 1.195), (x, s * 0.845, 1.15), (x, s * 0.80, 1.128)], 0.016, PIEL * 0.95, seg=7)

# --- Patas de cabra ---
for lado, s in (("L", 1), ("R", -1)):
    y = s * 0.115
    m.hueso(f"legU{lado}", f"legL{lado}", 2, 0.39, 0.05)
    z = np.linspace(0.72, 0.12, 22)
    m.tubo([(0.0, y, a) for a in z], np.interp(z, [0.12, 0.25, 0.38, 0.55, 0.72], [0.04, 0.05, 0.075, 0.118, 0.11]), mezcla(np.broadcast_to(PELO, (22, 3)), np.broadcast_to(PELO2, (22, 3)), np.linspace(0, 1, 22)), seg=20)
    for fila, zz in enumerate((0.62, 0.53, 0.44, 0.34, 0.25)):
        m.hueso(f"legU{lado}" if zz > 0.4 else f"legL{lado}")
        R = np.interp(zz, [0.12, 0.25, 0.38, 0.55, 0.72], [0.04, 0.05, 0.075, 0.118, 0.11])
        for i in range(8):
            a = (i + 0.5 * (fila % 2)) / 8 * 2 * np.pi
            d = np.array([np.cos(a), np.sin(a), 0])
            m.mechon(np.array([0, y, zz]) + d * R * 0.8, d * 0.4 + [0, 0, -1], 0.13, 0.036, PELO if (i + fila) % 3 else PELO2 * 1.5, cae=0.05)
    m.hueso(f"foot{lado}")
    m.torno([(0.125, 0.045, 0.045), (0.09, 0.062, 0.06), (0.0, 0.088, 0.078)], rgb("#241a17"), centro=(0.02, y), seg=20, anillos=8, brillo=0.25)
    m.bloque((0.105, y, 0.04), (0.02, 0.006, 0.05), rgb("#0c0807"), n=6, m=8)
huesos = humano()
rig = m.terminar("satiro", huesos, detalle=0.42)

ojos = Figura().hueso("head")
for s in (1, -1):
    ojos.esfera((0.188, s * 0.072, 1.508), (0.022, 0.03, 0.02), rgb("#ffffff"), n=8, m=12)
ojos.terminar("satiro_ojos", huesos, ao=0, rig=rig)
